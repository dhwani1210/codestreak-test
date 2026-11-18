"use client";

import { useActionState, useEffect, useState } from "react";
import { submitOnboarding } from "@/app/actions/profile";

export function OnboardingForm() {
  const [state, formAction, pending] = useActionState(submitOnboarding, null);
  const [zones, setZones] = useState<string[]>(["UTC"]);
  const [zone, setZone] = useState("UTC");

  // Populated after mount so server and client markup match.
  useEffect(() => {
    const all = Intl.supportedValuesOf("timeZone");
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const list = all.includes("UTC") ? [...all] : ["UTC", ...all];
    // Keep the browser's own zone selectable even if absent from its list.
    if (detected && !list.includes(detected)) list.unshift(detected);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setZones(list);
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
        <select
          className="auth-input"
          name="timeZone"
          value={zone}
          onChange={(e) => setZone(e.target.value)}
        >
          {zones.map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </select>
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
