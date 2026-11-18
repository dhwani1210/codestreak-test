import { pluralize } from "@/lib/plural";
import Link from "next/link";
import type { LessonSummary as Summary } from "@/server/lesson-service";
import { CelebrationBanners, Confetti, CourseComplete, XpCount } from "@/components/Celebration";
import { Bugsy } from "@/components/Bugsy";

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
      <Confetti />
      <Bugsy size={96} mood="cheer" className="summary-bugsy" />
      <h1 id="summary-h">Lesson complete</h1>
      <CelebrationBanners celebrations={summary.celebrations} />
      <div className="summary-stats">
        <div className="stat stat-xp">
          <span className="stat-icon" aria-hidden="true">
            ⚡
          </span>
          <p className="summary-xp">
            <XpCount value={summary.xpEarned} />
          </p>
        </div>
        <div className="stat stat-score">
          <span className="stat-icon" aria-hidden="true">
            🎯
          </span>
          <p className="summary-score">
            Score: {summary.correctCount} / {summary.total}
          </p>
        </div>
        <div className={`stat stat-streak${summary.streak.increased ? " stat-grow" : ""}`}>
          <span className="stat-icon flame" aria-hidden="true">
            🔥
          </span>
          <p>
            Streak: {pluralize(summary.streak.current, "day")}
            {summary.streak.increased ? (summary.streak.current === 1 ? " (started today)" : " (extended today)") : ""}
          </p>
        </div>
      </div>
      {summary.streak.freezesUsed > 0 && (
        <p className="summary-note">
          <span aria-hidden="true">🧊 </span>A streak freeze saved your streak
        </p>
      )}
      <Link href="/learn" className="auth-btn btn-big btn-link">
        Back to path
      </Link>
    </section>
  );
}
