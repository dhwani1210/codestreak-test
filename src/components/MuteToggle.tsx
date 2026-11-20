"use client";

import { useEffect, useState } from "react";
import { isMuted, setMuted } from "@/lib/feedback-fx";
import { Icon } from "@/components/Icon";

export function MuteToggle({ variant = "button" }: { variant?: "button" | "icon" }) {
  const [muted, setState] = useState(false);

  useEffect(() => {
    // localStorage is only readable in the browser, so sync after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState(isMuted());
  }, []);

  const icon = variant === "icon";
  return (
    <button
      type="button"
      className={icon ? "icon-btn mute-toggle" : "auth-btn auth-btn-secondary mute-toggle"}
      aria-pressed={muted}
      title={icon ? (muted ? "Sounds muted" : "Mute sounds") : undefined}
      onClick={() => {
        setMuted(!muted);
        setState(!muted);
      }}
    >
      <Icon name={muted ? "speaker-off" : "speaker"} size={22} />{" "}
      <span className={icon ? "sr-only" : "mute-label"}>Mute sounds</span>
    </button>
  );
}
