"use client";

import { InlineCode } from "./InlineCode";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import type { PublicQuestion } from "@/content/schema";
import type { AnswerResult } from "@/server/lesson-service";
import type { Answer } from "@/rules/types";
import { CodeBlock } from "@/components/CodeBlock";
import { ChoiceList } from "@/components/ChoiceList";
import { ReviewAiPanel } from "@/components/ReviewAiPanel";
import { FeedbackPanel } from "@/components/FeedbackPanel";
import { playFeedback } from "@/lib/feedback-fx";
import { Icon } from "@/components/Icon";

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

export type SessionPlayerProps<S> = {
  title: string;
  questions: PublicQuestion[];
  initialAnswered: Record<string, Stored>;
  /** Read-only replay of a finished session: no Check, no Finish. */
  readOnly?: boolean;
  /** Header link; omitted when there is nowhere sensible to go back to. */
  back?: { href: string; label: string };
  /** World (level) colour for the progress bar; defaults to the primary colour. */
  world?: number;
  submit(questionId: string, answer: Answer): Promise<AnswerResult>;
  finish(): Promise<S>;
  renderSummary(summary: S): ReactNode;
};

export function SessionPlayer<S>({
  title,
  questions,
  initialAnswered,
  readOnly = false,
  back,
  world,
  submit,
  finish,
  renderSummary,
}: SessionPlayerProps<S>) {
  const [answered, setAnswered] = useState<Record<string, Stored>>(initialAnswered);
  const [index, setIndex] = useState(() => {
    if (readOnly) return 0;
    const first = questions.findIndex((q) => !initialAnswered[q.id]);
    return first === -1 ? questions.length - 1 : first;
  });
  const [draft, setDraft] = useState<Draft>({});
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState<Failure | null>(null);
  const [summary, setSummary] = useState<{ value: S } | null>(null);
  // The question just checked in this visit: only it gets the bounce/shake and sheet slide.
  const [fresh, setFresh] = useState<string | null>(null);

  const feedbackRef = useRef<HTMLDivElement>(null);
  const promptRef = useRef<HTMLHeadingElement>(null);
  const focusTarget = useRef<"feedback" | "prompt" | null>(null);

  useEffect(() => {
    // Move focus after a state change so it never falls to <body>.
    if (focusTarget.current === "feedback") feedbackRef.current?.focus();
    else if (focusTarget.current === "prompt") promptRef.current?.focus();
    focusTarget.current = null;
  });

  if (summary) return <>{renderSummary(summary.value)}</>;

  const q = questions[index];
  if (!q) return <p>There are no questions yet.</p>;
  const stored = answered[q.id];
  const isLast = index === questions.length - 1;
  const shown: Draft = stored ? draftFrom(stored.answer) : draft;
  const answer = toAnswer(q.type, shown);
  const key = stored?.correctAnswer;
  const locked = pending || !!stored;

  async function check() {
    if (!answer || pending) return;
    setPending(true);
    setFailed(null);
    try {
      const res = await submit(q.id, answer);
      focusTarget.current = "feedback";
      playFeedback(res.correct);
      setFresh(q.id);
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
    if (readOnly || pending) return;
    setPending(true);
    setFailed(null);
    try {
      setSummary({ value: await finish() });
    } catch {
      setFailed(failureKind());
    } finally {
      setPending(false);
    }
  }

  const filled = ((index + (stored ? 1 : 0)) / questions.length) * 100;
  const worldVars =
    world !== undefined
      ? ({ "--world": `var(--world-${((world - 1) % 5) + 1})` } as CSSProperties)
      : undefined;

  const actions = (
    <div className="player-actions">
      {!stored && !readOnly && (
        <button
          type="button"
          className="auth-btn btn-big"
          onClick={check}
          disabled={!answer || pending}
        >
          {pending ? "Checking…" : "Check"}
        </button>
      )}
      {stored && !(readOnly && isLast) && (
        <button
          type="button"
          className={`auth-btn btn-big ${stored.correct ? "btn-correct" : "btn-incorrect"}`}
          onClick={next}
          disabled={pending}
        >
          {isLast ? "Finish" : "Continue"}
        </button>
      )}
      {readOnly && isLast && back && (
        <Link href={back.href} className="auth-btn btn-big btn-link">
          Back to path
        </Link>
      )}
    </div>
  );

  return (
    <div className={`player${fresh === q.id ? " player-fresh" : ""}`} style={worldVars}>
      <header className="player-head">
        {back ? (
          <Link href={back.href} className="player-back" title={back.label}>
            <Icon name="close" size={22} />
            <span className="sr-only">{back.label}</span>
          </Link>
        ) : (
          <span />
        )}
        <div className="player-bar" aria-hidden="true">
          <span style={{ width: `${filled}%` }} />
        </div>
      </header>
      <p className="player-progress">
        Question {index + 1} of {questions.length}
      </p>
      <p className="player-title">{title}</p>
      <h1 className="player-prompt" ref={promptRef} tabIndex={-1}><InlineCode text={q.prompt} /></h1>

      {q.type === "review_ai" && (
        <p className="bubble">
          <Icon name="robot" size={20} />
          Here&apos;s your function!
        </p>
      )}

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

      {stored ? (
        // Feedback sheet: the verdict, explanation and Continue sit together at the bottom.
        <div className={`sheet ${stored.correct ? "sheet-correct" : "sheet-incorrect"}`}>
          <FeedbackPanel panelRef={feedbackRef} correct={stored.correct} explanation={stored.explanation} />
          {actions}
        </div>
      ) : (
        actions
      )}
    </div>
  );
}
