import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadCourse } from "../../src/content/load";
import { syncCourse } from "../../src/content/sync";
import { admin, createTestUser, deleteTestUser } from "./helpers";

const LESSON = "l1-u1-lesson1";

async function count(table: string, col: string, like: string): Promise<number> {
  const { count, error } = await admin()
    .from(table)
    .select("*", { count: "exact", head: true })
    .like(col, like);
  if (error) throw error;
  return count ?? 0;
}

describe("content sync", () => {
  const db = admin();
  let tmp: string;
  let userId: string | undefined;
  let attemptId: string | undefined;

  async function realSync() {
    await syncCourse(db, await loadCourse());
  }

  beforeAll(async () => {
    tmp = await mkdtemp(path.join(tmpdir(), "content-sync-"));
    await cp("content/python", tmp, { recursive: true });
  });

  afterAll(async () => {
    if (attemptId) await db.from("lesson_attempts").delete().eq("id", attemptId);
    if (userId) await deleteTestUser(userId);
    await realSync();
    await rm(tmp, { recursive: true, force: true });
  });

  it("syncs real content and is idempotent", async () => {
    await realSync();
    expect(await count("questions", "lesson_id", "l1-u1-%")).toBe(12);
    const keys = await db
      .from("question_keys")
      .select("question_id, questions!inner(lesson_id)", { count: "exact", head: true })
      .like("questions.lesson_id", "l1-u1-%");
    expect(keys.count).toBe(12);

    await realSync();
    expect(await count("questions", "lesson_id", "l1-u1-%")).toBe(12);
    expect(await count("lessons", "id", "l1-u1-%")).toBe(4);
  });

  it("syncs placement and level-test pools", async () => {
    await realSync();
    const n = async (pool: string, level?: number) => {
      let q = db.from("questions").select("*", { count: "exact", head: true }).eq("pool", pool);
      if (level) q = q.eq("level_number", level);
      const { count, error } = await q;
      if (error) throw error;
      return count;
    };
    expect(await n("placement")).toBe(8);
    expect(await n("level_test", 2)).toBe(12);
    const row = await db
      .from("questions")
      .select("lesson_id, pool, level_number")
      .eq("id", "placement-q3")
      .single();
    expect(row.data).toEqual({ lesson_id: null, pool: "placement", level_number: 2 });
    const key = await db.from("question_keys").select("question_id").eq("question_id", "placement-q3");
    expect(key.data).toHaveLength(1);
  });

  it("refuses to remove a pool question that has review answers", async () => {
    await realSync();
    const user = await createTestUser();
    const loaded = await loadCourse(tmp);
    const victim = loaded.placement!.questions[0];
    let sessionId: string | undefined;
    try {
      const s = await db
        .from("review_sessions")
        .insert({ user_id: user.id, kind: "placement", question_ids: [victim.id] })
        .select("id")
        .single();
      if (s.error) throw s.error;
      sessionId = s.data.id;
      const a = await db
        .from("review_answers")
        .insert({ session_id: sessionId, question_id: victim.id, answer: {}, is_correct: false });
      if (a.error) throw a.error;
      loaded.placement!.questions[0] = { ...victim, id: `${victim.id}-renamed` };
      await expect(syncCourse(db, loaded)).rejects.toThrow(
        `cannot remove answered question ${victim.id}`,
      );
    } finally {
      if (sessionId) await db.from("review_sessions").delete().eq("id", sessionId);
      await deleteTestUser(user.id);
    }
  });

  it("updates a changed explanation", async () => {
    const loaded = await loadCourse(tmp);
    const lesson = loaded.lessons.get(LESSON)!;
    const q = lesson.questions[0];
    lesson.questions[0] = { ...q, explanation: "CHANGED EXPLANATION" };
    await syncCourse(db, loaded);
    const row = await db.from("question_keys").select("explanation").eq("question_id", q.id).single();
    expect(row.data?.explanation).toBe("CHANGED EXPLANATION");
  });

  it("refuses to remove an answered question", async () => {
    await realSync();
    const user = await createTestUser();
    userId = user.id;
    const loaded = await loadCourse(tmp);
    const lesson = loaded.lessons.get(LESSON)!;
    const victim = lesson.questions[0];
    const a = await db
      .from("lesson_attempts")
      .insert({ user_id: user.id, lesson_id: LESSON })
      .select("id")
      .single();
    if (a.error) throw a.error;
    attemptId = a.data.id;
    const ans = await db.from("attempt_answers").insert({
      attempt_id: attemptId,
      question_id: victim.id,
      answer: {},
      is_correct: false,
    });
    if (ans.error) throw ans.error;

    // Same question count (still valid), but the answered question gets a new id.
    lesson.questions[0] = { ...victim, id: `${victim.id}-renamed` };
    await expect(syncCourse(db, loaded)).rejects.toThrow(
      `cannot remove answered question ${victim.id}`,
    );
  });

  it("refuses invalid content", async () => {
    const loaded = await loadCourse(tmp);
    loaded.lessons.get(LESSON)!.questions.pop();
    await expect(syncCourse(db, loaded)).rejects.toThrow("invalid content");
  });
});
