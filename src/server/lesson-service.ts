import type { SupabaseClient } from "@supabase/supabase-js";
import type { PublicQuestion } from "@/content/schema";
import { toLocalDate } from "@/rules/dates";
import { isCorrect } from "@/rules/check";
import {
  applyCompletion,
  displayStreak,
  endedStreak,
  isStreakFrozen,
  type StreakState,
} from "@/rules/streak";
import { LEVEL_TEST_MAX_QUESTIONS, scoreLesson } from "@/rules/xp";
import type { Answer, AnswerKey } from "@/rules/types";

import { computePath, type LessonStatus } from "@/rules/path";
import { shuffleChoices } from "@/server/shuffle";
import { celebrationsFor, type Celebration } from "@/rules/celebrations";

export type { LessonStatus };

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
  /** Length of a streak that ended since the learner's last visit, or null. */
  endedStreak: number | null;
  unlockedLevel: number;
  /** Levels already open to the learner by any route. */
  openLevels: number[];
  xpTotal: number;
  levelTestLevel: number | null;
  /** Questions the next level test will ask (pool size, capped); null when no test is on offer. */
  levelTestQuestionCount: number | null;
  courseComplete: boolean;
  freezes: number;
  /** Missed day(s) covered by held freezes: the streak is alive until the learner does something today. */
  streakFrozen: boolean;
  mistakesCount: number;
  /** True when no available, non-completed lesson remains at or above the learner's unlocked level. */
  practiceAvailable: boolean;
  /** Practice was already completed today (profile time zone); it is offered once per local day. */
  practiceDoneToday: boolean;
  placed: boolean;
};

export type AnswerResult = {
  correct: boolean;
  correctAnswer: AnswerKey;
  explanation: string;
};

export type LessonSession = {
  attemptId: string | null;
  lessonId: string;
  title: string;
  mode: "learn" | "review";
  questions: PublicQuestion[];
  answered: Record<string, { answer: Answer } & AnswerResult>;
};

/** Totals shown on the course-complete screen. */
export type CourseStats = {
  xpTotal: number;
  longestStreak: number;
  questionsAnswered: number;
  practiceAvailable: boolean;
};

export type LessonSummary = {
  correctCount: number;
  total: number;
  xpEarned: number;
  streak: {
    current: number;
    longest: number;
    increased: boolean;
    freezesUsed: number;
  };
  celebrations: Celebration[];
  /** Present only on the one finish that completed the course. */
  courseStats: CourseStats | null;
};

export type Db = SupabaseClient;

type AttemptRow = {
  id: string;
  user_id: string;
  lesson_id: string;
  completed_at: string | null;
  xp_earned: number;
};

export type ProfileRow = {
  xp_total: number;
  current_streak: number;
  longest_streak: number;
  last_completed_date: string | null;
  time_zone: string;
  streak_freezes: number;
  unlocked_level: number;
  placed_at: string | null;
};

export function must<T>(res: {
  data: T | null;
  error: { message: string } | null;
}): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

/** Marks a question as an outstanding mistake (re-opens it if it was cleared). */
export async function recordMistake(
  db: Db,
  userId: string,
  questionId: string,
): Promise<void> {
  const res = await db
    .from("mistakes")
    .upsert(
      {
        user_id: userId,
        question_id: questionId,
        created_at: new Date().toISOString(),
        cleared_at: null,
      },
      { onConflict: "user_id,question_id" },
    );
  if (res.error) throw new Error(res.error.message);
}

export async function getProfile(db: Db, userId: string): Promise<ProfileRow> {
  const row = must(
    await db
      .from("profiles")
      .select(
        "xp_total, current_streak, longest_streak, last_completed_date, streak_freezes, time_zone, unlocked_level, placed_at",
      )
      .eq("id", userId)
      .single<ProfileRow>(),
  );
  return row;
}

export function streakState(p: ProfileRow): StreakState {
  return {
    current: p.current_streak,
    longest: p.longest_streak,
    lastCompletedDate: p.last_completed_date,
    freezes: p.streak_freezes,
  };
}

type CourseLesson = { id: string; title: string };
type CourseUnit = { id: string; title: string; lessons: CourseLesson[] };
type CourseLevel = { number: number; title: string; units: CourseUnit[] };

/** Course structure in order: level number, unit position, lesson position. Levels without units are dropped. */
export async function loadCourseOrder(db: Db): Promise<CourseLevel[]> {
  const levels = must(
    await db
      .from("levels")
      .select("number, title")
      .order("number", { ascending: true }),
  );
  const units = must(
    await db
      .from("units")
      .select("id, level_number, position, title")
      .order("position"),
  );
  const lessons = must(
    await db
      .from("lessons")
      .select("id, unit_id, position, title")
      .order("position"),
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
    .filter((l) => l.units.some((u) => u.lessons.length > 0));
}

/** Level-test pool size per level. */
async function levelTestPools(db: Db): Promise<Map<number, number>> {
  const rows = must(
    await db.from("questions").select("level_number").eq("pool", "level_test"),
  );
  const out = new Map<number, number>();
  for (const r of rows)
    out.set(
      r.level_number as number,
      (out.get(r.level_number as number) ?? 0) + 1,
    );
  return out;
}

/** Shared by the path view and startLesson so both use the same unlocking rules. */
export async function computeUserPath(db: Db, userId: string) {
  const [course, profile, attempts, tests, mistakes] = await Promise.all([
    loadCourseOrder(db),
    getProfile(db, userId),
    db
      .from("lesson_attempts")
      .select("lesson_id, completed_local_date")
      .eq("user_id", userId)
      .not("completed_at", "is", null)
      .then((r) => must(r)),
    levelTestPools(db),
    db
      .from("mistakes")
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId)
      .is("cleared_at", null)
      .then((r) => {
        if (r.error) throw new Error(r.error.message);
        return r.count ?? 0;
      }),
  ]);
  const completed = new Set(attempts.map((a) => a.lesson_id as string));
  const computed = computePath(
    {
      levels: course.map((l) => ({
        number: l.number,
        units: l.units.map((u) => ({
          id: u.id,
          lessons: u.lessons.map((x) => x.id),
        })),
      })),
    },
    completed,
    profile.unlocked_level,
    (n) => tests.has(n),
  );
  return { course, profile, attempts, computed, mistakes, tests };
}

/** Whether the learner finished a practice session on the given local date. */
export async function practiceCompletedOn(
  db: Db,
  userId: string,
  localDate: string,
): Promise<boolean> {
  const rows = must(
    await db
      .from("review_sessions")
      .select("id")
      .eq("user_id", userId)
      .eq("kind", "practice")
      .eq("completed_local_date", localDate)
      .limit(1),
  );
  return rows.length > 0;
}

export async function getLearningPath(
  db: Db,
  userId: string,
  now: Date,
): Promise<PathView> {
  const { course, profile, computed, mistakes, tests } = await computeUserPath(
    db,
    userId,
  );
  const today = toLocalDate(now, profile.time_zone);
  // Any activity that earns streak credit counts, so this follows the streak's last completed date.
  const doneToday =
    profile.last_completed_date !== null &&
    profile.last_completed_date >= today;
  const practiceDoneToday =
    computed.practiceAvailable &&
    (await practiceCompletedOn(db, userId, today));

  const levels = course.map((level) => ({
    number: level.number,
    title: level.title,
    units: level.units.map((unit) => ({
      id: unit.id,
      title: unit.title,
      lessons: unit.lessons.map((lesson) => ({
        id: lesson.id,
        title: lesson.title,
        status: computed.status.get(lesson.id) ?? ("locked" as LessonStatus),
      })),
    })),
  }));

  return {
    levels,
    nextLessonId: computed.nextLessonId,
    doneToday,
    streak: displayStreak(streakState(profile), today),
    endedStreak: endedStreak(streakState(profile), today),
    streakFrozen: isStreakFrozen(streakState(profile), today),
    unlockedLevel: profile.unlocked_level,
    openLevels: computed.openLevels,
    xpTotal: profile.xp_total,
    levelTestLevel: computed.levelTestLevel,
    levelTestQuestionCount:
      computed.levelTestLevel === null
        ? null
        : Math.min(
            LEVEL_TEST_MAX_QUESTIONS,
            tests.get(computed.levelTestLevel) ?? 0,
          ),
    courseComplete: computed.courseComplete,
    freezes: profile.streak_freezes,
    mistakesCount: mistakes,
    practiceAvailable: computed.practiceAvailable && !practiceDoneToday,
    practiceDoneToday,
    placed: profile.placed_at !== null,
  };
}

export type QuestionRow = {
  id: string;
  type: PublicQuestion["type"];
  prompt: string;
  code: string | null;
  choices: PublicQuestion["choices"] | null;
};

async function loadQuestions(
  db: Db,
  lessonId: string,
  seedId: string,
): Promise<PublicQuestion[]> {
  const rows = must(
    await db
      .from("questions")
      .select("id, type, prompt, code, choices")
      .eq("lesson_id", lessonId)
      .order("position")
      .returns<QuestionRow[]>(),
  );
  return rows.map((r) =>
    shuffleChoices(toPublicQuestion(r), `${seedId}:${r.id}`),
  );
}

/** Built field by field so no answer/explanation key can ever slip in. */
export function toPublicQuestion(r: QuestionRow): PublicQuestion {
  const q: PublicQuestion = {
    id: r.id,
    type: r.type,
    prompt: r.prompt,
    code: r.code ?? "",
  };
  if (r.choices) q.choices = r.choices;
  return q;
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
  return withKeys(db, stored);
}

/** Attaches the correct answer and explanation to already-submitted answers. */
export async function withKeys(
  db: Db,
  stored: { question_id: unknown; answer: unknown; is_correct: unknown }[],
): Promise<Record<string, { answer: Answer } & AnswerResult>> {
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
  let q = db
    .from("lesson_attempts")
    .select("*")
    .eq("user_id", userId)
    .eq("lesson_id", lessonId);
  q = completed
    ? q.not("completed_at", "is", null)
    : q.is("completed_at", null);
  return must(await q.maybeSingle<AttemptRow>());
}

export async function startLesson(
  db: Db,
  userId: string,
  lessonId: string,
): Promise<LessonSession> {
  const lesson = must(
    await db
      .from("lessons")
      .select("id, title")
      .eq("id", lessonId)
      .maybeSingle<{ id: string; title: string }>(),
  );
  if (!lesson) throw new Error("lesson_not_found");

  const status = (await computeUserPath(db, userId)).computed.status.get(
    lessonId,
  );
  if (!status || status === "locked") throw new Error("lesson_locked");

  if (status === "completed") {
    const done = await findAttempt(db, userId, lessonId, true);
    // Seeded by the completed attempt so the review order is stable.
    const questions = await loadQuestions(db, lessonId, done?.id ?? lessonId);
    return {
      lessonId,
      title: lesson.title,
      questions,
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
    lessonId,
    title: lesson.title,
    questions: await loadQuestions(db, lessonId, attempt.id),
    attemptId: attempt.id,
    mode: "learn",
    answered: await loadAnswered(db, attempt.id),
  };
}

async function ownedAttempt(
  db: Db,
  userId: string,
  attemptId: string,
): Promise<AttemptRow> {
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
  const up = await db.from("attempt_answers").upsert(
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
  if (!stored.is_correct) await recordMistake(db, userId, questionId);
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
    await db
      .from("attempt_answers")
      .select("is_correct")
      .eq("attempt_id", attemptId),
  );
  const profile = await getProfile(db, userId);
  return {
    correctCount: answers.filter((a) => a.is_correct).length,
    total,
    xpEarned: attempt.xp_earned,
    streak: {
      current: profile.current_streak,
      longest: profile.longest_streak,
      increased: false,
      freezesUsed: 0,
    },
    celebrations: [],
    courseStats: null,
  };
}

type UserPath = Awaited<ReturnType<typeof computeUserPath>>;

/**
 * After a claiming finish: if the course is now complete, stamp `course_completed_at` with a
 * conditional update (only one finish ever gets a row back) and return the totals for that finish.
 */
export async function claimCourseComplete(
  db: Db,
  userId: string,
  path: UserPath,
  now: Date,
): Promise<CourseStats | null> {
  if (!path.computed.courseComplete) return null;
  const rows = must(
    await db
      .from("profiles")
      .update({ course_completed_at: now.toISOString() })
      .eq("id", userId)
      .is("course_completed_at", null)
      .select("xp_total, longest_streak"),
  );
  if (rows.length === 0) return null;
  const today = toLocalDate(now, path.profile.time_zone);
  const [practiceDoneToday, lessonAnswers, reviewAnswers] = await Promise.all([
    path.computed.practiceAvailable
      ? practiceCompletedOn(db, userId, today)
      : Promise.resolve(false),
    db
      .from("attempt_answers")
      .select("question_id, lesson_attempts!inner(user_id)", {
        count: "exact",
        head: true,
      })
      .eq("lesson_attempts.user_id", userId),
    db
      .from("review_answers")
      .select("question_id, review_sessions!inner(user_id, kind)", {
        count: "exact",
        head: true,
      })
      .eq("review_sessions.user_id", userId)
      .neq("review_sessions.kind", "placement"),
  ]);
  for (const r of [lessonAnswers, reviewAnswers])
    if (r.error) throw new Error(r.error.message);
  return {
    xpTotal: rows[0].xp_total as number,
    longestStreak: rows[0].longest_streak as number,
    questionsAnswered: (lessonAnswers.count ?? 0) + (reviewAnswers.count ?? 0),
    practiceAvailable: path.computed.practiceAvailable && !practiceDoneToday,
  };
}

/** Whether the lesson's unit / level is now fully completed (call after the lesson was claimed). */
function completionOf(path: UserPath, lessonId: string) {
  const done = new Set(path.attempts.map((a) => a.lesson_id as string));
  for (const level of path.course) {
    for (const unit of level.units) {
      if (unit.lessons.some((l) => l.id === lessonId)) {
        return {
          unitCompleted: unit.lessons.every((l) => done.has(l.id)),
          levelCompleted: level.units.every((u) =>
            u.lessons.every((l) => done.has(l.id)),
          ),
        };
      }
    }
  }
  return { unitCompleted: false, levelCompleted: false };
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
    await db
      .from("questions")
      .select("id")
      .eq("lesson_id", attempt.lesson_id)
      .order("position"),
  );
  const total = questions.length;

  if (attempt.completed_at) return storedSummary(db, userId, attemptId, total);

  const answers = must(
    await db
      .from("attempt_answers")
      .select("question_id, is_correct")
      .eq("attempt_id", attemptId),
  );
  const byQuestion = new Map(
    answers.map((a) => [a.question_id as string, a.is_correct as boolean]),
  );
  if (questions.some((q) => !byQuestion.has(q.id as string)))
    throw new Error("lesson_incomplete");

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
    const { state, increased, freezeEarned, freezesUsed } = applyCompletion(
      before,
      today,
    );

    const { data: claimed, error } = await db.rpc("complete_lesson_attempt", {
      p_attempt_id: attemptId,
      p_user_id: userId,
      p_completed_at: now.toISOString(),
      p_local_date: today,
      p_xp: xp,
      p_expected_current: before.current,
      p_expected_longest: before.longest,
      p_expected_last_completed: before.lastCompletedDate,
      p_expected_freezes: before.freezes,
      p_current: state.current,
      p_longest: state.longest,
      p_last_completed: state.lastCompletedDate,
      p_freezes: state.freezes,
    });
    if (error) {
      if (error.message === "profile_changed" && tries < MAX_FINISH_RETRIES)
        continue;
      throw new Error(error.message);
    }
    if (!claimed) return storedSummary(db, userId, attemptId, total);

    // Course complete is stamped here, not in the RPC: a conditional update lets only one finish win.
    const path = await computeUserPath(db, userId);
    const courseStats = await claimCourseComplete(db, userId, path, now);
    const { unitCompleted, levelCompleted } = completionOf(
      path,
      attempt.lesson_id,
    );
    return {
      correctCount: results.filter(Boolean).length,
      total,
      xpEarned: xp,
      streak: {
        current: state.current,
        longest: state.longest,
        increased,
        freezesUsed,
      },
      celebrations: celebrationsFor({
        unitCompleted,
        levelCompleted,
        streakBefore: before.current,
        streakAfter: increased ? state.current : before.current,
        freezeEarned,
        courseCompleteFirstTime: courseStats !== null,
      }),
      courseStats,
    };
  }
}
