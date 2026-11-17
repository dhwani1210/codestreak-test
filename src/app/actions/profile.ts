"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createServerSupabase, requireUser } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { completeOnboarding, deleteAccount, updateSettings } from "@/server/profile-service";
import type { FormState } from "./auth";

const MESSAGES = {
  username_taken: "That username is taken. Try another.",
  username_invalid:
    "Usernames are 3-20 characters: letters, numbers and underscores.",
  timezone_invalid: "Pick a valid time zone.",
  timezone_locked_today:
    "You can change your time zone tomorrow — you've already practised today.",
} as const;

export async function submitOnboarding(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireUser();
  const result = await completeOnboarding(createAdminSupabase(), user.id, {
    username: String(formData.get("username") ?? ""),
    timeZone: String(formData.get("timeZone") ?? ""),
  });
  if (!result.ok) return { error: MESSAGES[result.error] };
  redirect("/placement");
}

export type SettingsState = { ok?: string; error?: string } | null;

export async function submitSettings(
  _prev: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const user = await requireUser();
  // A locked (disabled) zone select is not submitted at all, so leave the zone alone then.
  const tz = formData.get("timeZone");
  const result = await updateSettings(createAdminSupabase(), user.id, {
    username: String(formData.get("username") ?? ""),
    ...(tz === null ? {} : { timeZone: String(tz) }),
  });
  if (!result.ok) return { error: MESSAGES[result.error] };
  revalidatePath("/", "layout");
  return { ok: "Settings saved." };
}

export async function deleteAccountAction(
  _prev: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const user = await requireUser();
  let result: Awaited<ReturnType<typeof deleteAccount>>;
  try {
    result = await deleteAccount(
      createAdminSupabase(),
      user.id,
      String(formData.get("confirmUsername") ?? ""),
      new Date(),
    );
  } catch (err) {
    console.error("deleteAccountAction failed", err);
    return { error: "Your account was not deleted. You may have left some groups — try again." };
  }
  if (!result.ok)
    return { error: "That does not match your username. Nothing was deleted." };
  // The auth user is gone. signOut({ scope: "local" }) still calls /logout (errors are ignored); it clears the local cookies.
  try {
    const supabase = await createServerSupabase();
    await supabase.auth.signOut({ scope: "local" });
  } catch (err) {
    console.error("deleteAccountAction signOut failed", err);
  }
  redirect("/account-deleted");
}
