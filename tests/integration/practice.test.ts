import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadCourse } from "../../src/content/load";
import { syncCourse } from "../../src/content/sync";
import {
  finishSession,
  skipPlacement,
  startSession,
  submitSessionAnswer,
  type SessionView,
} from "../../src/server/session-service";
import {
  finishLesson,
  getLearningPath,
  startLesson,
  submitAnswer,
} from "../../src/server/lesson-service";
import type { Answer } from "../../src/rules/types";
import { admin, createTestUser, deleteTestUser } from "./helpers";

const NOW = new Date("2026-12-05T15:00:00Z");
// Every lesson in course order: 5 levels x 3 units x 4 lessons.
const LESSONS = [1, 2, 3, 4, 5].flatMap((l) =>
  [1, 2, 3].flatMap((u) => [1, 2, 3, 4].map((n) => `l${l}-u${u}-lesson${n}`)),
);

describe("practice and mistakes review", () => {
  const db = admin();
  const users: string[] = [];

  async function key(questionId: string): Promise<Answer> {
    const { data } = await db
      .from("question_keys")
      .select("answer")
      .eq("question_id", questionId)
      .single();
    return data!.answer as Answer;
  }
  function wrong(x: Answer): Answer {
    if (x.kind === "choice") return { kind: "choice", choiceId: "__nope__" };
    if (x.kind === "line") return { kind: "line", line: x.line + 999 };
    return {
      kind: "review",
      verdict: x.verdict === "approve" ? "request_changes" : "approve",
      reasonId: "__nope__",
    };
  }
  async function answerAll(userId: string, s: SessionView, wrongCount = 0) {
    for (const [i, q] of s.questions.entries()) {
      const k = await key(q.id);
      await submitSessionAnswer(
        db,
        userId,
        s.sessionId,
        q.id,
        i < wrongCount ? wrong(k) : k,
      );
    }
  }
  async function profile(userId: string) {
    const { data } = await db
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .single();
    return data!;
  }
  async function placedUser() {
    const id = (await createTestUser()).id;
    users.push(id);
    await skipPlacement(db, id, NOW);
    return id;
  }
  /** A user who has completed every lesson but the last (those rows are inserted directly, no XP/streak). */
  async function nearlyDoneUser() {
    const u = await placedUser();
    const rows = LESSONS.slice(0, -1).map((lesson_id) => ({
      user_id: u,
      lesson_id,
      completed_at: "2026-12-01T10:00:00Z",
      completed_local_date: "2026-12-01",
    }));
    const ins = await db.from("lesson_attempts").insert(rows);
    expect(ins.error).toBeNull();
    return u;
  }
  async function finishLastLesson(u: string, wrongFirst = false) {
    const lesson = await startLesson(db, u, LESSONS[LESSONS.length - 1]);
    for (const [i, q] of lesson.questions.entries()) {
      const k = await key(q.id);
      await submitAnswer(
        db,
        u,
        lesson.attemptId!,
        q.id,
        wrongFirst && i === 0 ? wrong(k) : k,
      );
    }
    const summary = await finishLesson(db, u, lesson.attemptId!, NOW);
    return { lesson, summary };
  }
  async function doneUser() {
    const u = await nearlyDoneUser();
    await finishLastLesson(u);
    return u;
  }

  beforeAll(async () => {
    await syncCourse(db, await loadCourse());
  });

  afterAll(async () => {
    for (const id of users) await deleteTestUser(id);
  });

  it("wrong lesson answer -> mistake; mistakes session shows it; correct answer clears it", async () => {
    const u = await placedUser();
    const lesson = await startLesson(db, u, "l1-u1-lesson1");
    const first = lesson.questions[0];
    await submitAnswer(
      db,
      u,
      lesson.attemptId!,
      first.id,
      wrong(await key(first.id)),
    );
    expect((await getLearningPath(db, u, NOW)).mistakesCount).toBe(1);

    const s = await startSession(db, u, "mistakes", {}, NOW);
    expect(s.kind).toBe("mistakes");
    expect(s.questions.map((q) => q.id)).toEqual([first.id]);
    const json = JSON.stringify(s);
    expect(json).not.toContain('"explanation"');
    expect(json).not.toContain('"answer"');
    expect((await startSession(db, u, "mistakes", {}, NOW)).sessionId).toBe(
      s.sessionId,
    );
    // A level is only for level tests; passing one must not open a second session.
    await expect(
      startSession(db, u, "mistakes", { level: 3 }, NOW),
    ).rejects.toThrow("invalid_level");
    await expect(
      startSession(db, u, "practice", { level: 3 }, NOW),
    ).rejects.toThrow("invalid_level");
    expect((await startSession(db, u, "mistakes", {}, NOW)).sessionId).toBe(
      s.sessionId,
    );
    const { count } = await db
      .from("review_sessions")
      .select("*", { count: "exact", head: true })
      .eq("user_id", u)
      .eq("kind", "mistakes");
    expect(count).toBe(1);

    await answerAll(u, s);
    const sum = await finishSession(db, u, s.sessionId, NOW);
    expect(sum).toMatchObject({
      kind: "mistakes",
      correctCount: 1,
      total: 1,
      xpEarned: 5,
      passed: null,
      mistakes: { cleared: 1, remaining: 0 },
    });
    expect(sum.streak).toMatchObject({ current: 1, increased: true });
    expect((await getLearningPath(db, u, NOW)).mistakesCount).toBe(0);
    await expect(startSession(db, u, "mistakes", {}, NOW)).rejects.toThrow(
      "not_available",
    );
    expect((await profile(u)).xp_total).toBe(5);
  });

  it("a wrong answer in a mistakes session keeps the mistake outstanding", async () => {
    const u = await placedUser();
    const lesson = await startLesson(db, u, "l1-u1-lesson1");
    const q = lesson.questions[0];
    await submitAnswer(db, u, lesson.attemptId!, q.id, wrong(await key(q.id)));
    const s = await startSession(db, u, "mistakes", {}, NOW);
    await answerAll(u, s, 1);
    expect(await finishSession(db, u, s.sessionId, NOW)).toMatchObject({
      correctCount: 0,
      xpEarned: 0,
    });
    expect((await getLearningPath(db, u, NOW)).mistakesCount).toBe(1);
  });

  it("mistakes review takes the 3 oldest outstanding mistakes", async () => {
    const u = await placedUser();
    const { data: qs } = await db
      .from("questions")
      .select("id")
      .eq("lesson_id", "l1-u1-lesson1")
      .order("position");
    const { data: more } = await db
      .from("questions")
      .select("id")
      .eq("lesson_id", "l1-u1-lesson2")
      .order("position");
    const ids = [...qs!, ...more!].map((q) => q.id as string).slice(0, 4);
    expect(ids.length).toBe(4);
    for (const [i, id] of ids.entries()) {
      const ins = await db.from("mistakes").insert({
        user_id: u,
        question_id: id,
        created_at: new Date(NOW.getTime() - (10 - i) * 60000).toISOString(),
      });
      expect(ins.error).toBeNull();
    }
    const s = await startSession(db, u, "mistakes", {}, NOW);
    expect(s.questions.map((q) => q.id)).toEqual(ids.slice(0, 3));
  });

  it("practice is not offered while a new lesson is available", async () => {
    const u = await placedUser();
    expect((await getLearningPath(db, u, NOW)).practiceAvailable).toBe(false);
    await expect(startSession(db, u, "practice", {}, NOW)).rejects.toThrow(
      "not_available",
    );
  });

  it("practice after all lessons: 3 distinct questions, 5 XP per correct, counts for the streak", async () => {
    const u = await nearlyDoneUser();
    expect((await getLearningPath(db, u, NOW)).practiceAvailable).toBe(false);
    await finishLastLesson(u);
    expect((await getLearningPath(db, u, NOW)).practiceAvailable).toBe(true);
    const xpBefore = (await profile(u)).xp_total;

    const s = await startSession(db, u, "practice", {}, NOW);
    expect(s.questions).toHaveLength(3);
    expect(new Set(s.questions.map((q) => q.id)).size).toBe(3);
    const json = JSON.stringify(s);
    expect(json).not.toContain('"explanation"');
    expect(json).not.toContain('"answer"');
    expect(
      (await startSession(db, u, "practice", {}, NOW)).questions.map(
        (q) => q.id,
      ),
    ).toEqual(s.questions.map((q) => q.id));
    await answerAll(u, s, 1);
    const sum = await finishSession(db, u, s.sessionId, NOW);
    expect(sum).toMatchObject({
      kind: "practice",
      correctCount: 2,
      total: 3,
      xpEarned: 10,
    });
    expect((await profile(u)).xp_total).toBe(xpBefore + 10);
    expect((await getLearningPath(db, u, NOW)).mistakesCount).toBe(1);
  }, 60000);

  it("practice is offered once per local day", async () => {
    const u = await doneUser();
    const s = await startSession(db, u, "practice", {}, NOW);
    await answerAll(u, s);
    await finishSession(db, u, s.sessionId, NOW);
    const path = await getLearningPath(db, u, NOW);
    expect(path).toMatchObject({
      practiceAvailable: false,
      practiceDoneToday: true,
    });
    await expect(startSession(db, u, "practice", {}, NOW)).rejects.toThrow(
      "not_available",
    );

    const tomorrow = new Date(NOW.getTime() + 24 * 3600 * 1000);
    expect(await getLearningPath(db, u, tomorrow)).toMatchObject({
      practiceAvailable: true,
      practiceDoneToday: false,
    });
    const next = await startSession(db, u, "practice", {}, tomorrow);
    expect(next.sessionId).not.toBe(s.sessionId);
  }, 60000);

  it("an open session whose question was removed by a sync is replaced", async () => {
    const u = await placedUser();
    const lesson = await startLesson(db, u, "l1-u1-lesson1");
    const q = lesson.questions[0];
    await submitAnswer(db, u, lesson.attemptId!, q.id, wrong(await key(q.id)));
    // Simulate a sync that removed a question: an open session pointing at a missing id.
    const ins = await db
      .from("review_sessions")
      .insert({
        user_id: u,
        kind: "mistakes",
        question_ids: [q.id, "removed-question-id"],
      })
      .select("id")
      .single();
    expect(ins.error).toBeNull();
    const s = await startSession(db, u, "mistakes", {}, NOW);
    expect(s.sessionId).not.toBe(ins.data!.id);
    expect(s.questions.map((x) => x.id)).toEqual([q.id]);
    const { data: gone } = await db
      .from("review_sessions")
      .select("id")
      .eq("id", ins.data!.id);
    expect(gone).toHaveLength(0);
  });

  it("a stale open session that already has answers is closed with 0 XP and a fresh one starts", async () => {
    const u = await placedUser();
    const lesson = await startLesson(db, u, "l1-u1-lesson1");
    const [q1, q2] = lesson.questions;
    await submitAnswer(
      db,
      u,
      lesson.attemptId!,
      q1.id,
      wrong(await key(q1.id)),
    );
    await submitAnswer(
      db,
      u,
      lesson.attemptId!,
      q2.id,
      wrong(await key(q2.id)),
    );
    const ins = await db
      .from("review_sessions")
      .insert({
        user_id: u,
        kind: "mistakes",
        question_ids: [q1.id, "removed-question-id"],
      })
      .select("id")
      .single();
    expect(ins.error).toBeNull();
    const ans = await db
      .from("review_answers")
      .insert({
        session_id: ins.data!.id,
        question_id: q1.id,
        answer: await key(q1.id),
        is_correct: true,
      });
    expect(ans.error).toBeNull();
    const before = await profile(u);

    const s = await startSession(db, u, "mistakes", {}, NOW);
    expect(s.sessionId).not.toBe(ins.data!.id);
    expect(s.answered).toEqual({});
    const { data: old } = await db
      .from("review_sessions")
      .select("completed_at, xp_earned, completed_local_date")
      .eq("id", ins.data!.id)
      .single();
    expect(old!.completed_at).not.toBeNull();
    expect(old).toMatchObject({ xp_earned: 0, completed_local_date: null });
    const after = await profile(u);
    expect(after.xp_total).toBe(before.xp_total);
    expect(after.current_streak).toBe(before.current_streak);
    expect(after.last_completed_date).toBe(before.last_completed_date);
  });

  it("practice starts with outstanding mistakes the learner can see, never unseen ones", async () => {
    const u = await doneUser();
    const { data: seen } = await db
      .from("questions")
      .select("id")
      .eq("lesson_id", "l1-u1-lesson3")
      .order("position");
    const { data: unseen } = await db
      .from("questions")
      .select("id")
      .eq("pool", "level_test")
      .eq("level_number", 2)
      .limit(1);
    const t0 = NOW.getTime();
    await db.from("mistakes").insert([
      {
        user_id: u,
        question_id: unseen![0].id,
        created_at: new Date(t0 - 90000).toISOString(),
      },
      {
        user_id: u,
        question_id: seen![1].id,
        created_at: new Date(t0 - 60000).toISOString(),
      },
      {
        user_id: u,
        question_id: seen![0].id,
        created_at: new Date(t0 - 30000).toISOString(),
      },
    ]);
    const s = await startSession(db, u, "practice", {}, NOW);
    expect(s.questions).toHaveLength(3);
    expect(s.questions.slice(0, 2).map((q) => q.id)).toEqual([
      seen![1].id,
      seen![0].id,
    ]);
    expect(s.questions.map((q) => q.id)).not.toContain(unseen![0].id);
  });

  it("a lesson and a practice session on the same day extend the streak once", async () => {
    const u = await nearlyDoneUser();
    const { summary } = await finishLastLesson(u);
    expect(summary.streak).toMatchObject({ current: 1, increased: true });

    const s = await startSession(db, u, "practice", {}, NOW);
    await answerAll(u, s);
    const sum = await finishSession(db, u, s.sessionId, NOW);
    expect(sum.streak).toMatchObject({ current: 1, increased: false });
    const p = await profile(u);
    expect(p.current_streak).toBe(1);
    expect(p.last_completed_date).toBe("2026-12-05");

    // And a mistakes session after that (a wrong answer earlier is not needed: seed one).
    const { data: q } = await db
      .from("questions")
      .select("id")
      .eq("lesson_id", "l1-u1-lesson1")
      .limit(1);
    await db.from("mistakes").insert({ user_id: u, question_id: q![0].id });
    const m = await startSession(db, u, "mistakes", {}, NOW);
    await answerAll(u, m);
    expect((await finishSession(db, u, m.sessionId, NOW)).streak).toMatchObject(
      { current: 1, increased: false },
    );
    expect((await profile(u)).current_streak).toBe(1);
  }, 60000);
});
