import type { CSSProperties, ReactNode } from "react";

/**
 * Game icons: outline strokes in the current text colour, with duotone fills from the theme's
 * streak / XP / freeze / world tokens so they stay colourful in both themes. Always decorative
 * (aria-hidden): the visible or sr-only text next to an icon carries the meaning.
 * Navigation icons live in NavIcon.tsx and use the same stroke style.
 */
export type IconName =
  | "flame"
  | "snowflake"
  | "bolt"
  | "target"
  | "lock"
  | "trophy"
  | "medal"
  | "chest"
  | "sleep"
  | "wave"
  | "speaker"
  | "speaker-off"
  | "palette"
  | "box"
  | "party"
  | "check"
  | "close"
  | "star"
  | "key"
  | "dumbbell"
  | "robot";

const fill = (color: string): CSSProperties => ({ fill: color });

/** Medal fills for 1st / 2nd / 3rd: gold, silver, bronze from existing tokens. */
const MEDAL_FILL = [
  "var(--color-xp)",
  "color-mix(in srgb, var(--color-muted) 30%, var(--color-surface))",
  "var(--color-streak)",
];

function paths(name: IconName, rank: number): ReactNode {
  switch (name) {
    case "flame":
      return (
        <>
          <path
            style={fill("var(--color-streak)")}
            d="M12 2.5c.6 3.2 2.6 4.9 4.3 6.8 1.6 1.8 2.7 3.6 2.7 6a7 7 0 0 1-14 0c0-2.5 1.2-4.4 2.9-5.6-.1 1.6.4 2.9 1.6 3.6C9 9.4 10 5.6 12 2.5z"
          />
          <path
            style={fill("var(--color-xp)")}
            stroke="none"
            d="M12 20.6a3 3 0 0 1-3-3c0-1.8 1.4-2.8 2.5-4.4.5 1.1 1.2 1.7 2 2.4.9.8 1.5 1.3 1.5 2a3 3 0 0 1-3 3z"
          />
        </>
      );
    case "snowflake":
      return (
        <>
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <path key={deg} transform={`rotate(${deg} 12 12)`} d="M12 12V2.5M9.6 4.4 12 6.6l2.4-2.2" />
          ))}
          <circle cx="12" cy="12" r="2.6" style={fill("var(--color-freeze)")} />
        </>
      );
    case "bolt":
      return <path style={fill("var(--color-xp)")} d="M13.5 2 4.5 13.5h6.5L9.5 22l10-12.5H13z" />;
    case "target":
      return (
        <>
          <circle cx="12" cy="12" r="9.5" style={fill("var(--color-incorrect)")} />
          <circle cx="12" cy="12" r="6" style={fill("var(--color-surface)")} />
          <circle cx="12" cy="12" r="2.6" style={fill("var(--color-incorrect)")} />
        </>
      );
    case "lock":
      return (
        <>
          <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
          <rect
            x="4.5"
            y="10.5"
            width="15"
            height="11"
            rx="2.5"
            style={fill("color-mix(in srgb, currentColor 18%, transparent)")}
          />
          <path d="M12 14.8v2.6" />
        </>
      );
    case "trophy":
      return (
        <>
          <path d="M7 5H4.5v1.5A3.5 3.5 0 0 0 8 10M17 5h2.5v1.5A3.5 3.5 0 0 1 16 10M12 14v3" />
          <path style={fill("var(--color-xp)")} d="M7 3.5h10v5a5 5 0 0 1-10 0z" />
          <path style={fill("var(--color-xp-depth)")} d="M9.5 17h5l.6 3.5H8.9z" />
        </>
      );
    case "medal":
      return (
        <>
          <path style={fill("var(--world-3)")} d="M7 2.5h4l2 6.5H9zM17 2.5h-4l-2 6.5h4z" />
          <circle cx="12" cy="15" r="6.5" style={fill(MEDAL_FILL[(rank - 1) % 3] ?? MEDAL_FILL[0])} />
          {rank > 0 ? (
            <text
              x="12"
              y="18.4"
              textAnchor="middle"
              fontSize="9.5"
              fontWeight="700"
              stroke="none"
              style={{ fill: "var(--color-on-xp)", fontFamily: "var(--font-display)" }}
            >
              {rank}
            </text>
          ) : (
            <path
              stroke="none"
              style={fill("var(--color-surface)")}
              d="m12 11.6 1 2.1 2.3.3-1.7 1.6.4 2.3-2-1.1-2 1.1.4-2.3-1.7-1.6 2.3-.3z"
            />
          )}
        </>
      );
    case "chest":
      return (
        <>
          <path style={fill("var(--color-xp-depth)")} d="M3.5 11V9.5A3.5 3.5 0 0 1 7 6h10a3.5 3.5 0 0 1 3.5 3.5V11z" />
          <rect x="3.5" y="11" width="17" height="9.5" rx="1.5" style={fill("var(--color-xp)")} />
          <rect x="10" y="9.5" width="4" height="4.5" rx="1" style={fill("var(--color-xp-tint)")} />
          <path d="M12 2.5v1.5M7.5 3.2l.8 1.3M16.5 3.2l-.8 1.3" />
        </>
      );
    case "sleep":
      return <path d="M3.5 10.5h6l-6 7h6M13 4.5h7.5L13 13h7.5" />;
    case "wave":
      return (
        <>
          <path
            style={fill("var(--color-xp)")}
            d="M7 15 5.24 13.24a2 2 0 0 0-2.83 2.82l3.6 3.6C7.5 21.14 9.2 22 12 22h2a8 8 0 0 0 8-8V8a2 2 0 0 0-4 0V6a2 2 0 0 0-4 0V4a2 2 0 0 0-4 0v2a2 2 0 0 0-4 0v8z"
          />
          <path d="M10 6v4.5M14 6v4.5M18 8v3M2.5 8.5c.2-1.6 1-2.8 2.2-3.6" />
        </>
      );
    case "speaker":
    case "speaker-off":
      return (
        <>
          <path style={fill("var(--color-primary-tint)")} d="M11 4.5 6.5 8.5H3v7h3.5l4.5 4z" />
          {name === "speaker" ? (
            <path d="M15 9a4.5 4.5 0 0 1 0 6M18 6a8.5 8.5 0 0 1 0 12" />
          ) : (
            <path d="m15.5 9.5 5 5m0-5-5 5" />
          )}
        </>
      );
    case "palette":
      return (
        <>
          <path
            style={fill("var(--color-surface)")}
            d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.8-1.7 1.7-1.7h2A4.5 4.5 0 0 0 21 10.7C21 6.4 17 3 12 3z"
          />
          <circle cx="7.5" cy="11.5" r="1.6" stroke="none" style={fill("var(--world-4)")} />
          <circle cx="10" cy="7.3" r="1.6" stroke="none" style={fill("var(--world-2)")} />
          <circle cx="14.6" cy="7.3" r="1.6" stroke="none" style={fill("var(--color-xp)")} />
          <circle cx="17.2" cy="11" r="1.6" stroke="none" style={fill("var(--world-1)")} />
        </>
      );
    case "box":
      return (
        <>
          <path style={fill("var(--color-xp-tint)")} d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5z" />
          <path d="M3.5 7.5 12 12l8.5-4.5M12 12v9M7.8 5.3l8.4 4.5" />
        </>
      );
    case "party":
      return (
        <>
          <path style={fill("var(--color-xp)")} d="M3.5 20.5 8 8l8 8z" />
          <path d="M13.5 6c.4-1.6 1.9-2.2 3-1.5M18 10.5c1.6-.4 2.2-1.9 1.5-3M12.5 11.5 20.5 3.5" />
          <circle cx="11" cy="3.5" r="1.2" stroke="none" style={fill("var(--world-4)")} />
          <circle cx="20.5" cy="13" r="1.2" stroke="none" style={fill("var(--world-2)")} />
          <circle cx="16.5" cy="8.5" r="1" stroke="none" style={fill("var(--world-1)")} />
        </>
      );
    case "check":
      return <path strokeWidth="3" d="m5 12.5 4.5 4.5L19 7.5" />;
    case "close":
      return <path strokeWidth="3" d="M6.5 6.5l11 11m0-11-11 11" />;
    case "star":
      return (
        <path
          style={fill("currentColor")}
          d="m12 2.8 2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z"
        />
      );
    case "key":
      return (
        <>
          <circle cx="7.5" cy="16" r="4.5" style={fill("var(--color-xp)")} />
          <path d="M10.8 12.8 20.5 3M16.2 7.3l2.6 2.6M18.6 4.9l2.4 2.4" />
        </>
      );
    case "dumbbell":
      return (
        <>
          <path d="M8 12h8" />
          <rect x="4.5" y="6" width="3.5" height="12" rx="1.2" style={fill("var(--world-3)")} />
          <rect x="16" y="6" width="3.5" height="12" rx="1.2" style={fill("var(--world-3)")} />
          <path d="M2.5 9.5v5M21.5 9.5v5" />
        </>
      );
    case "robot":
      return (
        <>
          <path d="M12 7.5V4.5" />
          <circle cx="12" cy="3.5" r="1.4" style={fill("var(--color-xp)")} />
          <rect x="4" y="7.5" width="16" height="12" rx="3" style={fill("var(--color-primary-tint)")} />
          <circle cx="9" cy="12.5" r="1.3" stroke="none" style={fill("currentColor")} />
          <circle cx="15" cy="12.5" r="1.3" stroke="none" style={fill("currentColor")} />
          <path d="M9.5 16.2h5" />
        </>
      );
  }
}

export function Icon({
  name,
  size = 20,
  rank = 0,
  className,
}: {
  name: IconName;
  size?: number;
  /** Medal only: 1, 2 or 3 draws a numbered medal; 0 draws a star medal. */
  rank?: number;
  className?: string;
}) {
  return (
    <svg
      className={`icon icon-${name}${className ? ` ${className}` : ""}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {paths(name, rank)}
    </svg>
  );
}
