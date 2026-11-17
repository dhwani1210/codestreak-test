import type { SupabaseClient } from "@supabase/supabase-js";
import { toLocalDate } from "@/rules/dates";

export type OnboardingError =
  | "username_taken"
  | "username_invalid"
  | "timezone_invalid";

export type OnboardingResult =
  | { ok: true }
  | { ok: false; error: OnboardingError };

export type SettingsError = OnboardingError | "timezone_locked_today";
export type SettingsResult = { ok: true } | { ok: false; error: SettingsError };

const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

export function isValidTimeZone(tz: string): boolean {
  // Engines list different alias names (Asia/Calcutta vs Asia/Kolkata), so ask
  // the runtime whether it can format with the zone rather than matching a list.
  // Fixed offsets ("+05:00") and Etc/GMT+5 style zones are not real places and
  // never follow daylight saving, so they are refused (UTC is fine).
  const t = tz.trim();
  if (t.startsWith("+") || t.startsWith("-")) return false;
  if (/^etc\//i.test(t) && t.toLowerCase() !== "etc/utc") return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** The runtime's canonical name for a (valid) zone, so aliases and case variants store one way. */
export function canonicalTimeZone(tz: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz }).resolvedOptions()
    .timeZone;
}

export async function completeOnboarding(
  db: SupabaseClient,
  userId: string,
  input: { username: string; timeZone: string },
): Promise<OnboardingResult> {
  const username = input.username.trim().toLowerCase();
  if (!USERNAME_RE.test(username))
    return { ok: false, error: "username_invalid" };
  if (!isValidTimeZone(input.timeZone))
    return { ok: false, error: "timezone_invalid" };

  const { error } = await db
    .from("profiles")
    .update({ username, time_zone: canonicalTimeZone(input.timeZone) })
    .eq("id", userId);
  if (error) {
    if (error.code === "23505") return { ok: false, error: "username_taken" };
    throw new Error(error.message);
  }
  return { ok: true };
}

export async function updateSettings(
  db: SupabaseClient,
  userId: string,
  input: { username?: string; timeZone?: string },
  now: Date = new Date(),
): Promise<SettingsResult> {
  const patch: { username?: string; time_zone?: string } = {};
  if (input.username !== undefined) {
    const username = input.username.trim().toLowerCase();
    if (!USERNAME_RE.test(username))
      return { ok: false, error: "username_invalid" };
    patch.username = username;
  }
  if (input.timeZone !== undefined) {
    // An unchanged zone (even a legacy one that is no longer accepted) is "no change":
    // skip validation and the lock so renames keep working.
    const { data: cur, error: curErr } = await db
      .from("profiles")
      .select("time_zone")
      .eq("id", userId)
      .single();
    if (curErr || !cur) throw new Error(curErr?.message ?? "profile_missing");
    if (input.timeZone !== cur.time_zone) {
      if (!isValidTimeZone(input.timeZone))
        return { ok: false, error: "timezone_invalid" };
      patch.time_zone = canonicalTimeZone(input.timeZone);
    }
  }
  if (Object.keys(patch).length === 0) return { ok: true };

  if (patch.time_zone !== undefined && (await timeZoneLocked(db, userId, patch.time_zone, now)))
    return { ok: false, error: "timezone_locked_today" };

  const { error } = await db.from("profiles").update(patch).eq("id", userId);
  if (error) {
    if (error.code === "23505") return { ok: false, error: "username_taken" };
    throw new Error(error.message);
  }
  return { ok: true };
}

/**
 * True when the learner was already credited today in their current zone, so moving the
 * zone could let them earn a second streak day or practice in one real day.
 * Re-saving the same zone is never locked.
 */
export async function timeZoneLocked(
  db: SupabaseClient,
  userId: string,
  newZone: string | null,
  now: Date,
): Promise<boolean> {
  const { data, error } = await db
    .from("profiles")
    .select("time_zone, last_completed_date")
    .eq("id", userId)
    .single();
  if (error || !data) throw new Error(error?.message ?? "profile_missing");
  if (newZone !== null && newZone === data.time_zone) return false;
  const last = data.last_completed_date as string | null;
  return last !== null && last >= toLocalDate(now, data.time_zone as string);
}
