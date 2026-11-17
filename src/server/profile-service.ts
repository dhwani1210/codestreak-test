import type { SupabaseClient } from "@supabase/supabase-js";

export type OnboardingError =
  | "username_taken"
  | "username_invalid"
  | "timezone_invalid";

export type OnboardingResult =
  | { ok: true }
  | { ok: false; error: OnboardingError };

const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

export function isValidTimeZone(tz: string): boolean {
  // Engines list different alias names (Asia/Calcutta vs Asia/Kolkata), so ask
  // the runtime whether it can format with the zone rather than matching a list.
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
): Promise<OnboardingResult> {
  const patch: { username?: string; time_zone?: string } = {};
  if (input.username !== undefined) {
    const username = input.username.trim().toLowerCase();
    if (!USERNAME_RE.test(username))
      return { ok: false, error: "username_invalid" };
    patch.username = username;
  }
  if (input.timeZone !== undefined) {
    if (!isValidTimeZone(input.timeZone))
      return { ok: false, error: "timezone_invalid" };
    patch.time_zone = canonicalTimeZone(input.timeZone);
  }
  if (Object.keys(patch).length === 0) return { ok: true };

  const { error } = await db.from("profiles").update(patch).eq("id", userId);
  if (error) {
    if (error.code === "23505") return { ok: false, error: "username_taken" };
    throw new Error(error.message);
  }
  return { ok: true };
}
