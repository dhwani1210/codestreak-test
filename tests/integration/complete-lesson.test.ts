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
      .select("xp_total, current_streak, longest_streak, last_completed_date")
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
      p_current: 1,
      p_longest: 1,
      p_last_completed: "2026-12-05",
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
