"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { finishLessonAction, submitAnswerAction } from "@/app/actions/lesson";
import type {
  AnswerResult,
  LessonSession,
  LessonSummary as Summary,
} from "@/server/lesson-service";
import type { Answer } from "@/rules/types";
import { CodeBlock } from "@/components/CodeBlock";
import { ChoiceList } from "@/components/ChoiceList";
import { ReviewAiPanel } from "@/components/ReviewAiPanel";
import { FeedbackPanel } from "@/components/FeedbackPanel";
import { LessonSummary } from "@/components/LessonSummary";

type Stored = { answer: Answer } & AnswerResult;
type Draft = {
  choiceId?: string;
  line?: number;
  verdict?: "approve" | "request_changes";
  reasonId?: string;
};

function toAnswer(type: string, d: Draft): Answer | null {
  if (type === "tap_bug") return d.line ? { kind: "line", line: d.line } : null;
  if (type === "review_ai") {
    if (d.verdict === "approve") return { kind: "review", verdict: "approve" };
    if (d.verdict === "request_changes" && d.reasonId)
      return { kind: "review", verdict: "request_changes", reasonId: d.reasonId };
    return null;
  }
  return d.choiceId ? { kind: "choice", choiceId: d.choiceId } : null;
}

type Failure = "offline" | "error";

/** Why a save failed: offline if the browser says so, otherwise a server-side problem. */
function failureKind(): Failure {
  return typeof navigator !== "undefined" && navigator.onLine === false ? "offline" : "error";
}

function draftFrom(a: Answer): Draft {
  if (a.kind === "line") return { line: a.line };
  if (a.kind === "choice") return { choiceId: a.choiceId };
  return { verdict: a.verdict, reasonId: a.reasonId };
}

export function LessonPlayer({ session }: { session: LessonSession }) {
  const { questions, mode } = session;
  const [answered, setAnswered] = useState<Record<string, Stored>>(session.answered);
  const [index, setIndex] = useState(() => {
    if (mode === "review") return 0;
    const first = questions.findIndex((q) => !session.answered[q.id]);
    return first === -1 ? questions.length - 1 : first;
  });
  const [draft, setDraft] = useState<Draft>({});
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState<Failure | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);

  const feedbackRef = useRef<HTMLDivElement>(null);
  const promptRef = useRef<HTMLHeadingElement>(null);
  const focusTarget = useRef<"feedback" | "prompt" | null>(null);

  useEffect(() => {
    // Move focus after a state change so it never falls to <body>.
    if (focusTarget.current === "feedback") feedbackRef.current?.focus();
    else if (focusTarget.current === "prompt") promptRef.current?.focus();
    focusTarget.current = null;
  });

  if (summary) return <LessonSummary summary={summary} />;

  const q = questions[index];
  if (!q) return <p>This lesson has no questions yet.</p>;
  const stored = answered[q.id];
  const isLast = index === questions.length - 1;
  const shown: Draft = stored ? draftFrom(stored.answer) : draft;
  const answer = toAnswer(q.type, shown);
  const key = stored?.correctAnswer;
  const locked = pending || !!stored;

  async function check() {
    if (!answer || !session.attemptId || pending) return;
    setPending(true);
    setFailed(null);
    try {
      const res = await submitAnswerAction(session.attemptId, q.id, answer);
      focusTarget.current = "feedback";
      setAnswered((prev) => ({ ...prev, [q.id]: { answer, ...res } }));
    } catch {
      // Production masks server errors, so any failure is treated as "not saved".
      setFailed(failureKind());
    } finally {
      setPending(false);
    }
  }

  async function next() {
    if (!isLast) {
      focusTarget.current = "prompt";
      setDraft({});
      setFailed(null);
      setIndex(index + 1);
      return;
    }
    if (mode === "review") return;
    if (!session.attemptId || pending) return;
    setPending(true);
    setFailed(null);
    try {
      setSummary(await finishLessonAction(session.attemptId));
    } catch {
      setFailed(failureKind());
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="player">
      <header className="player-head">
        <Link href="/learn" className="player-back">
          ← Path
        </Link>
        <p className="player-progress">
          Question {index + 1} of {questions.length}
        </p>
      </header>
      <p className="player-title">
        {session.title}
        {mode === "review" ? " (review)" : ""}
      </p>
      <h1 className="player-prompt" ref={promptRef} tabIndex={-1}>{q.prompt}</h1>

      {q.type === "tap_bug" ? (
        <CodeBlock
          code={q.code}
          selectableLines
          selectedLine={shown.line}
          highlightLine={key?.kind === "line" ? key.line : undefined}
          disabled={locked}
          onSelectLine={(line) => setDraft({ line })}
        />
      ) : (
        <CodeBlock code={q.code} />
      )}

      {q.type === "review_ai" ? (
        <ReviewAiPanel
          key={q.id}
          questionId={q.id}
          choices={q.choices ?? []}
          verdict={shown.verdict}
          reasonId={shown.reasonId}
          onVerdict={(verdict) => setDraft({ verdict })}
          onReason={(reasonId) => setDraft((d) => ({ ...d, reasonId }))}
          disabled={locked}
          correct={key}
        />
      ) : q.type !== "tap_bug" ? (
        <ChoiceList
          key={q.id}
          name={q.id}
          legend="Choose an answer"
          choices={q.choices ?? []}
          selectedId={shown.choiceId}
          onSelect={(choiceId) => setDraft({ choiceId })}
          disabled={locked}
          correctId={key?.kind === "choice" ? key.choiceId : undefined}
        />
      ) : null}

      {stored && <FeedbackPanel
          panelRef={feedbackRef}
          correct={stored.correct}
          explanation={stored.explanation}
        />}

      <div aria-live="assertive">
        {failed && (
          <p className="player-error" role="alert">
            {failed === "offline"
              ? "Not saved — check your connection"
              : "Couldn't save — try again"}{" "}
            <button
              type="button"
              className="auth-btn auth-btn-secondary"
              onClick={stored ? next : check}
              disabled={pending}
            >
              Retry
            </button>
          </p>
        )}
      </div>

      <div className="player-actions">
        {!stored && mode === "learn" && (
          <button
            type="button"
            className="auth-btn"
            onClick={check}
            disabled={!answer || pending}
          >
            {pending ? "Checking…" : "Check"}
          </button>
        )}
        {stored && !(mode === "review" && isLast) && (
          <button type="button" className="auth-btn" onClick={next} disabled={pending}>
            {isLast ? "Finish" : "Continue"}
          </button>
        )}
        {mode === "review" && isLast && (
          <Link href="/learn" className="auth-btn btn-link">
            Back to path
          </Link>
        )}
      </div>
    </div>
  );
}
