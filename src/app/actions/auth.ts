"use server";

import { redirect } from "next/navigation";
import { createServerSupabase, requireUser } from "@/lib/supabase/server";

export type FormState = { error?: string; message?: string } | null;

// Email links (confirm signup, reset password) are verified by /auth/confirm with a token
// hash, which works in any browser. See docs/setup.md for the matching email templates.
function confirmUrl(): string {
  return `${process.env.NEXT_PUBLIC_SITE_URL}/auth/confirm`;
}

function creds(formData: FormData) {
  return {
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
  };
}

export async function signUp(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { email, password } = creds(formData);
  if (!email) return { error: "Enter your email." };
  if (password.length < 8)
    return { error: "Password must be at least 8 characters." };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: confirmUrl() },
  });
  if (error) return { error: error.message };
  if (!data.session)
    return { message: "Check your email to confirm your account." };
  redirect("/onboarding");
}

export async function signIn(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { email, password } = creds(formData);
  const supabase = await createServerSupabase();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.code === "email_not_confirmed")
      return { error: "Check your inbox to confirm your email first." };
    return { error: "Wrong email or password." };
  }
  redirect("/learn");
}

export async function signOut(): Promise<void> {
  const supabase = await createServerSupabase();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function requestPasswordReset(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { email } = creds(formData);
  if (!email) return { error: "Enter your email." };
  const supabase = await createServerSupabase();
  await supabase.auth.resetPasswordForEmail(email, {
    // `next` only matters for the default-template `?code=` fallback; a token-hash
    // recovery link always goes to /update-password.
    redirectTo: `${confirmUrl()}?next=/update-password`,
  });
  // Same message whether or not the account exists.
  return { message: "If that email has an account, a reset link is on its way." };
}

export async function updatePassword(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireUser();
  const { password } = creds(formData);
  if (password.length < 8)
    return { error: "Password must be at least 8 characters." };
  const supabase = await createServerSupabase();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  redirect("/learn");
}
