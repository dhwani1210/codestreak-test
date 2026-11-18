"use client";

import { useEffect, useState } from "react";
import { isMuted, setMuted } from "@/lib/feedback-fx";

export function MuteToggle() {
  const [muted, setState] = useState(false);

  useEffect(() => {
    // localStorage is only readable in the browser, so sync after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState(isMuted());
  }, []);

  return (
    <button
      type="button"
      className="auth-btn auth-btn-secondary mute-toggle"
      aria-pressed={muted}
      onClick={() => {
        setMuted(!muted);
        setState(!muted);
      }}
    >
      <span aria-hidden="true">{muted ? "🔇" : "🔊"}</span>{" "}
      <span className="mute-label">Mute sounds</span>
    </button>
  );
}
