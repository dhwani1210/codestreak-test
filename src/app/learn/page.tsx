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
import { Icon } from "@/components/Icon";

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
      <h1>Your lessons</h1>
      {path.streakFrozen && (
        <p className="card card-frozen" role="status" data-testid="streak-frozen">
          <Icon name="snowflake" className="inline-icon" />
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
          <div className="quest-top">
            <div className="quest-art">
              <Icon name="trophy" size={56} className="trophy" />
              <Bugsy size={44} mood="cheer" />
            </div>
            <div className="quest-head">
              <h2 id="course-done-h" className="title-with-icon">
                Course complete
                <Icon name="party" size={26} />
              </h2>
              <p className="auth-note">
                You&apos;ve reached the end of the course.
                {path.nextLessonId && " Earlier lessons are still open for review."}
              </p>
            </div>
          </div>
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
        </section>
      ) : path.nextLessonId ? (
        <section className={`quest${path.doneToday ? " quest-done" : ""}`} aria-labelledby="today-h">
          <div className="quest-top">
            <QuestRing done={path.doneToday} />
            <div className="quest-head">
              {path.doneToday ? (
                <>
                  <h2 id="today-h" className="title-with-icon">
                    <Icon name="check" size={24} />
                    Daily goal done
                  </h2>
                  <p className="quest-sub">Keep going — every extra lesson earns XP.</p>
                </>
              ) : (
                <>
                  <h2 id="today-h">Today&apos;s challenge</h2>
                  <p className="quest-sub">3 questions, about 5 minutes.</p>
                </>
              )}
            </div>
          </div>
          <p className="auth-note">
            {path.doneToday
              ? "Any lesson, mistakes review, practice or level test keeps your streak."
              : "A lesson, mistakes review, practice or level test each day keeps your streak."}
          </p>
          <Link href={`/lesson/${path.nextLessonId}`} className="auth-btn btn-big btn-link">
            {path.doneToday ? "Next lesson" : "Start"}
          </Link>
          <a href="#current-stop" className="quest-jump">
            Jump to current lesson <span aria-hidden="true">↓</span>
          </a>
        </section>
      ) : null}
      {(path.practiceDoneToday ||
        path.practiceAvailable ||
        path.mistakesCount > 0 ||
        path.levelTestLevel !== null) && (
        <div className="side-quests">
          {path.mistakesCount > 0 && (
            <section className="side-quest" aria-labelledby="mistakes-h">
              <Bugsy size={30} className="side-icon" />
              <div className="side-body">
                <h2 id="mistakes-h">{`Review ${pluralize(path.mistakesCount, "mistake")}`}</h2>
                {path.mistakesCount > MISTAKES_PER_SESSION && (
                  <p className="side-note">Up to {MISTAKES_PER_SESSION} per session</p>
                )}
              </div>
              <Link href="/mistakes" className="auth-btn btn-sm btn-link">
                Review mistakes
              </Link>
            </section>
          )}
          {path.levelTestLevel !== null && (
            <section className="side-quest side-quest-gold" aria-labelledby="skip-tile-h">
              <Icon name="chest" size={30} className="side-icon" />
              <div className="side-body">
                <h2 id="skip-tile-h">Skip ahead to Level {path.levelTestLevel}</h2>
              </div>
              <a href="#skip-ahead" className="auth-btn btn-gold btn-sm btn-link">
                See the test
              </a>
            </section>
          )}
          {path.practiceDoneToday && (
            <section className="side-quest side-quest-done" aria-labelledby="practice-done-h">
              <Icon name="dumbbell" size={30} className="side-icon" />
              <div className="side-body">
                <h2 id="practice-done-h">Practice done for today ✓</h2>
              </div>
            </section>
          )}
          {path.practiceAvailable && (
            <section className="side-quest" aria-labelledby="practice-h">
              <Icon name="dumbbell" size={30} className="side-icon" />
              <div className="side-body">
                <h2 id="practice-h">Practice</h2>
                <p className="side-note">3 quick questions</p>
              </div>
              <Link href="/practice" className="auth-btn btn-sm btn-link">
                Start practice
              </Link>
            </section>
          )}
        </div>
      )}
      <PathMap
        levels={path.levels}
        nextLessonId={path.nextLessonId}
        levelTest={
          path.levelTestLevel !== null
            ? { level: path.levelTestLevel, questionCount: path.levelTestQuestionCount }
            : null
        }
      />
      <InstallCard />
    </AppShell>
  );
}

/** Daily-goal ring: empty until today's activity is done, then full with a check. */
function QuestRing({ done }: { done: boolean }) {
  return (
    <div className={`quest-ring${done ? " quest-ring-done" : ""}`} aria-hidden="true">
      <svg viewBox="0 0 80 80" width="100%" height="100%">
        <circle cx="40" cy="40" r="32" className="ring-track" />
        {done && <circle cx="40" cy="40" r="32" className="ring-fill" />}
      </svg>
      <span className="ring-center">
        <Icon name={done ? "flame" : "target"} size={30} />
      </span>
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
