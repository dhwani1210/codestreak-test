"use client";

import { finishLessonAction, submitAnswerAction } from "@/app/actions/lesson";
import type { LessonSession } from "@/server/lesson-service";
import { LessonSummary } from "@/components/LessonSummary";
import { SessionPlayer } from "@/components/SessionPlayer";

export function LessonPlayer({ session }: { session: LessonSession }) {
  const { attemptId, mode } = session;
  const readOnly = mode === "review" || !attemptId;
  // Lesson ids look like "l2-u1-lesson3"; the level picks the world colour.
  const world = Number(/^l(\d+)-/.exec(session.lessonId)?.[1]) || undefined;
  return (
    <SessionPlayer
      title={`${session.title}${mode === "review" ? " (review)" : ""}`}
      questions={session.questions}
      initialAnswered={session.answered}
      readOnly={readOnly}
      back={{ href: "/learn", label: "Path" }}
      world={world}
      submit={(questionId, answer) => submitAnswerAction(attemptId!, questionId, answer)}
      finish={() => finishLessonAction(attemptId!)}
      renderSummary={(summary) => <LessonSummary summary={summary} />}
    />
  );
}
