import { pluralize } from "@/lib/plural";
import Link from "next/link";
import type { Celebration } from "@/rules/celebrations";
import type { CourseStats } from "@/server/lesson-service";

const BANNERS: Record<Exclude<Celebration, "course_complete">, string> = {
  unit_complete: "Unit complete!",
  level_complete: "Level complete!",
  level_unlocked: "Level unlocked!",
  streak_7: "7-day streak!",
  streak_30: "30-day streak!",
  streak_100: "100-day streak!",
  freeze_earned: "You earned a streak freeze",
};

/** One banner per celebration; the course-complete one has its own full screen. */
export function CelebrationBanners({
  celebrations,
  unlockedLevel,
}: {
  celebrations: Celebration[];
  /** When given, the level_unlocked banner reads "Level N unlocked!". */
  unlockedLevel?: number;
}) {
  const items = celebrations.filter(
    (c): c is Exclude<Celebration, "course_complete"> => c !== "course_complete",
  );
  if (items.length === 0) return null;
  return (
    <ul className="celebrations" aria-label="Celebrations">
      {items.map((c) => (
        <li key={c} className="celebration">
          <span className="sweep">
            <span aria-hidden="true">🎉 </span>
            {c === "level_unlocked" && unlockedLevel !== undefined
              ? `Level ${unlockedLevel} unlocked!`
              : BANNERS[c]}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function CourseComplete({ stats }: { stats: CourseStats }) {
  return (
    <section className="summary course-complete" aria-labelledby="course-complete-h">
      <h1 id="course-complete-h">
        <span className="sweep">Congratulations — course complete!</span>
      </h1>
      <p>You&apos;ve reached the end of the course.</p>
      <dl className="course-stats">
        <div>
          <dt>Total XP</dt>
          <dd>{stats.xpTotal}</dd>
        </div>
        <div>
          <dt>Longest streak</dt>
          <dd>
            {pluralize(stats.longestStreak, "day")}
          </dd>
        </div>
        <div>
          <dt>Questions answered</dt>
          <dd>{stats.questionsAnswered}</dd>
        </div>
      </dl>
      <p>Practice keeps your streak going.</p>
      {stats.practiceAvailable && (
        <Link href="/practice" className="auth-btn btn-link">
          Start practice
        </Link>
      )}
      <Link href="/learn" className="auth-btn auth-btn-secondary btn-link">
        Back to path
      </Link>
    </section>
  );
}
