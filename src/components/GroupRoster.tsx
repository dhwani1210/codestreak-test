import type { TodayStatus } from "@/server/group-service";

export function GroupRoster({ today }: { today: TodayStatus }) {
  const done = today.roster.filter((r) => r.finished).length;
  return (
    <section className="card" aria-labelledby="roster-h">
      <h2 id="roster-h">Today</h2>
      <p className="auth-note">
        {today.roster.length === 0
          ? "No one is on today's roster yet. New members count from tomorrow."
          : `${done} of ${today.needed} needed finished`}
      </p>
      <ul className="group-list">
        {today.roster.map((r) => (
          <li key={r.userId}>
            <span>{r.username ?? "Unnamed"}</span>
            <span>{r.finished ? "✓ Done" : "Not yet"}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
