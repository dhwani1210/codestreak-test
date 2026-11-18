import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadCourse } from "../../src/content/load";
import { syncCourse } from "../../src/content/sync";
import {
  choosePlacementLevel,
  finishSession,
  skipPlacement,
  startSession,
  submitSessionAnswer,
  type SessionView,
} from "../../src/server/session-service";
import type { Answer } from "../../src/rules/types";
import { admin, createTestUser, deleteTestUser } from "./helpers";

const NOW = new Date("2026-12-05T15:00:00Z");

describe("placement sessions", () => {
  const db = admin();
  let a: string;
  let b: string;

  async function key(questionId: string): Promise<Answer> {
    const { data } = await db.from("question_keys").select("answer").eq("question_id", questionId).single();
    return data!.answer as Answer;
  }
  function wrong(x: Answer): Answer {
    if (x.kind === "choice") return { kind: "choice", choiceId: "__nope__" };
    if (x.kind === "line") return { kind: "line", line: x.line + 999 };
    return { kind: "review", verdict: x.verdict === "approve" ? "request_changes" : "approve", reasonId: "__nope__" };
  }
  async function answerAll(userId: string, s: SessionView, right: boolean) {
    for (const q of s.questions) {
      const k = await key(q.id);
      await submitSessionAnswer(db, userId, s.sessionId, q.id, right ? k : wrong(k));
    }
  }
  async function profile(userId: string) {
    const { data } = await db.from("profiles").select("*").eq("id", userId).single();
    return data!;
  }

  beforeAll(async () => {
    await syncCourse(db, await loadCourse());
    a = (await createTestUser()).id;
    b = (await createTestUser()).id;
  });

  afterAll(async () => {
    await deleteTestUser(a);
    await deleteTestUser(b);
  });

  it("practice and mistakes need a placed learner", async () => {
    await expect(startSession(db, a, "practice", {}, NOW)).rejects.toThrow("not_placed");
    await expect(startSession(db, a, "mistakes", {}, NOW)).rejects.toThrow("not_placed");
  });

  it("placement: 8 public questions, resumes, no keys leak", async () => {
    const s = await startSession(db, a, "placement", {}, NOW);
    expect(s.kind).toBe("placement");
    expect(s.questions).toHaveLength(8);
    expect(s.questions.map((q) => q.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map((n) => `placement-q${n}`));
    const json = JSON.stringify(s);
    expect(json).not.toContain('"explanation"');
    expect(json).not.toContain('"answer"');
    const again = await startSession(db, a, "placement", {}, NOW);
    expect(again.sessionId).toBe(s.sessionId);
  });

  it("perfect placement recommends the highest published level; no XP, streak or mistakes", async () => {
    const s = await startSession(db, a, "placement", {}, NOW);
    await expect(finishSession(db, a, s.sessionId, NOW)).rejects.toThrow("session_incomplete");
    await answerAll(a, s, true);
    // Idempotent resubmit keeps the first result.
    const first = s.questions[0];
    const res = await submitSessionAnswer(db, a, s.sessionId, first.id, wrong(await key(first.id)));
    expect(res.correct).toBe(true);

    const sum = await finishSession(db, a, s.sessionId, NOW);
    expect(sum).toMatchObject({
      kind: "placement",
      correctCount: 8,
      total: 8,
      xpEarned: 0,
      passed: null,
      recommendedLevel: 5,
      streak: null,
      mistakes: null,
      celebrations: [],
    });
    const p = await profile(a);
    expect(p.xp_total).toBe(0);
    expect(p.last_completed_date).toBeNull();
    expect(p.current_streak).toBe(0);
    const { data: sess } = await db.from("review_sessions").select("score, passed").eq("id", s.sessionId).single();
    expect(sess).toEqual({ score: 8, passed: null });

    // A repeated finish returns the same summary.
    expect(await finishSession(db, a, s.sessionId, NOW)).toMatchObject({ correctCount: 8, recommendedLevel: 5 });
    // A second placement is not offered.
    await expect(startSession(db, a, "placement", {}, NOW)).rejects.toThrow("not_available");
  });

  it("Levels 1-3 right and Level 4 wrong recommends Level 4; above that is rejected", async () => {
    const c = await createTestUser();
    try {
      const s = await startSession(db, c.id, "placement", {}, NOW);
      const { data: lv } = await db.from("questions").select("id, level_number").in("id", s.questions.map((q) => q.id));
      const level = new Map(lv!.map((r) => [r.id as string, r.level_number as number]));
      for (const q of s.questions) {
        const k = await key(q.id);
        await submitSessionAnswer(db, c.id, s.sessionId, q.id, level.get(q.id)! <= 3 ? k : wrong(k));
      }
      expect(await finishSession(db, c.id, s.sessionId, NOW)).toMatchObject({ correctCount: 6, recommendedLevel: 4 });
      await expect(choosePlacementLevel(db, c.id, 5)).rejects.toThrow("level_not_allowed");
      await choosePlacementLevel(db, c.id, 4, NOW);
    } finally {
      await deleteTestUser(c.id);
    }
  }, 60000);

  it("choosePlacementLevel: above recommended is rejected; a valid level places once", async () => {
    // The perfect placement above recommended Level 5; a learner who scored lower cannot pick above it.
    const d = await createTestUser();
    try {
      const s = await startSession(db, d.id, "placement", {}, NOW);
      await answerAll(d.id, s, false);
      await finishSession(db, d.id, s.sessionId, NOW);
      await expect(choosePlacementLevel(db, d.id, 3)).rejects.toThrow("level_not_allowed");
    } finally {
      await deleteTestUser(d.id);
    }
    await expect(choosePlacementLevel(db, a, 6)).rejects.toThrow("level_not_allowed");
    await expect(choosePlacementLevel(db, a, 0)).rejects.toThrow("level_not_allowed");
    await choosePlacementLevel(db, a, 2, NOW);
    const p = await profile(a);
    expect(p.unlocked_level).toBe(2);
    expect(p.placed_at).not.toBeNull();
    await expect(choosePlacementLevel(db, a, 1)).rejects.toThrow("already_placed");
    await expect(skipPlacement(db, a)).rejects.toThrow("already_placed");
  });

  it("all wrong recommends Level 1, records no mistakes; skip places at 1", async () => {
    const s = await startSession(db, b, "placement", {}, NOW);
    await answerAll(b, s, false);
    const sum = await finishSession(db, b, s.sessionId, NOW);
    expect(sum).toMatchObject({ correctCount: 0, recommendedLevel: 1, xpEarned: 0 });
    const { count } = await db.from("mistakes").select("*", { count: "exact", head: true }).eq("user_id", b);
    expect(count).toBe(0);
    await expect(choosePlacementLevel(db, b, 2)).rejects.toThrow("level_not_allowed");
    await skipPlacement(db, b, NOW);
    const p = await profile(b);
    expect(p.unlocked_level).toBe(1);
    expect(p.placed_at).not.toBeNull();
    await expect(startSession(db, b, "placement", {}, NOW)).rejects.toThrow("not_available");
  });

  it("placing never lowers an already higher unlocked level", async () => {
    const c = await createTestUser();
    try {
      await db.from("profiles").update({ unlocked_level: 3 }).eq("id", c.id);
      await skipPlacement(db, c.id, NOW);
      expect((await profile(c.id)).unlocked_level).toBe(3);
    } finally {
      await deleteTestUser(c.id);
    }
  });

  it("a stale placement session is deleted, not closed: a fresh one is offered and the result uses only it", async () => {
    const c = await createTestUser();
    try {
      const stale = await startSession(db, c.id, "placement", {}, NOW);
      const first = stale.questions[0];
      await submitSessionAnswer(db, c.id, stale.sessionId, first.id, await key(first.id));
      // Simulate a content sync that removed one of its questions.
      const ids = [...stale.questions.map((q) => q.id), "removed-question-id"];
      await db.from("review_sessions").update({ question_ids: ids }).eq("id", stale.sessionId);

      const fresh = await startSession(db, c.id, "placement", {}, NOW);
      expect(fresh.sessionId).not.toBe(stale.sessionId);
      expect(fresh.answered).toEqual({});
      const { data: gone } = await db.from("review_sessions").select("id").eq("id", stale.sessionId);
      expect(gone).toHaveLength(0);
      const { count } = await db
        .from("review_answers")
        .select("*", { count: "exact", head: true })
        .eq("session_id", stale.sessionId);
      expect(count).toBe(0);
      // Resumable.
      expect((await startSession(db, c.id, "placement", {}, NOW)).sessionId).toBe(fresh.sessionId);

      await answerAll(c.id, fresh, false);
      expect(await finishSession(db, c.id, fresh.sessionId, NOW)).toMatchObject({
        correctCount: 0,
        total: 8,
        recommendedLevel: 1,
      });
      await expect(choosePlacementLevel(db, c.id, 2)).rejects.toThrow("level_not_allowed");
    } finally {
      await deleteTestUser(c.id);
    }
  }, 60000);

  it("rejects answers for foreign sessions", async () => {
    const c = await createTestUser();
    try {
      const s = await startSession(db, c.id, "placement", {}, NOW);
      await expect(
        submitSessionAnswer(db, a, s.sessionId, s.questions[0].id, { kind: "choice", choiceId: "a" }),
      ).rejects.toThrow("session_not_found");
    } finally {
      await deleteTestUser(c.id);
    }
  });
});
