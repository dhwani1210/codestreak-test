"use server";

import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import type { AnswerResult } from "@/server/lesson-service";
import {
  choosePlacementLevel,
  finishSession,
  skipPlacement,
  startSession,
  submitSessionAnswer,
  type SessionSummary,
  type SessionView,
} from "@/server/session-service";

const answerSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("choice"), choiceId: z.string().min(1) }),
  z.object({ kind: z.literal("line"), line: z.number().int() }),
  z.object({
    kind: z.literal("review"),
    verdict: z.enum(["approve", "request_changes"]),
    reasonId: z.string().min(1).optional(),
  }),
]);

const kindSchema = z.enum(["placement", "level_test", "practice", "mistakes"]);
const idSchema = z.string().uuid();
const questionIdSchema = z.string().min(1).max(200);
const levelSchema = z.number().int().min(1).max(100);

export async function startSessionAction(kind: string, level?: number): Promise<SessionView> {
  const user = await requireUser();
  return startSession(
    createAdminSupabase(),
    user.id,
    kindSchema.parse(kind),
    { level: level === undefined ? undefined : levelSchema.parse(level) },
    new Date(),
  );
}

export async function submitSessionAnswerAction(
  sessionId: string,
  questionId: string,
  answer: unknown,
): Promise<AnswerResult> {
  const user = await requireUser();
  return submitSessionAnswer(
    createAdminSupabase(),
    user.id,
    idSchema.parse(sessionId),
    questionIdSchema.parse(questionId),
    answerSchema.parse(answer),
  );
}

export async function finishSessionAction(sessionId: string): Promise<SessionSummary> {
  const user = await requireUser();
  return finishSession(createAdminSupabase(), user.id, idSchema.parse(sessionId), new Date());
}

export async function choosePlacementLevelAction(level: number): Promise<void> {
  const user = await requireUser();
  await choosePlacementLevel(createAdminSupabase(), user.id, levelSchema.parse(level));
}

export async function skipPlacementAction(): Promise<void> {
  const user = await requireUser();
  await skipPlacement(createAdminSupabase(), user.id);
}
