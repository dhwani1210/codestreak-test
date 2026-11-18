/**
 * Client-only theme preference: "light" | "dark" | "system".
 * Stored in localStorage under THEME_KEY and applied as data-theme on <html>;
 * "system" removes the attribute so CSS falls back to prefers-color-scheme.
 */
export type ThemePref = "light" | "dark" | "system";

export const THEME_KEY = "codestreak-theme";
const EVENT = "codestreak-theme-change";

/** Runs in <head> before first paint (root layout). Keep it tiny and dependency-free. */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;

function isPref(v: unknown): v is ThemePref {
  return v === "light" || v === "dark" || v === "system";
}

export function readTheme(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return isPref(v) ? v : "system";
  } catch {
    return "system";
  }
}

/** Mirrors --color-bg in theme.css (and the viewport themeColor in layout.tsx). */
const BAR_COLOR = { light: "#f5f3ff", dark: "#15122b" } as const;

export function applyTheme(pref: ThemePref) {
  const root = document.documentElement;
  if (pref === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", pref);
  // Browser UI colour: a forced theme overrides both media-scoped metas; System restores them.
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    const scheme = (m.media || "").includes("dark") ? "dark" : "light";
    m.content = BAR_COLOR[pref === "system" ? scheme : pref];
  });
}

export function writeTheme(pref: ThemePref) {
  try {
    localStorage.setItem(THEME_KEY, pref);
  } catch {
    // Storage blocked (private mode): the choice still applies for this page view.
  }
  applyTheme(pref);
  window.dispatchEvent(new Event(EVENT));
}

/** For useSyncExternalStore: same-tab changes (custom event) and other tabs (storage). */
export function subscribeTheme(onChange: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === THEME_KEY || e.key === null) {
      applyTheme(readTheme());
      onChange();
    }
  };
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export const serverTheme = (): ThemePref => "system";

export const NEXT_THEME: Record<ThemePref, ThemePref> = {
  light: "dark",
  dark: "system",
  system: "light",
};

export const THEME_LABEL: Record<ThemePref, string> = {
  light: "Light",
  dark: "Dark",
  system: "System",
};
