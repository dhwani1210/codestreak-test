import { pluralize } from "@/lib/plural";
import Link from "next/link";
import type { LessonSummary as Summary } from "@/server/lesson-service";
import { CelebrationBanners, CourseComplete } from "@/components/Celebration";

export function LessonSummary({ summary }: { summary: Summary }) {
  if (summary.courseStats) {
    return (
      <>
        <CelebrationBanners celebrations={summary.celebrations} />
        <CourseComplete stats={summary.courseStats} />
      </>
    );
  }
  return (
    <section className="summary" aria-labelledby="summary-h">
      <h1 id="summary-h">
        <span className="sweep">Lesson complete</span>
      </h1>
      <CelebrationBanners celebrations={summary.celebrations} />
      <p className="summary-score">
        Score: {summary.correctCount} / {summary.total}
      </p>
      <p className="summary-xp">+{summary.xpEarned} XP</p>
      <p className="summary-streak">
        <span aria-hidden="true">🔥 </span>Streak: {pluralize(summary.streak.current, "day")}
        {summary.streak.increased ? (summary.streak.current === 1 ? " (started today)" : " (extended today)") : ""}
      </p>
      {summary.streak.freezesUsed > 0 && (
        <p>
          <span aria-hidden="true">🧊 </span>A streak freeze saved your streak
        </p>
      )}
      <Link href="/learn" className="auth-btn btn-link">
        Back to path
      </Link>
    </section>
  );
}
