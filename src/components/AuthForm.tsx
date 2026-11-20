"use client";

import { useActionState, useId } from "react";
import type { FormState } from "@/app/actions/auth";

type Props = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  submitLabel: string;
  showEmail?: boolean;
  showPassword?: boolean;
  passwordAutoComplete?: "new-password" | "current-password";
  passwordLabel?: string;
  /** Visible help under the password field, linked with aria-describedby. */
  passwordHelp?: string;
};

export function AuthForm({
  action,
  submitLabel,
  showEmail = true,
  showPassword = true,
  passwordAutoComplete = "current-password",
  passwordLabel = "Password",
  passwordHelp,
}: Props) {
  const [state, formAction, pending] = useActionState(action, null);
  const helpId = useId();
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
        <div className="auth-field">
          <label className="auth-label">
            {passwordLabel}
            <input
              className="auth-input"
              name="password"
              type="password"
              autoComplete={passwordAutoComplete}
              minLength={8}
              aria-describedby={passwordHelp ? helpId : undefined}
              required
            />
          </label>
          {passwordHelp && (
            <p id={helpId} className="field-help">
              {passwordHelp}
            </p>
          )}
        </div>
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
