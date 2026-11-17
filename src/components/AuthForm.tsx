"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/actions/auth";

type Props = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  submitLabel: string;
  showEmail?: boolean;
  showPassword?: boolean;
  passwordAutoComplete?: "new-password" | "current-password";
  passwordLabel?: string;
};

export function AuthForm({
  action,
  submitLabel,
  showEmail = true,
  showPassword = true,
  passwordAutoComplete = "current-password",
  passwordLabel = "Password",
}: Props) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="auth-form">
      {showEmail && (
        <label className="auth-label">
          Email
          <input
            className="auth-input"
            name="email"
            type="email"
            autoComplete="email"
            required
          />
        </label>
      )}
      {showPassword && (
        <label className="auth-label">
          {passwordLabel}
          <input
            className="auth-input"
            name="password"
            type="password"
            autoComplete={passwordAutoComplete}
            minLength={8}
            required
          />
        </label>
      )}
      {state?.error && (
        <p role="alert" className="auth-error">
          {state.error}
        </p>
      )}
      {state?.message && (
        <p role="status" className="auth-ok">
          {state.message}
        </p>
      )}
      <button className="auth-btn" type="submit" disabled={pending}>
        {pending ? "Please wait..." : submitLabel}
      </button>
    </form>
  );
}
