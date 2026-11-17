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
import { getLearningPath } from "../../src/server/lesson-service";
import type { Answer } from "../../src/rules/types";
import { admin, createTestUser, deleteTestUser } from "./helpers";

const NOW = new Date("2026-12-05T15:00:00Z");

describe("level tests", () => {
  const db = admin();
  const users: string[] = [];

  async function key(questionId: string): Promise<Answer> {
    const { data } = await db.from("question_keys").select("answer").eq("question_id", questionId).single();
    return data!.answer as Answer;
  }
  function wrong(x: Answer): Answer {
    if (x.kind === "choice") return { kind: "choice", choiceId: "__nope__" };
    if (x.kind === "line") return { kind: "line", line: x.line + 999 };
    return { kind: "review", verdict: x.verdict === "approve" ? "request_changes" : "approve", reasonId: "__nope__" };
  }
  /** Answers every question; the first `wrongCount` are answered wrongly. */
  async function answerAll(userId: string, s: SessionView, wrongCount = 0) {
    for (const [i, q] of s.questions.entries()) {
      const k = await key(q.id);
      await submitSessionAnswer(db, userId, s.sessionId, q.id, i < wrongCount ? wrong(k) : k);
    }
  }
  async function profile(userId: string) {
    const { data } = await db.from("profiles").select("*").eq("id", userId).single();
    return data!;
  }
  async function placedUser() {
    const id = (await createTestUser()).id;
    users.push(id);
    await skipPlacement(db, id, NOW);
    return id;
  }

  beforeAll(async () => {
    await syncCourse(db, await loadCourse());
  });

  afterAll(async () => {
    for (const id of users) await deleteTestUser(id);
  });

  it("offers only the level test the path points at; no keys before submit", async () => {
    const u = await placedUser();
    expect((await getLearningPath(db, u, NOW)).levelTestLevel).toBe(2);
    await expect(startSession(db, u, "level_test", { level: 3 }, NOW)).rejects.toThrow("not_available");
    await expect(startSession(db, u, "level_test", { level: 1 }, NOW)).rejects.toThrow("not_available");
    await expect(startSession(db, u, "level_test", {}, NOW)).rejects.toThrow("invalid_level");

    const s = await startSession(db, u, "level_test", { level: 2 }, NOW);
    expect(s.kind).toBe("level_test");
    expect(s.level).toBe(2);
    expect(s.questions).toHaveLength(8);
    const { data: pool } = await db
      .from("questions")
      .select("id")
      .eq("pool", "level_test")
      .eq("level_number", 2)
      .order("position");
    // A session samples 8 distinct questions from the pool.
    expect(pool!.length).toBeGreaterThanOrEqual(8);
    const ids = s.questions.map((q) => q.id);
    expect(new Set(ids).size).toBe(8);
    for (const id of ids) expect(pool!.map((q) => q.id)).toContain(id);
    const json = JSON.stringify(s);
    expect(json).not.toContain('"explanation"');
    expect(json).not.toContain('"answer"');
    const again = await startSession(db, u, "level_test", { level: 2 }, NOW);
    expect(again.sessionId).toBe(s.sessionId);
    // Resume shows the same questions with the same choice order.
    expect(again.questions).toEqual(s.questions);
  });

  it("samples the pool per session and shuffles choice order without changing choice ids", async () => {
    const u = await placedUser();
    const { data: pool } = await db
      .from("questions")
      .select("id, choices")
      .eq("pool", "level_test")
      .eq("level_number", 2);
    const s = await startSession(db, u, "level_test", { level: 2 }, NOW);
    expect(s.questions).toHaveLength(Math.min(8, pool!.length));
    const byId = new Map(pool!.map((q) => [q.id as string, q]));
    for (const q of s.questions) {
      const stored = byId.get(q.id)!.choices as { id: string }[] | null;
      if (!stored) continue;
      expect((q.choices ?? []).map((c) => c.id).sort()).toEqual(stored.map((c) => c.id).sort());
    }
    // Grading is by choice id, so a correct answer passes regardless of display order.
    await answerAll(u, s);
    expect(await finishSession(db, u, s.sessionId, NOW)).toMatchObject({ passed: true });
  }, 60000);

  it("requires a level for level tests and a placed learner", async () => {
    const id = (await createTestUser()).id;
    users.push(id);
    await expect(startSession(db, id, "level_test", { level: 2 }, NOW)).rejects.toThrow("not_placed");
    await expect(startSession(db, id, "practice", {}, NOW)).rejects.toThrow("not_placed");
    await expect(startSession(db, id, "mistakes", {}, NOW)).rejects.toThrow("not_placed");
  });

  it("a passed level test is today's streak credit: doneToday, level_unlocked, freeze shown", async () => {
    const u = await placedUser();
    // Missed 12-04, one freeze held: finishing today spends it.
    await db
      .from("profiles")
      .update({ current_streak: 3, longest_streak: 3, last_completed_date: "2026-12-03", streak_freezes: 1 })
      .eq("id", u);
    expect((await getLearningPath(db, u, NOW)).doneToday).toBe(false);
    const s = await startSession(db, u, "level_test", { level: 2 }, NOW);
    await answerAll(u, s);
    const sum = await finishSession(db, u, s.sessionId, NOW);
    expect(sum.celebrations).toContain("level_unlocked");
    expect(sum.streak).toMatchObject({ current: 4, increased: true, freezesUsed: 1 });
    expect((await getLearningPath(db, u, NOW)).doneToday).toBe(true);
  }, 60000);

  it("8/8 passes: unlocks the level, 80 XP, counts for the streak", async () => {
    const u = await placedUser();
    const s = await startSession(db, u, "level_test", { level: 2 }, NOW);
    await expect(finishSession(db, u, s.sessionId, NOW)).rejects.toThrow("session_incomplete");
    await answerAll(u, s);
    const sum = await finishSession(db, u, s.sessionId, NOW);
    expect(sum).toMatchObject({
      kind: "level_test",
      correctCount: 8,
      total: 8,
      xpEarned: 80,
      passed: true,
      streak: { current: 1, increased: true },
    });
    const p = await profile(u);
    expect(p.unlocked_level).toBe(2);
    expect(p.xp_total).toBe(80);
    expect(p.current_streak).toBe(1);
    const again = await finishSession(db, u, s.sessionId, NOW);
    expect(again).toMatchObject({ passed: true, xpEarned: 80 });
    expect((await profile(u)).xp_total).toBe(80);
    const path = await getLearningPath(db, u, NOW);
    const lvl2 = path.levels.find((l) => l.number === 2)!;
    expect(lvl2.units[0].lessons[0].status).toBe("available");
  }, 60000);

  it("a later pass of the same level's test awards no XP", async () => {
    const u = await placedUser();
    const { data: qs } = await db
      .from("questions")
      .select("id")
      .eq("pool", "level_test")
      .eq("level_number", 2);
    const ins = await db.from("review_sessions").insert({
      user_id: u,
      kind: "level_test",
      level_number: 2,
      question_ids: qs!.map((q) => q.id),
      completed_at: NOW.toISOString(),
      score: 8,
      passed: true,
      xp_earned: 80,
    });
    expect(ins.error).toBeNull();
    const s = await startSession(db, u, "level_test", { level: 2 }, NOW);
    await answerAll(u, s);
    const sum = await finishSession(db, u, s.sessionId, NOW);
    expect(sum).toMatchObject({ passed: true, xpEarned: 0 });
    const p = await profile(u);
    expect(p.xp_total).toBe(0);
    expect(p.unlocked_level).toBe(2);
  }, 60000);

  it("fail (0 XP), then first pass earns 80, then a second pass earns 0", async () => {
    const u = await placedUser();
    const f = await startSession(db, u, "level_test", { level: 2 }, NOW);
    await answerAll(u, f, 2);
    expect(await finishSession(db, u, f.sessionId, NOW)).toMatchObject({ passed: false, xpEarned: 0 });
    expect((await profile(u)).xp_total).toBe(0);

    const p1 = await startSession(db, u, "level_test", { level: 2 }, NOW);
    expect(p1.sessionId).not.toBe(f.sessionId);
    await answerAll(u, p1);
    expect(await finishSession(db, u, p1.sessionId, NOW)).toMatchObject({ passed: true, xpEarned: 80 });
    expect((await profile(u)).xp_total).toBe(80);

    // The path has moved on; force a retake by resetting the unlocked level.
    await db.from("profiles").update({ unlocked_level: 1 }).eq("id", u);
    const p2 = await startSession(db, u, "level_test", { level: 2 }, NOW);
    await answerAll(u, p2);
    expect(await finishSession(db, u, p2.sessionId, NOW)).toMatchObject({ passed: true, xpEarned: 0 });
    expect((await profile(u)).xp_total).toBe(80);
  }, 60000);

  it("7/8 passes", async () => {
    const seven = await placedUser();
    const s7 = await startSession(db, seven, "level_test", { level: 2 }, NOW);
    await answerAll(seven, s7, 1);
    expect(await finishSession(db, seven, s7.sessionId, NOW)).toMatchObject({
      correctCount: 7,
      passed: true,
      xpEarned: 70,
    });
  });

  it("6/8 fails, records mistakes, keeps the level, still counts for the day", async () => {
    const u = await placedUser();
    const s = await startSession(db, u, "level_test", { level: 2 }, NOW);
    await answerAll(u, s, 2);
    const sum = await finishSession(db, u, s.sessionId, NOW);
    expect(sum).toMatchObject({
      correctCount: 6,
      passed: false,
      xpEarned: 0,
      streak: { current: 1, increased: true },
    });
    const p = await profile(u);
    expect(p.unlocked_level).toBe(1);
    expect(p.xp_total).toBe(0);
    expect(p.current_streak).toBe(1);
    expect(p.last_completed_date).toBe("2026-12-05");
    const { data: ms } = await db
      .from("mistakes")
      .select("question_id")
      .eq("user_id", u)
      .is("cleared_at", null);
    expect(ms!.map((m) => m.question_id).sort()).toEqual(
      s.questions.slice(0, 2).map((q) => q.id).sort(),
    );
    // The test is still on offer for a retake.
    expect((await getLearningPath(db, u, NOW)).levelTestLevel).toBe(2);
  });
  it("from Level 4 the Level 5 test is offered; 12-question pool is sampled down to 8; passing unlocks Level 5", async () => {
    const u = await placedUser();
    await db.from("profiles").update({ unlocked_level: 4 }).eq("id", u);
    const path = await getLearningPath(db, u, NOW);
    expect(path.levelTestLevel).toBe(5);
    expect(path.levelTestQuestionCount).toBe(8);
    const s = await startSession(db, u, "level_test", { level: 5 }, NOW);
    expect(s.questions).toHaveLength(8);
    await answerAll(u, s);
    const sum = await finishSession(db, u, s.sessionId, NOW);
    expect(sum).toMatchObject({ kind: "level_test", correctCount: 8, total: 8, passed: true });
    expect((await profile(u)).unlocked_level).toBe(5);
    expect((await getLearningPath(db, u, NOW)).levelTestLevel).toBeNull();
  }, 60000);
});
