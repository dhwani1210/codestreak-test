"use client";

import { useActionState, useEffect, useState } from "react";
import { submitOnboarding } from "@/app/actions/profile";
import { TimeZoneSelect } from "@/components/TimeZoneSelect";

export function OnboardingForm() {
  const [state, formAction, pending] = useActionState(submitOnboarding, null);
  const [zone, setZone] = useState("UTC");

  // Preselect the browser's zone after mount so server and client markup match.
  useEffect(() => {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (detected) setZone(detected);
  }, []);

  return (
    <form action={formAction} className="auth-form">
      <label className="auth-label">
        Username
        <input
          className="auth-input"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          minLength={3}
          maxLength={20}
          pattern="[A-Za-z0-9_]{3,20}"
          title="3-20 letters, numbers or underscores"
          required
        />
      </label>
      <label className="auth-label">
        Time zone
        <TimeZoneSelect value={zone} onChange={setZone} />
        <span className="auth-note">We use this to decide when your day starts for streaks.</span>
      </label>
      {state?.error && (
        <p role="alert" className="auth-error">
          {state.error}
        </p>
      )}
      <button className="auth-btn" type="submit" disabled={pending}>
        {pending ? "Saving..." : "Start learning"}
      </button>
    </form>
  );
}
