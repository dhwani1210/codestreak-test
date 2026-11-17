"use client";

import { finishLessonAction, submitAnswerAction } from "@/app/actions/lesson";
import type { LessonSession } from "@/server/lesson-service";
import { LessonSummary } from "@/components/LessonSummary";
import { SessionPlayer } from "@/components/SessionPlayer";

export function LessonPlayer({ session }: { session: LessonSession }) {
  const { attemptId, mode } = session;
  const readOnly = mode === "review" || !attemptId;
  return (
    <SessionPlayer
      title={`${session.title}${mode === "review" ? " (review)" : ""}`}
      questions={session.questions}
      initialAnswered={session.answered}
      readOnly={readOnly}
      back={{ href: "/learn", label: "← Path" }}
      submit={(questionId, answer) => submitAnswerAction(attemptId!, questionId, answer)}
      finish={() => finishLessonAction(attemptId!)}
      renderSummary={(summary) => <LessonSummary summary={summary} />}
    />
  );
}
