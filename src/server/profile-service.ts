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
    .update({ username, time_zone: input.timeZone })
    .eq("id", userId);
  if (error) {
    if (error.code === "23505") return { ok: false, error: "username_taken" };
    throw new Error(error.message);
  }
  return { ok: true };
}
