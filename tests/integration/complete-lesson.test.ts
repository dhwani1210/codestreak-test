import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadCourse } from "../../src/content/load";
import { syncCourse } from "../../src/content/sync";
import { finishLesson, startLesson, submitAnswer } from "../../src/server/lesson-service";
import type { Answer } from "../../src/rules/types";
import { admin, createTestUser, deleteTestUser } from "./helpers";

// complete_lesson_attempt claims the attempt and writes XP/streak in ONE transaction.
const L1 = "l1-u1-lesson1";
const INT_MAX = 2147483647;

describe("complete_lesson_attempt (atomic finish)", () => {
  const db = admin();
  let a: Awaited<ReturnType<typeof createTestUser>>;
  let b: Awaited<ReturnType<typeof createTestUser>>;
  let attemptId: string;

  async function attempt() {
    const { data } = await db
      .from("lesson_attempts")
      .select("completed_at, xp_earned")
      .eq("id", attemptId)
      .single();
    return data!;
  }

  async function profile(id: string) {
    const { data } = await db
      .from("profiles")
      .select("xp_total, current_streak, longest_streak, last_completed_date, streak_freezes")
      .eq("id", id)
      .single();
    return data!;
  }

  function args(overrides: Record<string, unknown> = {}) {
    return {
      p_attempt_id: attemptId,
      p_user_id: a.id,
      p_completed_at: "2026-12-05T15:00:00Z",
      p_local_date: "2026-12-05",
      p_xp: 45,
      p_expected_current: 0,
      p_expected_longest: 0,
      p_expected_last_completed: null,
      p_expected_freezes: 0,
      p_current: 1,
      p_longest: 1,
      p_last_completed: "2026-12-05",
      p_freezes: 0,
      ...overrides,
    };
  }

  beforeAll(async () => {
    await syncCourse(db, await loadCourse());
    a = await createTestUser();
    b = await createTestUser();
    const s = await startLesson(db, a.id, L1);
    attemptId = s.attemptId!;
    for (const q of s.questions) {
      const { data } = await db
        .from("question_keys")
        .select("answer")
        .eq("question_id", q.id)
        .single();
      await submitAnswer(db, a.id, attemptId, q.id, data!.answer as Answer);
    }
    // Non-zero XP so an INT_MAX award overflows the profile write.
    const upd = await db.from("profiles").update({ xp_total: 10 }).eq("id", a.id);
    if (upd.error) throw upd.error;
  });

  afterAll(async () => {
    if (a) await deleteTestUser(a.id);
    if (b) await deleteTestUser(b.id);
  });

  it("is not callable by signed-in clients", async () => {
    const { data, error } = await a.client.rpc("complete_lesson_attempt", args());
    expect(error?.code).toBe("42501");
    expect(data).toBeNull();
    expect((await attempt()).completed_at).toBeNull();
  });

  it("rolls back the claim when the profile write fails", async () => {
    const { error } = await db.rpc("complete_lesson_attempt", args({ p_xp: INT_MAX }));
    expect(error?.message).toMatch(/out of range/);

    // The attempt update ran before the failing profile update, and was rolled back.
    expect(await attempt()).toEqual({ completed_at: null, xp_earned: 0 });
    expect(await profile(a.id)).toEqual({
      xp_total: 10,
      current_streak: 0,
      longest_streak: 0,
      last_completed_date: null,
      streak_freezes: 0,
    });
  });

  it("writes nothing if the profile changed since it was read", async () => {
    const { error } = await db.rpc(
      "complete_lesson_attempt",
      args({ p_expected_current: 7 }),
    );
    expect(error?.message).toBe("profile_changed");
    expect((await attempt()).completed_at).toBeNull();
    expect((await profile(a.id)).xp_total).toBe(10);
  });

  it("does not claim another user's attempt", async () => {
    const { data, error } = await db.rpc("complete_lesson_attempt", args({ p_user_id: b.id }));
    expect(error).toBeNull();
    expect(data).toBe(false);
    expect((await attempt()).completed_at).toBeNull();
    expect((await profile(b.id)).xp_total).toBe(0);
  });

  it("a retry after the failures still awards XP and the streak exactly once", async () => {
    const now = new Date("2026-12-05T15:00:00Z");
    const s = await finishLesson(db, a.id, attemptId, now);
    expect(s).toMatchObject({ xpEarned: 45, streak: { current: 1, increased: true } });
    expect((await attempt()).xp_earned).toBe(45);
    expect(await profile(a.id)).toMatchObject({ xp_total: 55, current_streak: 1 });

    const again = await finishLesson(db, a.id, attemptId, now);
    expect(again.streak.increased).toBe(false);
    expect((await profile(a.id)).xp_total).toBe(55);
  });
});

describe("freezes through finishLesson", () => {
  const db = admin();
  let u: Awaited<ReturnType<typeof createTestUser>>;

  beforeAll(async () => {
    await syncCourse(db, await loadCourse());
    u = await createTestUser();
  });
  afterAll(async () => {
    if (u) await deleteTestUser(u.id);
  });

  it("spends a freeze on a missed day and continues the streak", async () => {
    const upd = await db
      .from("profiles")
      .update({ current_streak: 3, longest_streak: 3, last_completed_date: "2026-12-03", streak_freezes: 1 })
      .eq("id", u.id);
    if (upd.error) throw upd.error;
    const s = await startLesson(db, u.id, L1);
    for (const q of s.questions) {
      const { data } = await db.from("question_keys").select("answer").eq("question_id", q.id).single();
      await submitAnswer(db, u.id, s.attemptId!, q.id, data!.answer as Answer);
    }
    const summary = await finishLesson(db, u.id, s.attemptId!, new Date("2026-12-05T15:00:00Z"));
    expect(summary.streak).toMatchObject({ current: 4, increased: true });
    const { data } = await db
      .from("profiles")
      .select("current_streak, streak_freezes")
      .eq("id", u.id)
      .single();
    expect(data).toEqual({ current_streak: 4, streak_freezes: 0 });
  });
});

describe("complete_review_session", () => {
  const db = admin();
  let u: Awaited<ReturnType<typeof createTestUser>>;
  let sessionId: string;

  function args(overrides: Record<string, unknown> = {}) {
    return {
      p_session_id: sessionId,
      p_user_id: u.id,
      p_completed_at: "2026-12-05T15:00:00Z",
      p_local_date: "2026-12-05",
      p_xp: 40,
      p_score: 8,
      p_passed: true,
      p_counts_for_streak: true,
      p_expected_current: 0,
      p_expected_longest: 0,
      p_expected_last_completed: null,
      p_expected_freezes: 0,
      p_current: 1,
      p_longest: 1,
      p_last_completed: "2026-12-05",
      p_freezes: 0,
      p_unlock_level: 2,
      ...overrides,
    };
  }

  async function profile() {
    const { data } = await db
      .from("profiles")
      .select("xp_total, current_streak, longest_streak, last_completed_date, streak_freezes, unlocked_level")
      .eq("id", u.id)
      .single();
    return data!;
  }

  beforeAll(async () => {
    await syncCourse(db, await loadCourse());
    u = await createTestUser();
    const s = await db
      .from("review_sessions")
      .insert({ user_id: u.id, kind: "level_test", level_number: 2, question_ids: ["placement-q1"] })
      .select("id")
      .single();
    if (s.error) throw s.error;
    sessionId = s.data.id;
  });
  afterAll(async () => {
    if (u) await deleteTestUser(u.id);
  });

  it("raises profile_changed and writes nothing on a stale profile", async () => {
    const { error } = await db.rpc("complete_review_session", args({ p_expected_freezes: 1 }));
    expect(error?.message).toBe("profile_changed");
    const row = await db.from("review_sessions").select("completed_at").eq("id", sessionId).single();
    expect(row.data?.completed_at).toBeNull();
  });

  it("awards XP and streak once and unlocks the level", async () => {
    const first = await db.rpc("complete_review_session", args());
    expect(first.error).toBeNull();
    expect(first.data).toBe(true);
    expect(await profile()).toEqual({
      xp_total: 40,
      current_streak: 1,
      longest_streak: 1,
      last_completed_date: "2026-12-05",
      streak_freezes: 0,
      unlocked_level: 2,
    });
    const row = await db
      .from("review_sessions")
      .select("score, passed, xp_earned, completed_local_date")
      .eq("id", sessionId)
      .single();
    expect(row.data).toEqual({ score: 8, passed: true, xp_earned: 40, completed_local_date: "2026-12-05" });

    const second = await db.rpc(
      "complete_review_session",
      args({ p_expected_current: 1, p_expected_longest: 1, p_expected_last_completed: "2026-12-05", p_unlock_level: 3 }),
    );
    expect(second.error).toBeNull();
    expect(second.data).toBe(false);
    expect((await profile()).xp_total).toBe(40);
    expect((await profile()).unlocked_level).toBe(2);
  });

  it("when not counting for the streak only claims the session and unlocks", async () => {
    const s = await db
      .from("review_sessions")
      .insert({ user_id: u.id, kind: "placement", question_ids: ["placement-q1"] })
      .select("id")
      .single();
    if (s.error) throw s.error;
    const res = await db.rpc(
      "complete_review_session",
      args({
        p_session_id: s.data.id,
        p_xp: 25,
        p_counts_for_streak: false,
        p_expected_current: 1,
        p_expected_longest: 1,
        p_expected_last_completed: "2026-12-05",
        p_current: 9,
        p_longest: 9,
        p_unlock_level: 4,
      }),
    );
    expect(res.data).toBe(true);
    expect(await profile()).toMatchObject({
      xp_total: 40,
      current_streak: 1,
      last_completed_date: "2026-12-05",
      streak_freezes: 0,
      unlocked_level: 4,
    });
    const row = await db.from("review_sessions").select("xp_earned").eq("id", s.data.id).single();
    expect(row.data?.xp_earned).toBe(0);
  });
});
