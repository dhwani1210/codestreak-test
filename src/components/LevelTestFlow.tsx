"use client";

import { pluralize } from "@/lib/plural";
import { useState } from "react";
import Link from "next/link";
import {
  finishSessionAction,
  startSessionAction,
  submitSessionAnswerAction,
} from "@/app/actions/session";
import type { SessionSummary, SessionView } from "@/server/session-service";
import { CelebrationBanners, Confetti, CourseComplete } from "@/components/Celebration";
import { Bugsy } from "@/components/Bugsy";
import { Icon } from "@/components/Icon";
import { passMark } from "@/rules/xp";
import { SessionPlayer } from "@/components/SessionPlayer";

function LevelTestResult({ summary, level }: { summary: SessionSummary; level: number }) {
  if (summary.courseStats) {
    return (
      <>
        <CelebrationBanners celebrations={summary.celebrations} unlockedLevel={level} />
        <CourseComplete stats={summary.courseStats} />
      </>
    );
  }
  return (
    <section className="summary" aria-labelledby="level-test-result-h">
      {summary.passed && <Confetti />}
      <Bugsy size={88} mood={summary.passed ? "cheer" : "happy"} className="summary-bugsy" />
      <h1 id="level-test-result-h">{summary.passed ? "Passed" : "Not passed"}</h1>
      <CelebrationBanners celebrations={summary.celebrations} unlockedLevel={level} />
      <p className="summary-score">
        Score: {summary.correctCount} / {summary.total}
      </p>
      <p className="summary-xp-line">
        <Icon name="bolt" className="inline-icon" />
        {summary.xpEarned} XP earned
      </p>
      {summary.streak && (
        <p>
          Streak: {pluralize(summary.streak.current, "day")}
        </p>
      )}
      {summary.streak && summary.streak.freezesUsed > 0 && (
        <p>
          <Icon name="snowflake" className="inline-icon" />A streak freeze saved your streak
        </p>
      )}
      <p className="auth-note">
        {summary.passed
          ? `Level ${level} is unlocked.`
          : "You can retake the test any time, or keep working through the lessons."}
      </p>
      <Link href="/learn" className="auth-btn btn-big btn-link">
        Back to path
      </Link>
    </section>
  );
}

export function LevelTestFlow({ level, total }: { level: number; total: number }) {
  const [session, setSession] = useState<SessionView | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  if (session) {
    return (
      <SessionPlayer
        title={`Level ${level} test: ${pluralize(session.questions.length, "question")}, pass with ${passMark(session.questions.length)}`}
        questions={session.questions}
        initialAnswered={session.answered}
        back={{ href: "/learn", label: "Back to path" }}
        world={level}
        submit={(questionId, answer) =>
          submitSessionAnswerAction(session.sessionId, questionId, answer)
        }
        finish={() => finishSessionAction(session.sessionId)}
        renderSummary={(summary) => <LevelTestResult summary={summary} level={level} />}
      />
    );
  }

  async function start() {
    setPending(true);
    setError(false);
    try {
      setSession(await startSessionAction("level_test", level));
    } catch {
      setError(true);
    }
    setPending(false);
  }

  return (
    <section className="card" aria-labelledby="level-test-h">
      <h1 id="level-test-h">
        Level {level} test — {pluralize(total, "question")}, pass with {passMark(total)} of {total} to unlock Level{" "}
        {level}
      </h1>
      <div className="player-actions">
        <button type="button" className="auth-btn" disabled={pending} onClick={start}>
          Start
        </button>
        <Link href="/learn" className="auth-btn auth-btn-secondary btn-link">
          Back to path
        </Link>
      </div>
      {error && (
        <p className="player-error" role="alert">
          Something went wrong — try again
        </p>
      )}
    </section>
  );
}
