"use server";

import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import {
  finishLesson,
  startLesson,
  submitAnswer,
  type AnswerResult,
  type LessonSession,
  type LessonSummary,
} from "@/server/lesson-service";

// Server actions receive untrusted input, so validate the shape at runtime.
const answerSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("choice"), choiceId: z.string().min(1) }),
  z.object({ kind: z.literal("line"), line: z.number().int() }),
  z.object({
    kind: z.literal("review"),
    verdict: z.enum(["approve", "request_changes"]),
    reasonId: z.string().min(1).optional(),
  }),
]);

const idSchema = z.string().min(1).max(200);

export async function startLessonAction(lessonId: string): Promise<LessonSession> {
  const user = await requireUser();
  return startLesson(createAdminSupabase(), user.id, idSchema.parse(lessonId));
}

export async function submitAnswerAction(
  attemptId: string,
  questionId: string,
  answer: unknown,
): Promise<AnswerResult> {
  const user = await requireUser();
  return submitAnswer(
    createAdminSupabase(),
    user.id,
    idSchema.parse(attemptId),
    idSchema.parse(questionId),
    answerSchema.parse(answer),
  );
}

export async function finishLessonAction(attemptId: string): Promise<LessonSummary> {
  const user = await requireUser();
  return finishLesson(createAdminSupabase(), user.id, idSchema.parse(attemptId), new Date());
}
