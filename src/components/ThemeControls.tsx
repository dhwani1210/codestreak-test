"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";
import {
  NEXT_THEME,
  THEME_LABEL,
  applyTheme,
  readTheme,
  serverTheme,
  subscribeTheme,
  writeTheme,
  type ThemePref,
} from "@/lib/theme";

function useTheme(): ThemePref {
  return useSyncExternalStore(subscribeTheme, readTheme, serverTheme);
}

/**
 * Mounted once in the root layout. The <head> script sets data-theme before paint;
 * this re-applies it after React's dev-mode remount resets <html> attributes (no-op in production).
 */
export function ThemeSync() {
  useLayoutEffect(() => {
    applyTheme(readTheme());
  }, []);
  return null;
}

/** Outline icons drawn in the current text colour, so they work in both themes. */
function ThemeIcon({ kind }: { kind: ThemePref }) {
  const common = {
    width: 22,
    height: 22,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    focusable: false,
  };
  if (kind === "light") {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="4.5" />
        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
      </svg>
    );
  }
  if (kind === "dark") {
    return (
      <svg {...common}>
        <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z" />
      </svg>
    );
  }
  // System: a screen, since the theme follows the device.
  return (
    <svg {...common}>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </svg>
  );
}

/** Top-bar button: cycles Light → Dark → System. */
export function ThemeButton() {
  const theme = useTheme();
  return (
    <button
      type="button"
      className="icon-btn theme-btn"
      aria-label={`Theme: ${THEME_LABEL[theme]}`}
      title={`Theme: ${THEME_LABEL[theme]} (click to change)`}
      onClick={() => writeTheme(NEXT_THEME[theme])}
    >
      <ThemeIcon kind={theme} />
    </button>
  );
}

const OPTIONS: { value: ThemePref; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "Match device" },
];

/** Settings row: a three-way radio group. */
export function ThemeChoice() {
  const theme = useTheme();
  return (
    <fieldset className="seg">
      <legend className="sr-only">Theme</legend>
      {OPTIONS.map((o) => (
        <label key={o.value} className="seg-option">
          <input
            type="radio"
            name="theme"
            value={o.value}
            checked={theme === o.value}
            onChange={() => writeTheme(o.value)}
          />
          <span aria-hidden="true" className="seg-icon">
            <ThemeIcon kind={o.value} />
          </span>
          <span>{o.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
