import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/safe-next";

// Email links (confirm signup, reset password) land here.
//
// Preferred: `?token_hash=...&type=...` from the custom email templates in docs/setup.md.
// Verifying a token hash needs no PKCE code-verifier cookie, so the link works even when
// opened in a different browser or device than the one that requested it.
//
// Fallback: `?code=...` from Supabase's default templates ({{ .ConfirmationURL }}). That is
// the PKCE flow and only works in the browser that made the request.
const EMAIL_TYPES = new Set<EmailOtpType>([
  "signup",
  "email",
  "recovery",
  "invite",
  "magiclink",
  "email_change",
]);

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));
  const invalid = () => NextResponse.redirect(`${origin}/login?error=link_invalid`);

  const supabase = await createServerSupabase();
  let userId: string;
  if (tokenHash && type && EMAIL_TYPES.has(type)) {
    const { data, error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (error || !data.user) return invalid();
    if (type === "recovery") return NextResponse.redirect(`${origin}/update-password`);
    userId = data.user.id;
  } else if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data.user) return invalid();
    userId = data.user.id;
  } else {
    return invalid();
  }

  if (next) return NextResponse.redirect(`${origin}${next}`);
  const { data: profile } = await supabase
    .from("profiles")
    .select("username")
    .eq("id", userId)
    .maybeSingle();
  return NextResponse.redirect(`${origin}${profile?.username ? "/learn" : "/onboarding"}`);
}
