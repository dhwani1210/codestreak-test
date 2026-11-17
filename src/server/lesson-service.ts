import type { SupabaseClient } from "@supabase/supabase-js";
import type { PublicQuestion } from "@/content/schema";
import { toLocalDate } from "@/rules/dates";
import { isCorrect } from "@/rules/check";
import { applyCompletion, displayStreak, type StreakState } from "@/rules/streak";
import { scoreLesson } from "@/rules/xp";
import type { Answer, AnswerKey } from "@/rules/types";

export type LessonStatus = "locked" | "available" | "completed";

export type PathView = {
  levels: {
    number: number;
    title: string;
    units: {
      id: string;
      title: string;
      lessons: { id: string; title: string; status: LessonStatus }[];
    }[];
  }[];
  nextLessonId: string | null;
  doneToday: boolean;
  streak: number;
  xpTotal: number;
};

export type AnswerResult = { correct: boolean; correctAnswer: AnswerKey; explanation: string };

export type LessonSession = {
  attemptId: string | null;
  lessonId: string;
  title: string;
  mode: "learn" | "review";
  questions: PublicQuestion[];
  answered: Record<string, { answer: Answer } & AnswerResult>;
};

export type LessonSummary = {
  correctCount: number;
  total: number;
  xpEarned: number;
  streak: { current: number; longest: number; increased: boolean };
};

type Db = SupabaseClient;

type AttemptRow = {
  id: string;
  user_id: string;
  lesson_id: string;
  completed_at: string | null;
  xp_earned: number;
};

type ProfileRow = {
  xp_total: number;
  current_streak: number;
  longest_streak: number;
  last_completed_date: string | null;
  time_zone: string;
  // Added by a later migration; not selected yet, so it is undefined and reads as 0.
  streak_freezes?: number;
};

function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

async function getProfile(db: Db, userId: string): Promise<ProfileRow> {
  const row = must(
    await db
      .from("profiles")
      .select("xp_total, current_streak, longest_streak, last_completed_date, time_zone")
      .eq("id", userId)
      .single<ProfileRow>(),
  );
  return row;
}

function streakState(p: ProfileRow): StreakState {
  return {
    current: p.current_streak,
    longest: p.longest_streak,
    lastCompletedDate: p.last_completed_date,
    freezes: p.streak_freezes ?? 0,
  };
}

type CourseLesson = { id: string; title: string };
type CourseUnit = { id: string; title: string; lessons: CourseLesson[] };
type CourseLevel = { number: number; title: string; units: CourseUnit[] };

/** Course structure in order: level number, unit position, lesson position. Levels without units are dropped. */
async function loadCourseOrder(db: Db): Promise<CourseLevel[]> {
  const levels = must(
    await db.from("levels").select("number, title").order("number", { ascending: true }),
  );
  const units = must(
    await db.from("units").select("id, level_number, position, title").order("position"),
  );
  const lessons = must(
    await db.from("lessons").select("id, unit_id, position, title").order("position"),
  );
  return levels
    .map((l) => ({
      number: l.number as number,
      title: l.title as string,
      units: units
        .filter((u) => u.level_number === l.number)
        .map((u) => ({
          id: u.id as string,
          title: u.title as string,
          lessons: lessons
            .filter((x) => x.unit_id === u.id)
            .map((x) => ({ id: x.id as string, title: x.title as string })),
        })),
    }))
    .filter((l) => l.units.length > 0);
}

export async function getLearningPath(db: Db, userId: string, now: Date): Promise<PathView> {
  const [course, profile, attempts] = await Promise.all([
    loadCourseOrder(db),
    getProfile(db, userId),
    db
      .from("lesson_attempts")
      .select("lesson_id, completed_local_date")
      .eq("user_id", userId)
      .not("completed_at", "is", null)
      .then((r) => must(r)),
  ]);

  const completed = new Set(attempts.map((a) => a.lesson_id as string));
  const today = toLocalDate(now, profile.time_zone);
  const doneToday = attempts.some((a) => a.completed_local_date === today);

  let previousDone = true;
  let nextLessonId: string | null = null;
  const levels = course.map((level) => ({
    number: level.number,
    title: level.title,
    units: level.units.map((unit) => ({
      id: unit.id,
      title: unit.title,
      lessons: unit.lessons.map((lesson) => {
        let status: LessonStatus;
        if (completed.has(lesson.id)) {
          status = "completed";
        } else if (previousDone) {
          status = "available";
          nextLessonId ??= lesson.id;
        } else {
          status = "locked";
        }
        previousDone = status === "completed";
        return { id: lesson.id, title: lesson.title, status };
      }),
    })),
  }));

  return {
    levels,
    nextLessonId,
    doneToday,
    streak: displayStreak(streakState(profile), today),
    xpTotal: profile.xp_total,
  };
}

type QuestionRow = {
  id: string;
  type: PublicQuestion["type"];
  prompt: string;
  code: string | null;
  choices: PublicQuestion["choices"] | null;
};

async function loadQuestions(db: Db, lessonId: string): Promise<PublicQuestion[]> {
  const rows = must(
    await db
      .from("questions")
      .select("id, type, prompt, code, choices")
      .eq("lesson_id", lessonId)
      .order("position")
      .returns<QuestionRow[]>(),
  );
  // Built field by field so no answer/explanation key can ever slip in.
  return rows.map((r) => {
    const q: PublicQuestion = { id: r.id, type: r.type, prompt: r.prompt, code: r.code ?? "" };
    if (r.choices) q.choices = r.choices;
    return q;
  });
}

async function loadAnswered(
  db: Db,
  attemptId: string,
): Promise<Record<string, { answer: Answer } & AnswerResult>> {
  const stored = must(
    await db
      .from("attempt_answers")
      .select("question_id, answer, is_correct")
      .eq("attempt_id", attemptId),
  );
  if (stored.length === 0) return {};
  const keys = must(
    await db
      .from("question_keys")
      .select("question_id, answer, explanation")
      .in(
        "question_id",
        stored.map((s) => s.question_id as string),
      ),
  );
  const keyById = new Map(keys.map((k) => [k.question_id as string, k]));
  const out: Record<string, { answer: Answer } & AnswerResult> = {};
  for (const s of stored) {
    const k = keyById.get(s.question_id as string)!;
    out[s.question_id as string] = {
      answer: s.answer as Answer,
      correct: s.is_correct as boolean,
      correctAnswer: k.answer as AnswerKey,
      explanation: k.explanation as string,
    };
  }
  return out;
}

async function findAttempt(
  db: Db,
  userId: string,
  lessonId: string,
  completed: boolean,
): Promise<AttemptRow | null> {
  let q = db.from("lesson_attempts").select("*").eq("user_id", userId).eq("lesson_id", lessonId);
  q = completed ? q.not("completed_at", "is", null) : q.is("completed_at", null);
  return must(await q.maybeSingle<AttemptRow>());
}

export async function startLesson(db: Db, userId: string, lessonId: string): Promise<LessonSession> {
  const lesson = must(
    await db
      .from("lessons")
      .select("id, title")
      .eq("id", lessonId)
      .maybeSingle<{ id: string; title: string }>(),
  );
  if (!lesson) throw new Error("lesson_not_found");

  const path = await getLearningPath(db, userId, new Date());
  const status = path.levels
    .flatMap((l) => l.units.flatMap((u) => u.lessons))
    .find((l) => l.id === lessonId)?.status;
  if (!status || status === "locked") throw new Error("lesson_locked");

  const questions = await loadQuestions(db, lessonId);
  const base = { lessonId, title: lesson.title, questions };

  if (status === "completed") {
    const done = await findAttempt(db, userId, lessonId, true);
    return {
      ...base,
      attemptId: null,
      mode: "review",
      answered: done ? await loadAnswered(db, done.id) : {},
    };
  }

  let attempt = await findAttempt(db, userId, lessonId, false);
  if (!attempt) {
    const ins = await db
      .from("lesson_attempts")
      .insert({ user_id: userId, lesson_id: lessonId })
      .select("*")
      .single<AttemptRow>();
    if (ins.error) {
      // 23505: a concurrent start won the one-open-attempt index; use theirs.
      if (ins.error.code !== "23505") throw new Error(ins.error.message);
      attempt = await findAttempt(db, userId, lessonId, false);
      if (!attempt) throw new Error("attempt_not_found");
    } else {
      attempt = ins.data;
    }
  }

  return {
    ...base,
    attemptId: attempt.id,
    mode: "learn",
    answered: await loadAnswered(db, attempt.id),
  };
}

async function ownedAttempt(db: Db, userId: string, attemptId: string): Promise<AttemptRow> {
  const attempt = must(
    await db
      .from("lesson_attempts")
      .select("*")
      .eq("id", attemptId)
      .eq("user_id", userId)
      .maybeSingle<AttemptRow>(),
  );
  if (!attempt) throw new Error("attempt_not_found");
  return attempt;
}

export async function submitAnswer(
  db: Db,
  userId: string,
  attemptId: string,
  questionId: string,
  answer: Answer,
): Promise<AnswerResult> {
  const attempt = await ownedAttempt(db, userId, attemptId);
  if (attempt.completed_at) throw new Error("attempt_completed");

  const question = must(
    await db
      .from("questions")
      .select("id")
      .eq("id", questionId)
      .eq("lesson_id", attempt.lesson_id)
      .maybeSingle(),
  );
  if (!question) throw new Error("question_not_in_lesson");

  const key = must(
    await db
      .from("question_keys")
      .select("answer, explanation")
      .eq("question_id", questionId)
      .single<{ answer: AnswerKey; explanation: string }>(),
  );
  const correctAnswer = key.answer;

  // First write wins; a repeat leaves the stored row untouched.
  const up = await db
    .from("attempt_answers")
    .upsert(
      {
        attempt_id: attemptId,
        question_id: questionId,
        answer,
        is_correct: isCorrect(correctAnswer, answer),
      },
      { onConflict: "attempt_id,question_id", ignoreDuplicates: true },
    );
  if (up.error) throw new Error(up.error.message);

  const stored = must(
    await db
      .from("attempt_answers")
      .select("is_correct")
      .eq("attempt_id", attemptId)
      .eq("question_id", questionId)
      .single<{ is_correct: boolean }>(),
  );
  return {
    correct: stored.is_correct,
    correctAnswer,
    explanation: key.explanation,
  };
}

async function storedSummary(
  db: Db,
  userId: string,
  attemptId: string,
  total: number,
): Promise<LessonSummary> {
  const attempt = await ownedAttempt(db, userId, attemptId);
  const answers = must(
    await db.from("attempt_answers").select("is_correct").eq("attempt_id", attemptId),
  );
  const profile = await getProfile(db, userId);
  return {
    correctCount: answers.filter((a) => a.is_correct).length,
    total,
    xpEarned: attempt.xp_earned,
    streak: { current: profile.current_streak, longest: profile.longest_streak, increased: false },
  };
}

const MAX_FINISH_RETRIES = 5;

export async function finishLesson(
  db: Db,
  userId: string,
  attemptId: string,
  now: Date,
): Promise<LessonSummary> {
  const attempt = await ownedAttempt(db, userId, attemptId);

  const questions = must(
    await db.from("questions").select("id").eq("lesson_id", attempt.lesson_id).order("position"),
  );
  const total = questions.length;

  if (attempt.completed_at) return storedSummary(db, userId, attemptId, total);

  const answers = must(
    await db
      .from("attempt_answers")
      .select("question_id, is_correct")
      .eq("attempt_id", attemptId),
  );
  const byQuestion = new Map(answers.map((a) => [a.question_id as string, a.is_correct as boolean]));
  if (questions.some((q) => !byQuestion.has(q.id as string))) throw new Error("lesson_incomplete");

  const results = questions.map((q) => byQuestion.get(q.id as string)!);
  const xp = scoreLesson(results);

  // The claim (completed_at null -> now) and the XP/streak write happen in one database
  // transaction (complete_lesson_attempt), so a crash can never claim without awarding.
  // The function locks the profile and re-checks the streak fields this computation was
  // based on; if another lesson finished in between it raises profile_changed and we retry.
  for (let tries = 0; ; tries++) {
    const profile = await getProfile(db, userId);
    const today = toLocalDate(now, profile.time_zone);
    const before = streakState(profile);
    const { state, increased } = applyCompletion(before, today);

    const { data: claimed, error } = await db.rpc("complete_lesson_attempt", {
      p_attempt_id: attemptId,
      p_user_id: userId,
      p_completed_at: now.toISOString(),
      p_local_date: today,
      p_xp: xp,
      p_expected_current: before.current,
      p_expected_longest: before.longest,
      p_expected_last_completed: before.lastCompletedDate,
      p_current: state.current,
      p_longest: state.longest,
      p_last_completed: state.lastCompletedDate,
    });
    if (error) {
      if (error.message === "profile_changed" && tries < MAX_FINISH_RETRIES) continue;
      throw new Error(error.message);
    }
    if (!claimed) return storedSummary(db, userId, attemptId, total);

    return {
      correctCount: results.filter(Boolean).length,
      total,
      xpEarned: xp,
      streak: { current: state.current, longest: state.longest, increased },
    };
  }
}
