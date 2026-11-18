/** Initials on a world colour, picked from a stable hash of the user id. Decorative. */
export function Avatar({ id, name, size = "md" }: { id: string; name: string; size?: "md" | "lg" }) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  const world = (h % 5) + 1;
  const initials = name.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase() || "?";
  return (
    <span
      className={`avatar avatar-${size}`}
      aria-hidden="true"
      style={{ background: `var(--world-${world}-fill)`, color: `var(--world-${world}-ink)` }}
    >
      {initials}
    </span>
  );
}
