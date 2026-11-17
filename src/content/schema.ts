import { z } from "zod";
import type { QuestionType, AnswerKey } from "../rules/types";

export type Choice = { id: string; text: string };

export type QuestionFile = {
  id: string;
  type: QuestionType;
  prompt: string;
  code: string;
  choices?: Choice[];
  answer: AnswerKey;
  explanation: string;
};

export type LessonFile = { id: string; title: string; questions: QuestionFile[] };

export type CourseFile = {
  id: string;
  title: string;
  levels: {
    number: number;
    title: string;
    units: { id: string; title: string; lessons: string[] }[];
  }[];
};

export type PoolQuestion = QuestionFile & { level: number };

export type PoolFile = {
  id: string;
  kind: "placement" | "level_test";
  level?: number;
  questions: PoolQuestion[];
};

export type LoadedCourse = {
  course: CourseFile;
  lessons: Map<string, LessonFile>;
  placement: PoolFile | null;
  levelTests: Map<number, PoolFile>;
};

export type PublicQuestion = Omit<QuestionFile, "answer" | "explanation">;

const choiceSchema = z.object({ id: z.string().min(1), text: z.string() });

const answerSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("choice"), choiceId: z.string().min(1) }),
  z.object({ kind: z.literal("line"), line: z.number().int() }),
  z.object({
    kind: z.literal("review"),
    verdict: z.enum(["approve", "request_changes"]),
    reasonId: z.string().min(1).optional(),
  }),
]);

const questionSchema = z.object({
  id: z.string().min(1),
  type: z.enum(["predict_output", "tap_bug", "pick_fix", "breaking_input", "review_ai"]),
  prompt: z.string().min(1),
  code: z.string(),
  choices: z.array(choiceSchema).optional(),
  answer: answerSchema,
  explanation: z.string().min(1),
});

export const poolSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(["placement", "level_test"]),
  level: z.number().int().optional(),
  questions: z.array(questionSchema.extend({ level: z.number().int() })),
});

export const lessonSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  questions: z.array(questionSchema),
});

export const courseSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  levels: z.array(
    z.object({
      number: z.number().int(),
      title: z.string().min(1),
      units: z.array(
        z.object({
          id: z.string().min(1),
          title: z.string().min(1),
          lessons: z.array(z.string().min(1)),
        }),
      ),
    }),
  ),
});
