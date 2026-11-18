/**
 * Bugsy, the CodeStreak mascot: an original ladybug built from simple shapes.
 * Decorative only; always hidden from assistive tech.
 */
export function Bugsy({
  size = 56,
  mood = "happy",
  className,
}: {
  size?: number;
  mood?: "happy" | "cheer";
  className?: string;
}) {
  const cheer = mood === "cheer";
  return (
    <svg
      className={`bugsy${cheer ? " bugsy-cheer" : ""}${className ? ` ${className}` : ""}`}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
    >
      {/* legs */}
      <g className="bugsy-limb" strokeWidth="3" strokeLinecap="round" fill="none">
        <path d="M14 36 L7 33" />
        <path d="M13 45 L6 47" />
        <path d="M50 36 L57 33" />
        <path d="M51 45 L58 47" />
        {cheer ? (
          <>
            <path d="M16 28 L8 18" />
            <path d="M48 28 L56 18" />
          </>
        ) : null}
      </g>
      {/* shell */}
      <ellipse cx="32" cy="41" rx="20" ry="18" fill="#F43F5E" stroke="#9F1239" strokeWidth="2.5" />
      <path d="M32 25 V58" stroke="#9F1239" strokeWidth="2.5" />
      <ellipse cx="25" cy="31" rx="6" ry="3" fill="#FDA4AF" opacity="0.7" transform="rotate(-25 25 31)" />
      <g fill="#2B2245">
        <circle cx="22" cy="42" r="4" />
        <circle cx="42" cy="42" r="4" />
        <circle cx="25" cy="52" r="3" />
        <circle cx="39" cy="52" r="3" />
        <circle cx="41" cy="32" r="2.6" />
      </g>
      {/* antennae */}
      <g className="bugsy-limb" strokeWidth="2.5" strokeLinecap="round" fill="none">
        <path d="M27 11 Q24 5 20 4" />
        <path d="M37 11 Q40 5 44 4" />
      </g>
      <circle cx="20" cy="4" r="2.6" fill="#FBBF24" />
      <circle cx="44" cy="4" r="2.6" fill="#FBBF24" />
      {/* head */}
      <circle cx="32" cy="20" r="11" fill="#2B2245" className="bugsy-head" strokeWidth="2" />
      <circle cx="27.5" cy="19" r="3.8" fill="#FFFFFF" />
      <circle cx="36.5" cy="19" r="3.8" fill="#FFFFFF" />
      <circle cx="28.2" cy="19.6" r="1.9" fill="#1E1B3A" />
      <circle cx="37.2" cy="19.6" r="1.9" fill="#1E1B3A" />
      <circle cx="28.8" cy="18.6" r="0.7" fill="#FFFFFF" />
      <circle cx="37.8" cy="18.6" r="0.7" fill="#FFFFFF" />
      {cheer ? (
        <path d="M28 24.5 Q32 29.5 36 24.5 Z" fill="#FDA4AF" stroke="#FFFFFF" strokeWidth="1" strokeLinejoin="round" />
      ) : (
        <path d="M28.5 25 Q32 28 35.5 25" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      )}
      <circle cx="24.5" cy="24" r="1.6" fill="#F472B6" opacity="0.8" />
      <circle cx="39.5" cy="24" r="1.6" fill="#F472B6" opacity="0.8" />
    </svg>
  );
}
