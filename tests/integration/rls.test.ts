import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createTestUser, deleteTestUser } from "./helpers";

type TestUser = Awaited<ReturnType<typeof createTestUser>>;

const LEVEL = 9001;
const UNIT = "rls-unit";
const LESSON = "rls-lesson";

describe("row level security", () => {
  let a: TestUser;
  let b: TestUser;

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
  });

  afterAll(async () => {
    const db = admin();
    if (a) await deleteTestUser(a.id);
    if (b) await deleteTestUser(b.id);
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

  it("gives anon no access to any table", async () => {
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
      const { data, error } = await anon.from(table).select("*");
      expect(error !== null || (data ?? []).length === 0, table).toBe(true);
    }
  });

  it("hides question_keys from authenticated users", async () => {
    const { data } = await a.client.from("question_keys").select("*");
    expect(data ?? []).toHaveLength(0);
  });

  it("blocks updating xp_total but allows time_zone", async () => {
    const bad = await a.client
      .from("profiles")
      .update({ xp_total: 999 })
      .eq("id", a.id);
    expect(bad.error).not.toBeNull();

    const ok = await a.client
      .from("profiles")
      .update({ time_zone: "Asia/Kolkata" })
      .eq("id", a.id)
      .select("time_zone")
      .single();
    expect(ok.error).toBeNull();
    expect(ok.data?.time_zone).toBe("Asia/Kolkata");
  });

  it("scopes lesson_attempts to the owner and blocks client inserts", async () => {
    const { error: insErr } = await admin()
      .from("lesson_attempts")
      .insert({ user_id: a.id, lesson_id: LESSON });
    expect(insErr).toBeNull();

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
