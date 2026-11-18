import type { GroupView } from "@/server/group-service";

const fmt = (date: string, withWeekday: boolean, withMonth: boolean) => {
  const [y, m, d] = date.split("-").map(Number);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    ...(withWeekday ? { weekday: "short" as const } : {}),
    day: "numeric",
    ...(withMonth ? { month: "short" as const } : {}),
  }).formatToParts(new Date(Date.UTC(y, m - 1, d)));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return [get("weekday"), get("day"), get("month")].filter(Boolean).join(" ");
};

/** "Mon 16 – Sun 22 Nov" (month shown on both ends when the week spans two months). */
export function formatWeek(week: { start: string; end: string }): string {
  const sameMonth = week.start.slice(0, 7) === week.end.slice(0, 7);
  return `${fmt(week.start, true, !sameMonth)} – ${fmt(week.end, true, true)}`;
}

export function Leaderboard({
  rows,
  week,
}: {
  rows: GroupView["leaderboard"];
  week: GroupView["week"];
}) {
  return (
    <section className="section-block" aria-labelledby="board-h">
      <h2 id="board-h">This week&apos;s leaderboard</h2>
      <p className="auth-note" data-testid="week-range">
        XP this week · {formatWeek(week)}
      </p>
      <ol className="group-list board">
        {rows.map((r) => (
          <li key={r.userId}>
            <span>{r.username ?? "Unnamed"}</span>
            <span className="board-xp">{r.xp} XP this week</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
