import Link from "next/link";

export function NudgeBanner({
  nudges,
  lessonHref,
}: {
  nudges: { groupId: string; groupName: string; fromUsername: string }[];
  lessonHref: string | null;
}) {
  if (nudges.length === 0) return null;
  return (
    <section className="card" aria-labelledby="nudge-h" data-testid="nudge-banner">
      <h2 id="nudge-h">Your groupmates are waiting</h2>
      <ul className="group-list">
        {nudges.map((n) => (
          <li key={`${n.groupId}:${n.fromUsername}`}>
            {n.fromUsername} nudged you in {n.groupName}
          </li>
        ))}
      </ul>
      {lessonHref && (
        <Link href={lessonHref} className="auth-btn btn-link">
          Start today&apos;s lesson
        </Link>
      )}
    </section>
  );
}
