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
import { SessionPlayer } from "@/components/SessionPlayer";
import { CelebrationBanners, Confetti, CourseComplete } from "@/components/Celebration";
import { Bugsy } from "@/components/Bugsy";
import { Icon } from "@/components/Icon";

const COPY = {
  practice: {
    title: "Practice",
    intro: "A few questions to keep your skills sharp.",
    done: "Practice complete",
  },
  mistakes: {
    title: "Review mistakes",
    intro: "Revisit the questions you missed.",
    done: "Review complete",
  },
} as const;

function ReviewResult({ summary, heading }: { summary: SessionSummary; heading: string }) {
  if (summary.courseStats) {
    return (
      <>
        <CelebrationBanners celebrations={summary.celebrations} />
        <CourseComplete stats={summary.courseStats} />
      </>
    );
  }
  return (
    <section className="summary" aria-labelledby="review-result-h">
      <Confetti />
      <Bugsy size={88} mood="cheer" className="summary-bugsy" />
      <h1 id="review-result-h">{heading}</h1>
      <CelebrationBanners celebrations={summary.celebrations} />
      <p className="summary-score">
        Score: {summary.correctCount} / {summary.total}
      </p>
      <p className="summary-xp-line">
        <Icon name="bolt" className="inline-icon" />
        {summary.xpEarned} XP earned
      </p>
      {summary.mistakes && (
        <p data-testid="mistakes-progress">
          {summary.mistakes.cleared} cleared this session ·{" "}
          {summary.mistakes.remaining === 0
            ? "no mistakes left"
            : `${pluralize(summary.mistakes.remaining, "mistake")} remaining`}
        </p>
      )}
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
      <Link href="/learn" className="auth-btn btn-big btn-link">
        Back to path
      </Link>
    </section>
  );
}

/** Practice and mistakes-review share this start screen + SessionPlayer flow. */
export function ReviewSessionFlow({ kind }: { kind: "practice" | "mistakes" }) {
  const [session, setSession] = useState<SessionView | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const copy = COPY[kind];

  if (session) {
    return (
      <SessionPlayer
        title={copy.title}
        questions={session.questions}
        initialAnswered={session.answered}
        back={{ href: "/learn", label: "Back to path" }}
        submit={(questionId, answer) =>
          submitSessionAnswerAction(session.sessionId, questionId, answer)
        }
        finish={() => finishSessionAction(session.sessionId)}
        renderSummary={(summary) => <ReviewResult summary={summary} heading={copy.done} />}
      />
    );
  }

  async function start() {
    setPending(true);
    setError(false);
    try {
      setSession(await startSessionAction(kind));
    } catch {
      setError(true);
    }
    setPending(false);
  }

  return (
    <section className="card" aria-labelledby="review-h">
      <h1 id="review-h">{copy.title}</h1>
      <p className="auth-note">{copy.intro}</p>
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
