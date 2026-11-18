import { Suspense } from "react";
import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { pluralize } from "@/lib/plural";
import { signOut } from "@/app/actions/auth";
import { getLearningPath } from "@/server/lesson-service";
import { MISTAKES_PER_SESSION } from "@/server/session-service";
import { pendingNudges } from "@/server/group-service";
import { NudgeBanner } from "@/components/NudgeBanner";
import { passMark } from "@/rules/xp";
import { PathMap } from "@/components/PathMap";
import { InstallCard } from "@/components/InstallCard";
import { MuteToggle } from "@/components/MuteToggle";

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
  return (
    <>
      <header className="learn-head">
        <div className="learn-bar">
          <h1>Your lessons</h1>
          <nav className="learn-nav" aria-label="Account">
            <Link href="/groups" className="auth-btn auth-btn-secondary btn-link">
              Groups
            </Link>
            <Link href="/settings" className="auth-btn auth-btn-secondary btn-link">
              Settings
            </Link>
            <MuteToggle />
            <form action={signOut}>
              <button className="auth-btn auth-btn-secondary" type="submit">
                Sign out
              </button>
            </form>
          </nav>
        </div>
        <div className="streak">
          <p className="streak-main">
            <span className="streak-num" aria-hidden="true">
              <span className="streak-swash">{path.streak}</span>
            </span>
            <span className="streak-label" aria-hidden="true">day streak</span>
            <span className="sr-only">Streak: {pluralize(path.streak, "day")}</span>
          </p>
          <p className="streak-meta">
            <span>
              <span aria-hidden="true">
                Freezes <strong>{path.freezes}</strong>
              </span>
              <span className="sr-only">{pluralize(path.freezes, "streak freeze")}</span>
            </span>
            <span>
              <span aria-hidden="true">
                XP <strong>{path.xpTotal}</strong>
              </span>
              <span className="sr-only">{path.xpTotal} XP</span>
            </span>
          </p>
        </div>
        <p className="auth-note streak-hint">{FREEZE_HINT}</p>
      </header>
      {path.endedStreak !== null && (
        <p className="card" role="status" data-testid="streak-ended">
          Your {path.endedStreak}-day streak ended. Start a new one today.
        </p>
      )}
      <NudgeBanner nudges={nudges} lessonHref={path.nextLessonId ? `/lesson/${path.nextLessonId}` : null} />
      {path.courseComplete ? (
        <section className="card" aria-labelledby="course-done-h">
          <h2 id="course-done-h">Course complete 🎉</h2>
          <p className="auth-note">
            You&apos;ve reached the end of the course.
            {path.nextLessonId && " Earlier lessons are still open for review."}
          </p>
          <Link href="/practice" className="auth-btn btn-link">
            Practice
          </Link>
          {path.nextLessonId && (
            <Link href={`/lesson/${path.nextLessonId}`} className="auth-btn auth-btn-secondary btn-link">
              Review an earlier lesson
            </Link>
          )}
        </section>
      ) : path.nextLessonId ? (
        path.doneToday ? (
          <section className="card today" aria-labelledby="today-h">
            <h2 id="today-h">Daily goal done ✓ — keep going</h2>
            <p className="auth-note">Any lesson, mistakes review, practice or level test keeps your streak.</p>
            <Link href={`/lesson/${path.nextLessonId}`} className="auth-btn btn-link">
              Next lesson
            </Link>
          </section>
        ) : (
          <section className="card today" aria-labelledby="today-h">
            <h2 id="today-h">Today&apos;s challenge</h2>
            <p className="auth-note">3 questions · about 5 minutes · a lesson, mistakes review, practice or level test each day keeps your streak</p>
            <Link href={`/lesson/${path.nextLessonId}`} className="auth-btn btn-link">
              Start
            </Link>
          </section>
        )
      ) : null}
      {path.levelTestLevel !== null && (
        <section className="card" aria-labelledby="level-test-h">
          <h2 id="level-test-h">Level {path.levelTestLevel} test — skip ahead</h2>
          {path.levelTestQuestionCount !== null && (
            <p className="auth-note">
              Pass with {passMark(path.levelTestQuestionCount)} of {path.levelTestQuestionCount} to
              unlock Level {path.levelTestLevel}.
            </p>
          )}
          <Link href={`/level-test/${path.levelTestLevel}`} className="auth-btn btn-link">
            Take the test
          </Link>
        </section>
      )}
      {path.practiceDoneToday && (
        <section className="card" aria-labelledby="practice-done-h">
          <h2 id="practice-done-h">Practice done for today ✓</h2>
        </section>
      )}
      {path.practiceAvailable && (
        <section className="card" aria-labelledby="practice-h">
          <h2 id="practice-h">Practice</h2>
          <p className="auth-note">3 quick questions to keep your streak going.</p>
          <Link href="/practice" className="auth-btn btn-link">
            Start practice
          </Link>
        </section>
      )}
      {path.mistakesCount > 0 && (
        <section className="card" aria-labelledby="mistakes-h">
          <h2 id="mistakes-h">
            {path.mistakesCount > MISTAKES_PER_SESSION
              ? `Review mistakes (${path.mistakesCount} waiting — up to ${MISTAKES_PER_SESSION} per session)`
              : `Review ${pluralize(path.mistakesCount, "mistake")}`}
          </h2>
          <p className="auth-note">Answer them correctly to clear them.</p>
          <Link href="/mistakes" className="auth-btn btn-link">
            Review mistakes
          </Link>
        </section>
      )}
      <InstallCard />
      <PathMap levels={path.levels} nextLessonId={path.nextLessonId} />
    </>
  );
}

export default function LearnPage() {
  return (
    <main className="page-main">
      <Suspense fallback={<p className="auth-note">Loading…</p>}>
        <Body />
      </Suspense>
    </main>
  );
}
