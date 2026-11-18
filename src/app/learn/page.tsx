import { Suspense } from "react";
import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { pluralize } from "@/lib/plural";
import { getLearningPath } from "@/server/lesson-service";
import { MISTAKES_PER_SESSION } from "@/server/session-service";
import { pendingNudges } from "@/server/group-service";
import { NudgeBanner } from "@/components/NudgeBanner";
import { PathMap } from "@/components/PathMap";
import { InstallCard } from "@/components/InstallCard";
import { AppShell, AppShellLoading, frozenStreakMessage } from "@/components/AppShell";
import { Bugsy } from "@/components/Bugsy";

const FREEZE_HINT =
  "Freezes save your streak if you miss a day. You earn one every 7-day streak (max 2).";

async function Body() {
  const user = await requireUser();
  const db = createAdminSupabase();
  const now = new Date();
  const [path, nudges] = await Promise.all([
    getLearningPath(db, user.id, now),
    pendingNudges(db, user.id, now),
  ]);
  const stats = { streak: path.streak, xp: path.xpTotal, freezes: path.freezes, frozen: path.streakFrozen };
  return (
    <AppShell active="learn" stats={stats}>
      <header className="page-head">
        <h1>Your lessons</h1>
        <p className="hint">
          <span aria-hidden="true">🧊 </span>
          {FREEZE_HINT} You have {pluralize(path.freezes, "freeze")}.
        </p>
      </header>
      {path.streakFrozen && (
        <p className="card card-frozen" role="status" data-testid="streak-frozen">
          <span aria-hidden="true">❄️ </span>
          {frozenStreakMessage(path.streak)}
        </p>
      )}
      {path.endedStreak !== null && (
        <p className="card card-warn" role="status" data-testid="streak-ended">
          Your {path.endedStreak}-day streak ended. Start a new one today.
        </p>
      )}
      <NudgeBanner nudges={nudges} lessonHref={path.nextLessonId ? `/lesson/${path.nextLessonId}` : null} />
      {path.courseComplete ? (
        <section className="quest quest-trophy" aria-labelledby="course-done-h">
          <div className="quest-art" aria-hidden="true">
            <span className="trophy">🏆</span>
            <Bugsy size={64} mood="cheer" />
          </div>
          <div className="quest-body">
            <h2 id="course-done-h">Course complete 🎉</h2>
            <p className="auth-note">
              You&apos;ve reached the end of the course.
              {path.nextLessonId && " Earlier lessons are still open for review."}
            </p>
            <div className="card-actions">
              <Link href="/practice" className="auth-btn btn-link">
                Practice
              </Link>
              {path.nextLessonId && (
                <Link href={`/lesson/${path.nextLessonId}`} className="auth-btn auth-btn-secondary btn-link">
                  Review an earlier lesson
                </Link>
              )}
            </div>
          </div>
        </section>
      ) : path.nextLessonId ? (
        <section className={`quest${path.doneToday ? " quest-done" : ""}`} aria-labelledby="today-h">
          <QuestRing done={path.doneToday} />
          <div className="quest-body">
            <p className="quest-kicker" aria-hidden="true">
              {path.doneToday ? "Quest cleared" : "Today\u2019s quest"}
            </p>
            {path.doneToday ? (
              <>
                <h2 id="today-h">Daily goal done ✓ — keep going</h2>
                <p className="auth-note">Any lesson, mistakes review, practice or level test keeps your streak.</p>
                <Link href={`/lesson/${path.nextLessonId}`} className="auth-btn btn-big btn-link">
                  Next lesson
                </Link>
                <a href="#current-stop" className="quest-jump">
                  Jump to current lesson <span aria-hidden="true">↓</span>
                </a>
              </>
            ) : (
              <>
                <h2 id="today-h">Today&apos;s challenge</h2>
                <p className="auth-note">3 questions, about 5 minutes. A lesson, mistakes review, practice or level test each day keeps your streak.</p>
                <Link href={`/lesson/${path.nextLessonId}`} className="auth-btn btn-big btn-link">
                  Start
                </Link>
                <a href="#current-stop" className="quest-jump">
                  Jump to current lesson <span aria-hidden="true">↓</span>
                </a>
              </>
            )}
          </div>
        </section>
      ) : null}
      {(path.practiceDoneToday ||
        path.practiceAvailable ||
        path.mistakesCount > 0 ||
        path.levelTestLevel !== null) && (
        <div className="side-quests">
          {path.levelTestLevel !== null && (
            <section className="side-quest side-quest-gold" aria-labelledby="skip-tile-h">
              <span className="side-icon" aria-hidden="true">🧰</span>
              <div className="side-body">
                <h2 id="skip-tile-h">Skip ahead to Level {path.levelTestLevel}</h2>
                <p className="auth-note">Already know this? Pass the test to unlock the next world.</p>
              </div>
              <a href="#skip-ahead" className="auth-btn btn-gold btn-link">
                See the test
              </a>
            </section>
          )}
          {path.practiceDoneToday && (
            <section className="side-quest side-quest-done" aria-labelledby="practice-done-h">
              <span className="side-icon" aria-hidden="true">🏋️</span>
              <h2 id="practice-done-h">Practice done for today ✓</h2>
            </section>
          )}
          {path.practiceAvailable && (
            <section className="side-quest" aria-labelledby="practice-h">
              <span className="side-icon" aria-hidden="true">🏋️</span>
              <div className="side-body">
                <h2 id="practice-h">Practice</h2>
                <p className="auth-note">3 quick questions to keep your streak going.</p>
              </div>
              <Link href="/practice" className="auth-btn btn-link">
                Start practice
              </Link>
            </section>
          )}
          {path.mistakesCount > 0 && (
            <section className="side-quest" aria-labelledby="mistakes-h">
              <span className="side-icon" aria-hidden="true">🐞</span>
              <div className="side-body">
                <h2 id="mistakes-h">
                  {path.mistakesCount > MISTAKES_PER_SESSION
                    ? `Review mistakes (${path.mistakesCount} waiting — up to ${MISTAKES_PER_SESSION} per session)`
                    : `Review ${pluralize(path.mistakesCount, "mistake")}`}
                </h2>
                <p className="auth-note">Answer them correctly to clear them.</p>
              </div>
              <Link href="/mistakes" className="auth-btn btn-link">
                Review mistakes
              </Link>
            </section>
          )}
        </div>
      )}
      <InstallCard />
      <PathMap
        levels={path.levels}
        nextLessonId={path.nextLessonId}
        levelTest={
          path.levelTestLevel !== null
            ? { level: path.levelTestLevel, questionCount: path.levelTestQuestionCount }
            : null
        }
      />
    </AppShell>
  );
}

/** Daily-goal ring: empty until today's activity is done, then full with a check. */
function QuestRing({ done }: { done: boolean }) {
  return (
    <div className={`quest-ring${done ? " quest-ring-done" : ""}`} aria-hidden="true">
      <svg viewBox="0 0 80 80" width="80" height="80">
        <circle cx="40" cy="40" r="32" className="ring-track" />
        {done && <circle cx="40" cy="40" r="32" className="ring-fill" />}
      </svg>
      <span className="ring-center">{done ? "✓" : "🎯"}</span>
    </div>
  );
}

export default function LearnPage() {
  return (
    <Suspense fallback={<AppShellLoading />}>
      <Body />
    </Suspense>
  );
}
