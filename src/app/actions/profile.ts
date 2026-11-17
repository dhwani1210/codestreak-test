"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { completeOnboarding } from "@/server/profile-service";
import type { FormState } from "./auth";

const MESSAGES = {
  username_taken: "That username is taken. Try another.",
  username_invalid:
    "Usernames are 3-20 characters: letters, numbers and underscores.",
  timezone_invalid: "Pick a valid time zone.",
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
