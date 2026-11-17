import type { PublicQuestion } from "@/content/schema";
import { toLocalDate } from "@/rules/dates";
import { isCorrect } from "@/rules/check";
import { recommendLevel } from "@/rules/placement";
import { applyCompletion } from "@/rules/streak";
import { celebrationsFor, type Celebration } from "@/rules/celebrations";
import { passMark, scoreLevelTest, scorePractice } from "@/rules/xp";
import type { Answer, AnswerKey } from "@/rules/types";
import {
  getProfile,
  computeUserPath,
  loadCourseOrder,
  must,
  recordMistake,
  streakState,
  toPublicQuestion,
  withKeys,
  claimCourseComplete,
  type AnswerResult,
  type CourseStats,
  type Db,
  type QuestionRow,
} from "@/server/lesson-service";

export type SessionKind = "placement" | "level_test" | "practice" | "mistakes";

export type SessionView = {
  sessionId: string;
  kind: SessionKind;
  level: number | null;
  questions: PublicQuestion[];
  answered: Record<string, { answer: Answer } & AnswerResult>;
};

export type SessionSummary = {
  kind: SessionKind;
  correctCount: number;
  total: number;
  xpEarned: number;
  passed: boolean | null;
  recommendedLevel: number | null;
  streak: {
    current: number;
    longest: number;
    increased: boolean;
    freezesUsed: number;
    freezeEarned: boolean;
  } | null;
  celebrations: Celebration[];
  /** Present only on the one finish that completed the course. */
  courseStats: CourseStats | null;
};

export type { Celebration };

type SessionRow = {
  id: string;
  user_id: string;
  kind: SessionKind;
  level_number: number | null;
  question_ids: string[];
  completed_at: string | null;
  xp_earned: number;
  score: number | null;
  passed: boolean | null;
};

type Outcome = {
  xp: number;
  passed: boolean | null;
  /** Level to unlock on completion (a level test pass); null leaves the profile's level alone. */
  unlockLevel: number | null;
  recommendedLevel: number | null;
};

type EvalInput = { session: SessionRow; correct: Map<string, boolean> };

/**
 * What differs between session kinds. Adding a kind means adding one entry to STRATEGIES.
 * - `assertOffered` throws `not_available` when the learner may not start this session now.
 * - `pickQuestions` chooses the question ids (in order) for a new session.
 * - `evaluate` turns the answers into XP / pass / unlock / recommendation (pure of side effects).
 */
type Strategy = {
  countsForStreak: boolean;
  recordsMistakes: boolean;
  clearsMistakes: boolean;
  assertOffered(db: Db, userId: string, opts: { level?: number }): Promise<void>;
  pickQuestions(db: Db, userId: string, opts: { level?: number }): Promise<string[]>;
  evaluate(db: Db, userId: string, input: EvalInput): Promise<Outcome>;
};

const PLACEMENT_PER_LEVEL = 2;

async function highestPublishedLevel(db: Db): Promise<number> {
  const course = await loadCourseOrder(db);
  return course.reduce((max, l) => Math.max(max, l.number), 0);
}

async function finishedSession(db: Db, userId: string, kind: SessionKind): Promise<SessionRow | null> {
  const rows = must(
    await db
      .from("review_sessions")
      .select("*")
      .eq("user_id", userId)
      .eq("kind", kind)
      .not("completed_at", "is", null)
      .order("completed_at", { ascending: false })
      .limit(1)
      .returns<SessionRow[]>(),
  );
  return rows[0] ?? null;
}

const placement: Strategy = {
  countsForStreak: false,
  recordsMistakes: false,
  clearsMistakes: false,
  async assertOffered(db, userId) {
    const profile = await getProfile(db, userId);
    if (profile.placed_at) throw new Error("not_available");
    if (await finishedSession(db, userId, "placement")) throw new Error("not_available");
  },
  async pickQuestions(db) {
    const rows = must(
      await db
        .from("questions")
        .select("id")
        .eq("pool", "placement")
        .order("position")
        .returns<{ id: string }[]>(),
    );
    if (rows.length === 0) throw new Error("not_available");
    return rows.map((r) => r.id);
  },
  async evaluate(db, _userId, { session, correct }) {
    const levels = must(
      await db
        .from("questions")
        .select("id, level_number")
        .in("id", session.question_ids)
        .returns<{ id: string; level_number: number }[]>(),
    );
    const correctByLevel = new Map<number, number>();
    for (const q of levels) {
      if (correct.get(q.id)) {
        correctByLevel.set(q.level_number, (correctByLevel.get(q.level_number) ?? 0) + 1);
      }
    }
    const recommendedLevel = recommendLevel(
      correctByLevel,
      PLACEMENT_PER_LEVEL,
      await highestPublishedLevel(db),
    );
    return { xp: 0, passed: null, unlockLevel: null, recommendedLevel };
  },
};

const levelTest: Strategy = {
  countsForStreak: true,
  recordsMistakes: true,
  clearsMistakes: false,
  async assertOffered(db, userId, { level }) {
    const { computed } = await computeUserPath(db, userId);
    if (level === undefined || computed.levelTestLevel !== level) throw new Error("not_available");
  },
  async pickQuestions(db, _userId, { level }) {
    const rows = must(
      await db
        .from("questions")
        .select("id")
        .eq("pool", "level_test")
        .eq("level_number", level)
        .order("position")
        .returns<{ id: string }[]>(),
    );
    if (rows.length === 0) throw new Error("not_available");
    return rows.map((r) => r.id);
  },
  async evaluate(db, userId, { session, correct }) {
    const results = session.question_ids.map((id) => correct.get(id) === true);
    const passed =
      results.length > 0 && results.filter(Boolean).length >= passMark(results.length);
    const earlier = must(
      await db
        .from("review_sessions")
        .select("id")
        .eq("user_id", userId)
        .eq("kind", "level_test")
        .eq("level_number", session.level_number)
        .eq("passed", true)
        .neq("id", session.id)
        .limit(1),
    );
    return {
      xp: scoreLevelTest(results, { passed, firstPass: earlier.length === 0 }),
      passed,
      unlockLevel: passed ? session.level_number : null,
      recommendedLevel: null,
    };
  },
};

const PRACTICE_SIZE = 3;

async function completedLessonIds(db: Db, userId: string): Promise<string[]> {
  const attempts = must(
    await db
      .from("lesson_attempts")
      .select("lesson_id")
      .eq("user_id", userId)
      .not("completed_at", "is", null),
  );
  return attempts.map((a) => a.lesson_id as string);
}

/** Question ids the learner has legitimately seen: completed lessons' questions and level-test questions they answered. */
async function visibleQuestionIds(db: Db, userId: string): Promise<Set<string>> {
  const lessonIds = await completedLessonIds(db, userId);
  const ids = new Set<string>();
  if (lessonIds.length > 0) {
    const qs = must(await db.from("questions").select("id").in("lesson_id", lessonIds));
    for (const q of qs) ids.add(q.id as string);
  }
  const answered = must(
    await db
      .from("review_answers")
      .select("question_id, review_sessions!inner(user_id, kind)")
      .eq("review_sessions.user_id", userId)
      .eq("review_sessions.kind", "level_test"),
  );
  for (const a of answered) ids.add(a.question_id as string);
  return ids;
}

async function outstandingMistakeIds(db: Db, userId: string): Promise<string[]> {
  const rows = must(
    await db
      .from("mistakes")
      .select("question_id")
      .eq("user_id", userId)
      .is("cleared_at", null)
      .order("created_at", { ascending: true })
      .returns<{ question_id: string }[]>(),
  );
  return rows.map((r) => r.question_id);
}

function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

async function evaluatePractice({ session, correct }: EvalInput): Promise<Outcome> {
  return {
    xp: scorePractice(session.question_ids.map((id) => correct.get(id) === true)),
    passed: null,
    unlockLevel: null,
    recommendedLevel: null,
  };
}

const practice: Strategy = {
  countsForStreak: true,
  recordsMistakes: true,
  clearsMistakes: true,
  async assertOffered(db, userId) {
    const { computed } = await computeUserPath(db, userId);
    if (!computed.practiceAvailable) throw new Error("not_available");
  },
  async pickQuestions(db, userId) {
    const visible = await visibleQuestionIds(db, userId);
    const picked = (await outstandingMistakeIds(db, userId))
      .filter((id) => visible.has(id))
      .slice(0, PRACTICE_SIZE);
    if (picked.length < PRACTICE_SIZE) {
      const lessonIds = await completedLessonIds(db, userId);
      if (lessonIds.length > 0) {
        const pool = must(await db.from("questions").select("id").in("lesson_id", lessonIds));
        const taken = new Set(picked);
        const rest = shuffle(pool.map((q) => q.id as string).filter((id) => !taken.has(id)));
        picked.push(...rest.slice(0, PRACTICE_SIZE - picked.length));
      }
    }
    if (picked.length === 0) throw new Error("not_available");
    return picked;
  },
  async evaluate(_db, _userId, input) {
    return evaluatePractice(input);
  },
};

const mistakes: Strategy = {
  countsForStreak: true,
  recordsMistakes: true,
  clearsMistakes: true,
  async assertOffered() {
    // Availability is decided by pickQuestions (none outstanding -> not_available); an open session resumes.
  },
  async pickQuestions(db, userId) {
    const ids = (await outstandingMistakeIds(db, userId)).slice(0, PRACTICE_SIZE);
    if (ids.length === 0) throw new Error("not_available");
    return ids;
  },
  async evaluate(_db, _userId, input) {
    return evaluatePractice(input);
  },
};

const STRATEGIES: Record<SessionKind, Strategy> = {
  placement,
  level_test: levelTest,
  practice,
  mistakes,
};

function strategyFor(kind: SessionKind): Strategy {
  return STRATEGIES[kind];
}

const SESSION_COLUMNS = "id, user_id, kind, level_number, question_ids, completed_at, xp_earned, score, passed";

async function findOpen(db: Db, userId: string, kind: SessionKind, level: number | null) {
  let q = db
    .from("review_sessions")
    .select(SESSION_COLUMNS)
    .eq("user_id", userId)
    .eq("kind", kind)
    .is("completed_at", null);
  q = level === null ? q.is("level_number", null) : q.eq("level_number", level);
  return must(await q.maybeSingle<SessionRow>());
}

async function loadSessionQuestions(db: Db, ids: string[]): Promise<PublicQuestion[]> {
  const rows = must(
    await db
      .from("questions")
      .select("id, type, prompt, code, choices")
      .in("id", ids)
      .returns<QuestionRow[]>(),
  );
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.map((id) => toPublicQuestion(byId.get(id)!));
}

async function loadAnswered(db: Db, sessionId: string) {
  const stored = must(
    await db
      .from("review_answers")
      .select("question_id, answer, is_correct")
      .eq("session_id", sessionId),
  );
  return withKeys(db, stored);
}

async function ownedSession(db: Db, userId: string, sessionId: string): Promise<SessionRow> {
  const row = must(
    await db
      .from("review_sessions")
      .select(SESSION_COLUMNS)
      .eq("id", sessionId)
      .eq("user_id", userId)
      .maybeSingle<SessionRow>(),
  );
  if (!row) throw new Error("session_not_found");
  return row;
}

export async function startSession(
  db: Db,
  userId: string,
  kind: SessionKind,
  opts: { level?: number },
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- kept for the kinds added later
  _now: Date,
): Promise<SessionView> {
  const strategy = strategyFor(kind);
  await strategy.assertOffered(db, userId, opts);
  const level = opts.level ?? null;

  let session = await findOpen(db, userId, kind, level);
  if (!session) {
    const questionIds = await strategy.pickQuestions(db, userId, opts);
    const ins = await db
      .from("review_sessions")
      .insert({ user_id: userId, kind, level_number: level, question_ids: questionIds })
      .select(SESSION_COLUMNS)
      .single<SessionRow>();
    if (ins.error) {
      // 23505: a concurrent start won the one-open-session index; use theirs.
      if (ins.error.code !== "23505") throw new Error(ins.error.message);
      session = await findOpen(db, userId, kind, level);
      if (!session) throw new Error("session_not_found");
    } else {
      session = ins.data;
    }
  }

  return {
    sessionId: session.id,
    kind,
    level,
    questions: await loadSessionQuestions(db, session.question_ids),
    answered: await loadAnswered(db, session.id),
  };
}

export async function submitSessionAnswer(
  db: Db,
  userId: string,
  sessionId: string,
  questionId: string,
  answer: Answer,
): Promise<AnswerResult> {
  const session = await ownedSession(db, userId, sessionId);
  if (session.completed_at) throw new Error("session_completed");
  if (!session.question_ids.includes(questionId)) throw new Error("question_not_in_session");
  const strategy = strategyFor(session.kind);

  const key = must(
    await db
      .from("question_keys")
      .select("answer, explanation")
      .eq("question_id", questionId)
      .single<{ answer: AnswerKey; explanation: string }>(),
  );

  // First write wins; a repeat leaves the stored row untouched.
  const up = await db.from("review_answers").upsert(
    {
      session_id: sessionId,
      question_id: questionId,
      answer,
      is_correct: isCorrect(key.answer, answer),
    },
    { onConflict: "session_id,question_id", ignoreDuplicates: true },
  );
  if (up.error) throw new Error(up.error.message);

  const stored = must(
    await db
      .from("review_answers")
      .select("is_correct")
      .eq("session_id", sessionId)
      .eq("question_id", questionId)
      .single<{ is_correct: boolean }>(),
  );

  if (!stored.is_correct && strategy.recordsMistakes) {
    await recordMistake(db, userId, questionId);
  } else if (stored.is_correct && strategy.clearsMistakes) {
    const res = await db
      .from("mistakes")
      .update({ cleared_at: new Date().toISOString() })
      .eq("user_id", userId)
      .eq("question_id", questionId)
      .is("cleared_at", null);
    if (res.error) throw new Error(res.error.message);
  }

  return { correct: stored.is_correct, correctAnswer: key.answer, explanation: key.explanation };
}

async function sessionCorrectness(db: Db, sessionId: string): Promise<Map<string, boolean>> {
  const answers = must(
    await db.from("review_answers").select("question_id, is_correct").eq("session_id", sessionId),
  );
  return new Map(answers.map((a) => [a.question_id as string, a.is_correct as boolean]));
}

async function storedSummary(db: Db, userId: string, session: SessionRow): Promise<SessionSummary> {
  const strategy = strategyFor(session.kind);
  const correct = await sessionCorrectness(db, session.id);
  const outcome = await strategy.evaluate(db, userId, { session, correct });
  let streak: SessionSummary["streak"] = null;
  if (strategy.countsForStreak) {
    const profile = await getProfile(db, userId);
    streak = {
      current: profile.current_streak,
      longest: profile.longest_streak,
      increased: false,
      freezesUsed: 0,
      freezeEarned: false,
    };
  }
  return {
    kind: session.kind,
    correctCount: [...correct.values()].filter(Boolean).length,
    total: session.question_ids.length,
    xpEarned: session.xp_earned,
    passed: session.passed,
    recommendedLevel: outcome.recommendedLevel,
    streak,
    celebrations: [],
    courseStats: null,
  };
}

/** The finished placement's summary, or null when the learner has not finished one. */
export async function getPlacementResult(db: Db, userId: string): Promise<SessionSummary | null> {
  const done = await finishedSession(db, userId, "placement");
  return done ? storedSummary(db, userId, done) : null;
}

const MAX_FINISH_RETRIES = 5;

export async function finishSession(
  db: Db,
  userId: string,
  sessionId: string,
  now: Date,
): Promise<SessionSummary> {
  const session = await ownedSession(db, userId, sessionId);
  if (session.completed_at) return storedSummary(db, userId, session);

  const strategy = strategyFor(session.kind);
  const correct = await sessionCorrectness(db, sessionId);
  if (session.question_ids.some((id) => !correct.has(id))) throw new Error("session_incomplete");

  const correctCount = session.question_ids.filter((id) => correct.get(id)).length;
  const outcome = await strategy.evaluate(db, userId, { session, correct });

  for (let tries = 0; ; tries++) {
    const profile = await getProfile(db, userId);
    const today = toLocalDate(now, profile.time_zone);
    const before = streakState(profile);
    const result = strategy.countsForStreak
      ? applyCompletion(before, today)
      : { state: before, increased: false, freezesUsed: 0, freezeEarned: false };
    const { state } = result;

    const { data: claimed, error } = await db.rpc("complete_review_session", {
      p_session_id: sessionId,
      p_user_id: userId,
      p_completed_at: now.toISOString(),
      p_local_date: today,
      p_xp: outcome.xp,
      p_score: correctCount,
      p_passed: outcome.passed,
      p_counts_for_streak: strategy.countsForStreak,
      p_expected_current: before.current,
      p_expected_longest: before.longest,
      p_expected_last_completed: before.lastCompletedDate,
      p_expected_freezes: before.freezes,
      p_current: state.current,
      p_longest: state.longest,
      p_last_completed: state.lastCompletedDate,
      p_freezes: state.freezes,
      p_unlock_level: outcome.unlockLevel,
    });
    if (error) {
      if (error.message === "profile_changed" && tries < MAX_FINISH_RETRIES) continue;
      throw new Error(error.message);
    }
    if (!claimed) return storedSummary(db, userId, await ownedSession(db, userId, sessionId));

    let courseStats: CourseStats | null = null;
    if (session.kind !== "placement") {
      courseStats = await claimCourseComplete(db, userId, await computeUserPath(db, userId), now);
    }
    return {
      kind: session.kind,
      correctCount,
      total: session.question_ids.length,
      xpEarned: outcome.xp,
      passed: outcome.passed,
      recommendedLevel: outcome.recommendedLevel,
      streak: strategy.countsForStreak
        ? {
            current: state.current,
            longest: state.longest,
            increased: result.increased,
            freezesUsed: result.freezesUsed,
            freezeEarned: result.freezeEarned,
          }
        : null,
      celebrations: celebrationsFor({
        unitCompleted: false,
        levelCompleted: false,
        streakBefore: before.current,
        streakAfter: result.increased ? state.current : before.current,
        freezeEarned: result.freezeEarned,
        courseCompleteFirstTime: courseStats !== null,
      }),
      courseStats,
    };
  }
}

async function setPlaced(db: Db, userId: string, level: number, now: Date): Promise<void> {
  // The `placed_at is null` guard makes concurrent calls safe: only one wins.
  const rows = must(
    await db
      .from("profiles")
      .update({ unlocked_level: level, placed_at: now.toISOString() })
      .eq("id", userId)
      .is("placed_at", null)
      .select("id"),
  );
  if (rows.length === 0) throw new Error("already_placed");
}

export async function choosePlacementLevel(
  db: Db,
  userId: string,
  level: number,
  now: Date = new Date(),
): Promise<void> {
  const profile = await getProfile(db, userId);
  if (profile.placed_at) throw new Error("already_placed");
  const done = await finishedSession(db, userId, "placement");
  const recommended = done ? ((await storedSummary(db, userId, done)).recommendedLevel ?? 1) : 1;
  if (!Number.isInteger(level) || level < 1 || level > recommended) {
    throw new Error("level_not_allowed");
  }
  await setPlaced(db, userId, level, now);
}

export async function skipPlacement(db: Db, userId: string, now: Date = new Date()): Promise<void> {
  const profile = await getProfile(db, userId);
  if (profile.placed_at) throw new Error("already_placed");
  await setPlaced(db, userId, 1, now);
}
