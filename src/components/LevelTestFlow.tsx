"use client";

import { useState } from "react";
import Link from "next/link";
import {
  finishSessionAction,
  startSessionAction,
  submitSessionAnswerAction,
} from "@/app/actions/session";
import type { SessionSummary, SessionView } from "@/server/session-service";
import { SessionPlayer } from "@/components/SessionPlayer";

function LevelTestResult({ summary, level }: { summary: SessionSummary; level: number }) {
  return (
    <section className="summary" aria-labelledby="level-test-result-h">
      <h1 id="level-test-result-h">{summary.passed ? "Passed" : "Not passed"}</h1>
      <p className="summary-score">
        Score: {summary.correctCount} / {summary.total}
      </p>
      <p>{summary.xpEarned} XP earned</p>
      {summary.streak && <p>Streak: {summary.streak.current} days</p>}
      <p className="auth-note">
        {summary.passed
          ? `Level ${level} is unlocked.`
          : "You can retake the test any time, or keep working through the lessons."}
      </p>
      <Link href="/learn" className="auth-btn btn-link">
        Back to path
      </Link>
    </section>
  );
}

export function LevelTestFlow({ level }: { level: number }) {
  const [session, setSession] = useState<SessionView | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  if (session) {
    return (
      <SessionPlayer
        title={`Level ${level} test`}
        questions={session.questions}
        initialAnswered={session.answered}
        back={{ href: "/learn", label: "Back to path" }}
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
        Level {level} test — 8 questions, pass with 7 of 8 to unlock Level {level}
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
