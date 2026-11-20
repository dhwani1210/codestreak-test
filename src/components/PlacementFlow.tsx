"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  choosePlacementLevelAction,
  finishSessionAction,
  skipPlacementAction,
  startSessionAction,
  submitSessionAnswerAction,
} from "@/app/actions/session";
import type { SessionSummary, SessionView } from "@/server/session-service";
import { SessionPlayer } from "@/components/SessionPlayer";
import { Bugsy } from "@/components/Bugsy";

type LevelInfo = { number: number; title: string };

function PlacementResult({ summary, levels }: { summary: SessionSummary; levels: LevelInfo[] }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const recommended = summary.recommendedLevel ?? 1;
  const options = levels.filter((l) => l.number <= recommended);

  async function choose(level: number) {
    setPending(true);
    setError(false);
    try {
      await choosePlacementLevelAction(level);
      router.push("/learn");
    } catch {
      setError(true);
      setPending(false);
    }
  }

  return (
    <section className="summary" aria-labelledby="placement-result-h">
      <h1 id="placement-result-h">We recommend Level {recommended}</h1>
      <p className="summary-score">
        Score: {summary.correctCount} / {summary.total}
      </p>
      <p className="auth-note">Start there, or pick an easier level.</p>
      <div className="player-actions">
        {options.map((l) => (
          <button
            key={l.number}
            type="button"
            className={l.number === recommended ? "auth-btn" : "auth-btn auth-btn-secondary"}
            disabled={pending}
            onClick={() => choose(l.number)}
          >
            Start at Level {l.number}
            {l.title ? ` — ${l.title}` : ""}
          </button>
        ))}
      </div>
      {error && (
        <p className="player-error" role="alert">
          Couldn&apos;t save your choice — try again
        </p>
      )}
    </section>
  );
}

export function PlacementFlow({
  levels,
  finished,
}: {
  levels: LevelInfo[];
  finished: SessionSummary | null;
}) {
  const router = useRouter();
  const [session, setSession] = useState<SessionView | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  if (finished) return <PlacementResult summary={finished} levels={levels} />;

  if (session) {
    return (
      <SessionPlayer
        title="Placement quiz"
        questions={session.questions}
        initialAnswered={session.answered}
        submit={(questionId, answer) =>
          submitSessionAnswerAction(session.sessionId, questionId, answer)
        }
        finish={() => finishSessionAction(session.sessionId)}
        renderSummary={(summary) => <PlacementResult summary={summary} levels={levels} />}
      />
    );
  }

  async function run(action: () => Promise<void>) {
    setPending(true);
    setError(false);
    try {
      await action();
    } catch {
      setError(true);
      setPending(false);
    }
  }

  return (
    <section className="placement-intro" aria-labelledby="placement-h">
      <Bugsy size={88} mood="cheer" className="auth-bugsy" />
      <h1 id="placement-h">Find your starting level</h1>
      <p className="placement-copy">
        8 quick questions, about 2 minutes. Strong students can start higher up the map.
      </p>
      <div className="placement-actions">
        <button
          type="button"
          className="auth-btn btn-big"
          disabled={pending}
          onClick={() =>
            run(async () => {
              setSession(await startSessionAction("placement"));
              setPending(false);
            })
          }
        >
          Start
        </button>
        <button
          type="button"
          className="auth-btn auth-btn-secondary"
          disabled={pending}
          onClick={() =>
            run(async () => {
              await skipPlacementAction();
              router.push("/learn");
            })
          }
        >
          Skip — start at Level 1
        </button>
      </div>
      {error && (
        <p className="player-error" role="alert">
          Something went wrong — try again
        </p>
      )}
    </section>
  );
}
