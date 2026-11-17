import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createGroup, joinGroup, nudge } from "@/server/group-service";
import { exportUserData } from "@/server/export-service";
import { admin, createTestUser, deleteTestUser } from "./helpers";

type TestUser = Awaited<ReturnType<typeof createTestUser>>;

const NOW = new Date("2026-11-11T17:00:00Z");

describe("data export", () => {
  const db = admin();
  const users: TestUser[] = [];
  const groupIds: string[] = [];
  let a: TestUser;
  let b: TestUser;
  let aName: string;
  let bName: string;
  let qA: string;
  let qB: string;

  beforeAll(async () => {
    for (let i = 0; i < 2; i++) users.push(await createTestUser());
    [a, b] = users;
    aName = "exa_" + randomUUID().slice(0, 8);
    bName = "exb_" + randomUUID().slice(0, 8);
    for (const [u, n] of [
      [a, aName],
      [b, bName],
    ] as const) {
      const r = await db
        .from("profiles")
        .update({ username: n, time_zone: "America/Toronto" })
        .eq("id", u.id);
      if (r.error) throw r.error;
    }
    const qs = await db.from("questions").select("id").limit(2);
    if (qs.error || (qs.data?.length ?? 0) < 2) throw new Error("need synced questions");
    [qA, qB] = [qs.data![0].id, qs.data![1].id];
    for (const [u, q] of [
      [a, qA],
      [b, qB],
    ] as const) {
      const at = await db
        .from("lesson_attempts")
        .insert({
          user_id: u.id,
          completed_at: "2026-11-10T18:00:00Z",
          completed_local_date: "2026-11-10",
          xp_earned: 10,
        })
        .select("id")
        .single();
      if (at.error) throw at.error;
      const an = await db
        .from("attempt_answers")
        .insert({ attempt_id: at.data.id, question_id: q, answer: "x", is_correct: false });
      if (an.error) throw an.error;
      const mi = await db.from("mistakes").insert({ user_id: u.id, question_id: q });
      if (mi.error) throw mi.error;
    }
    const g = await createGroup(db, a.id, "Export crew");
    groupIds.push(g.groupId);
    await joinGroup(db, b.id, g.inviteCode);
  });

  afterAll(async () => {
    for (const id of groupIds) await db.from("groups").delete().eq("id", id);
    for (const u of users) await deleteTestUser(u.id);
  });

  it("contains the user's rows and nothing of the other member (no nudge)", async () => {
    const data = await exportUserData(db, a.id, a.email);
    expect(data.profile).toMatchObject({ email: a.email });
    expect(data.profile).toHaveProperty("streak_freezes");
    expect(data.profile).toHaveProperty("unlocked_level");
    expect(data.profile).toHaveProperty("placed_at");
    expect(data.profile).toHaveProperty("course_completed_at");
    const json = JSON.stringify(data);
    expect(data.lesson_attempts).toHaveLength(1);
    expect(data.attempt_answers).toHaveLength(1);
    expect(data.mistakes).toHaveLength(1);
    expect(data.group_memberships).toHaveLength(1);
    expect(data.group_memberships[0]).toMatchObject({ name: "Export crew", left_at: null });
    expect(data.questions).toEqual([expect.objectContaining({ id: qA })]);
    expect(json).toContain(aName);
    expect(json).not.toContain(b.id);
    expect(json).not.toContain(bName);
    expect(json).not.toContain(qB);
  });

  it("shows counterpart username (never id) once a nudge exists; no keys or explanations", async () => {
    await nudge(db, a.id, groupIds[0], b.id, NOW);
    const data = await exportUserData(db, a.id);
    const json = JSON.stringify(data);
    expect(data.nudges_sent).toEqual([expect.objectContaining({ to_username: bName })]);
    expect(json).not.toContain(b.id);
    expect(json).not.toContain('"explanation"');
    for (const bad of ["question_keys", "explanation", "correctAnswer"]) expect(json).not.toContain(bad);
    for (const q of data.questions) expect(Object.keys(q).sort()).toEqual(["id", "prompt"]);

    const other = JSON.stringify(await exportUserData(db, b.id));
    expect(other).toContain(aName);
    expect(other).not.toContain(a.id);
  });

  it("exports more than 1000 rows (no silent truncation)", async () => {
    const N = 1100;
    const sessions = Array.from({ length: N }, () => ({
      id: randomUUID(),
      user_id: a.id,
      kind: "practice",
      question_ids: [qA],
      completed_at: "2026-11-10T18:00:00Z",
      completed_local_date: "2026-11-10",
    }));
    try {
      for (let i = 0; i < N; i += 500) {
        const r = await db.from("review_sessions").insert(sessions.slice(i, i + 500));
        if (r.error) throw r.error;
      }
      for (let i = 0; i < N; i += 500) {
        const r = await db.from("review_answers").insert(
          sessions.slice(i, i + 500).map((s) => ({
            session_id: s.id,
            question_id: qA,
            answer: "x",
            is_correct: true,
          })),
        );
        if (r.error) throw r.error;
      }
      const data = await exportUserData(db, a.id);
      expect(data.review_sessions).toHaveLength(N);
      expect(data.review_answers).toHaveLength(N);
    } finally {
      await db.from("review_sessions").delete().in(
        "id",
        sessions.map((x) => x.id),
      );
    }
  }, 120000);

  it("a nonexistent user exports profile null without throwing", async () => {
    const data = await exportUserData(db, randomUUID());
    expect(data.profile).toBeNull();
    expect(data.lesson_attempts).toEqual([]);
  });

  it("backup script refuses a non-dev URL: non-zero exit, no backups dir", () => {
    const cwd = mkdtempSync(path.join(tmpdir(), "backup-"));
    const res = spawnSync(
      path.resolve("node_modules/.bin/tsx"),
      [path.resolve("scripts/export-data.ts")],
      {
        cwd,
        env: {
          ...process.env,
          NEXT_PUBLIC_SUPABASE_URL: "https://fake.supabase.co",
          SUPABASE_SERVICE_ROLE_KEY: "x",
        },
        encoding: "utf8",
      },
    );
    expect(res.status).not.toBe(0);
    expect(res.stderr).toContain("Refusing to back up");
    expect(existsSync(path.join(cwd, "backups"))).toBe(false);
  });
});
