import type { GroupView } from "@/server/group-service";

export function Leaderboard({ rows }: { rows: GroupView["leaderboard"] }) {
  return (
    <section className="card" aria-labelledby="board-h">
      <h2 id="board-h">This week&apos;s leaderboard</h2>
      <ol className="group-list">
        {rows.map((r) => (
          <li key={r.userId}>
            <span>{r.username ?? "Unnamed"}</span>
            <span>{r.xp} XP</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
