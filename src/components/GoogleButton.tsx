"use client";

import { createBrowserSupabase } from "@/lib/supabase/client";

export function GoogleButton() {
  if (process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED !== "true") return null;
  return (
    <button
      type="button"
      className="auth-btn auth-btn-secondary"
      onClick={() =>
        createBrowserSupabase().auth.signInWithOAuth({
          provider: "google",
          options: {
            redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/callback`,
          },
        })
      }
    >
      Continue with Google
    </button>
  );
}
