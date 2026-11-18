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

const ICON: Record<ThemePref, string> = { light: "☀️", dark: "🌙", system: "🌗" };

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
      <span aria-hidden="true">{ICON[theme]}</span>
    </button>
  );
}

const OPTIONS: { value: ThemePref; label: string; icon: string }[] = [
  { value: "light", label: "Light", icon: "☀️" },
  { value: "dark", label: "Dark", icon: "🌙" },
  { value: "system", label: "Match device", icon: "🌗" },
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
            {o.icon}
          </span>
          <span>{o.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
