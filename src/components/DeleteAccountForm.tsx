"use client";

import { useActionState } from "react";
import { deleteAccountAction } from "@/app/actions/profile";

export function DeleteAccountForm() {
  const [state, formAction, pending] = useActionState(deleteAccountAction, null);
  return (
    <form action={formAction} className="auth-form card" aria-labelledby="delete-h">
      <h2 id="delete-h">Delete account</h2>
      <p className="auth-note">
        This permanently deletes your account and all your lesson activity. You
        will leave every group; if you own one, ownership passes to another
        member, and a group with no one left is deleted. This cannot be undone.
      </p>
      <label className="auth-label">
        Type your username to confirm
        <input
          className="auth-input"
          name="confirmUsername"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          required
        />
      </label>
      {state?.error && (
        <p role="alert" className="auth-error">
          {state.error}
        </p>
      )}
      <button
        className="auth-btn"
        type="submit"
        disabled={pending}
        style={{
          background: "var(--color-incorrect)",
          borderColor: "var(--color-incorrect)",
        }}
      >
        {pending ? "Deleting..." : "Delete my account"}
      </button>
    </form>
  );
}
