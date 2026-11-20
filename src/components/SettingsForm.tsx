"use client";

import { useActionState, useState } from "react";
import { submitSettings } from "@/app/actions/profile";
import { TimeZoneSelect } from "@/components/TimeZoneSelect";

export function SettingsForm({
  username,
  timeZone,
  timeZoneLocked,
}: {
  username: string;
  timeZone: string;
  timeZoneLocked: boolean;
}) {
  const [state, formAction, pending] = useActionState(submitSettings, null);
  const [zone, setZone] = useState(timeZone);
  // Controlled so a failed save keeps what was typed (React 19 resets uncontrolled fields after an action).
  const [name, setName] = useState(username);
  // A server message is hidden once the field changes, until the next submit returns a new one.
  const [dismissed, setDismissed] = useState<typeof state>(null);

  return (
    <form action={formAction} className="auth-form section-block">
      <label className="auth-label">
        Username
        <input
          className="auth-input"
          name="username"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setDismissed(state);
          }}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          minLength={3}
          maxLength={20}
          pattern="[A-Za-z0-9_]{3,20}"
          title="3–20 letters, numbers or underscores"
          aria-describedby="username-help"
          required
        />
      </label>
      <p id="username-help" className="auth-note">
        3–20 letters, numbers or underscores
      </p>
      <label className="auth-label">
        Time zone
        <TimeZoneSelect value={zone} onChange={setZone} disabled={timeZoneLocked} />
      </label>
      {timeZoneLocked && (
        <p className="auth-note">
          You can change your time zone tomorrow — you&apos;ve already practised today.
        </p>
      )}
      <p className="auth-note">
        Your day ends at midnight in this time zone. Past lessons keep their dates.
      </p>
      {state?.error && state !== dismissed && (
        <p role="alert" className="auth-error">
          {state.error}
        </p>
      )}
      {state?.ok && state !== dismissed && <p role="status">{state.ok}</p>}
      <button className="auth-btn" type="submit" disabled={pending}>
        {pending ? "Saving..." : "Save settings"}
      </button>
    </form>
  );
}
