import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createTestUser, deleteTestUser } from "./helpers";

type TestUser = Awaited<ReturnType<typeof createTestUser>>;

const LEVEL = 9001;
const UNIT = "rls-unit";
const LESSON = "rls-lesson";
const QUESTION = "rls-question";
const DENIED = "42501";

describe("row level security", () => {
  let a: TestUser;
  let b: TestUser;
  let attemptId: string;

  beforeAll(async () => {
    a = await createTestUser();
    b = await createTestUser();
    const db = admin();
    for (const [table, row] of [
      ["levels", { number: LEVEL, title: "RLS" }],
      ["units", { id: UNIT, level_number: LEVEL, position: 1, title: "RLS" }],
      ["lessons", { id: LESSON, unit_id: UNIT, position: 1, title: "RLS" }],
    ] as const) {
      const { error } = await db.from(table).upsert(row);
      if (error) throw error;
    }
    const q = await db.from("questions").upsert({
      id: QUESTION,
      lesson_id: LESSON,
      position: 1,
      type: "mcq",
      prompt: "p",
      code: "c",
      choices: ["x", "y"],
    });
    if (q.error) throw q.error;
    const k = await db
      .from("question_keys")
      .upsert({ question_id: QUESTION, answer: 0, explanation: "secret" });
    if (k.error) throw k.error;
    const at = await db
      .from("lesson_attempts")
      .insert({ user_id: a.id, lesson_id: LESSON })
      .select("id")
      .single();
    if (at.error) throw at.error;
    attemptId = at.data.id;
    const ans = await db
      .from("attempt_answers")
      .insert({
        attempt_id: attemptId,
        question_id: QUESTION,
        answer: 0,
        is_correct: true,
      });
    if (ans.error) throw ans.error;
  });

  afterAll(async () => {
    const db = admin();
    if (a) await deleteTestUser(a.id);
    if (b) await deleteTestUser(b.id);
    await db.from("question_keys").delete().eq("question_id", QUESTION);
    await db.from("questions").delete().eq("id", QUESTION);
    await db.from("lessons").delete().eq("id", LESSON);
    await db.from("units").delete().eq("id", UNIT);
    await db.from("levels").delete().eq("number", LEVEL);
  });

  it("creates a profile with null username for a new auth user", async () => {
    const { data, error } = await admin()
      .from("profiles")
      .select("id, username")
      .eq("id", a.id)
      .single();
    expect(error).toBeNull();
    expect(data).toEqual({ id: a.id, username: null });
  });

  it("lets a user select only their own profile", async () => {
    const { data, error } = await a.client.from("profiles").select("id");
    expect(error).toBeNull();
    expect(data).toEqual([{ id: a.id }]);
  });

  it("gives anon no access to any (seeded) table", async () => {
    const anon = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    for (const table of [
      "profiles",
      "levels",
      "units",
      "lessons",
      "questions",
      "question_keys",
      "lesson_attempts",
      "attempt_answers",
    ]) {
      const seeded = await admin().from(table).select("*").limit(1);
      expect(seeded.data?.length, `${table} seeded`).toBe(1);
      const { data, error } = await anon.from(table).select("*");
      expect(error?.code, table).toBe(DENIED);
      expect(data, table).toBeNull();
    }
  });

  it("denies question_keys to authenticated users while admin can read it", async () => {
    const adminRead = await admin()
      .from("question_keys")
      .select("explanation")
      .eq("question_id", QUESTION)
      .single();
    expect(adminRead.data?.explanation).toBe("secret");

    const { data, error } = await a.client.from("question_keys").select("*");
    expect(error?.code).toBe(DENIED);
    expect(data).toBeNull();
  });

  it("profiles are read-only to clients: xp_total, username and time_zone updates are denied", async () => {
    for (const change of [{ xp_total: 999 }, { time_zone: "Asia/Kolkata" }, { username: "sneaky_a" }]) {
      const res = await a.client.from("profiles").update(change).eq("id", a.id).select("id");
      expect(res.error?.code, JSON.stringify(change)).toBe(DENIED);
    }
    const { data } = await admin()
      .from("profiles")
      .select("xp_total, time_zone, username")
      .eq("id", a.id)
      .single();
    expect(data).toEqual({ xp_total: 0, time_zone: "UTC", username: null });
  });

  it("user B cannot read A's answers or change A's profile", async () => {
    const asA = await a.client.from("attempt_answers").select("question_id");
    expect(asA.error).toBeNull();
    expect(asA.data).toEqual([{ question_id: QUESTION }]);

    const asB = await b.client
      .from("attempt_answers")
      .select("question_id")
      .eq("attempt_id", attemptId);
    expect(asB.error).toBeNull();
    expect(asB.data).toEqual([]);

    const bProfiles = await b.client.from("profiles").select("id").eq("id", a.id);
    expect(bProfiles.data).toEqual([]);

    const bUpdate = await b.client
      .from("profiles")
      .update({ time_zone: "Asia/Tokyo" })
      .eq("id", a.id)
      .select("id");
    // Denied outright now that clients have no UPDATE grant; even with one, RLS would match 0 rows.
    expect(bUpdate.data ?? []).toEqual([]);
    expect(bUpdate.error?.code).toBe(DENIED);
    const { data } = await admin().from("profiles").select("time_zone").eq("id", a.id).single();
    expect(data?.time_zone).toBe("UTC");
  });

  it("scopes lesson_attempts to the owner and blocks client inserts", async () => {
    const asA = await a.client.from("lesson_attempts").select("id");
    expect(asA.data).toHaveLength(1);
    const asB = await b.client.from("lesson_attempts").select("id");
    expect(asB.data).toHaveLength(0);

    const clientInsert = await a.client
      .from("lesson_attempts")
      .insert({ user_id: a.id, lesson_id: LESSON });
    expect(clientInsert.error).not.toBeNull();
  });
});
