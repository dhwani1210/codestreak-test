import { Fragment } from "react";
import type { GroupView } from "@/server/group-service";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";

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
      <ol className={`board board-n${Math.min(rows.length, 3)}`}>
        {rows.map((r, i) => {
          // A podium needs at least two people; a lone member gets a plain row.
          const podium = rows.length >= 2 && i < 3;
          return (
            <li key={r.userId} className={podium ? `podium podium-${i + 1}` : "board-row"}>
              {podium ? (
                <Icon name="medal" rank={i + 1} size={32} className="podium-medal" />
              ) : (
                <span className="board-rank" aria-hidden="true">
                  {i + 1}
                </span>
              )}
              <Avatar id={r.userId} name={r.username ?? "Unnamed"} size={podium && i === 0 ? "lg" : "md"} />
              <span className="board-name" title={r.username ?? "Unnamed"}>
                {/* Allow line breaks after underscores so names wrap at word-ish boundaries. */}
                {(r.username ?? "Unnamed").split("_").map((part, k, all) => (
                  <Fragment key={k}>
                    {part}
                    {k < all.length - 1 && (
                      <>
                        _<wbr />
                      </>
                    )}
                  </Fragment>
                ))}
              </span>
              <span className="board-xp">{r.xp} XP</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
