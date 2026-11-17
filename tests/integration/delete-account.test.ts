import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createGroup, joinGroup } from "@/server/group-service";
import { deleteAccount } from "@/server/profile-service";
import { admin, createTestUser, deleteTestUser } from "./helpers";

type TestUser = Awaited<ReturnType<typeof createTestUser>>;

const NOW = new Date("2026-11-11T17:00:00Z"); // Wednesday noon, Toronto (UTC-5)

describe("account deletion", () => {
  const db = admin();
  const users: TestUser[] = [];
  const groupIds: string[] = [];
  let doomed: TestUser;
  let other: TestUser;
  let doomedName: string;

  beforeAll(async () => {
    for (let i = 0; i < 2; i++) users.push(await createTestUser());
    [doomed, other] = users;
    doomedName = "del_" + randomUUID().slice(0, 8);
    for (const [u, name] of [
      [doomed, doomedName],
      [other, "oth_" + randomUUID().slice(0, 8)],
    ] as const) {
      const r = await db
        .from("profiles")
        .update({ username: name, time_zone: "America/Toronto" })
        .eq("id", u.id);
      if (r.error) throw r.error;
    }
  });

  afterAll(async () => {
    for (const id of groupIds) await db.from("groups").delete().eq("id", id);
    for (const u of users) await deleteTestUser(u.id);
  });

  it("wrong confirmation changes nothing", async () => {
    const r = await deleteAccount(db, doomed.id, "someone_else", NOW);
    expect(r).toEqual({ ok: false, error: "confirmation_mismatch" });
    const p = await db.from("profiles").select("id").eq("id", doomed.id).maybeSingle();
    expect(p.data?.id).toBe(doomed.id);
    const u = await db.auth.admin.getUserById(doomed.id);
    expect(u.data.user?.id).toBe(doomed.id);
  });

  it("evaluates groups first, hands over or deletes groups, and removes the user", async () => {
    // G1: doomed owns it with another member -> survives, other becomes owner.
    const g1 = await createGroup(db, doomed.id, "Owned");
    groupIds.push(g1.groupId);
    await joinGroup(db, other.id, g1.inviteCode);
    // G2: doomed is the only member -> deleted.
    const g2 = await createGroup(db, doomed.id, "Solo");
    groupIds.push(g2.groupId);
    // G3: both finished yesterday (11-10, unevaluated) -> still met after deletion.
    const g3 = await db
      .from("groups")
      .insert({
        name: "Yesterday",
        invite_code: randomUUID().slice(0, 8).toUpperCase(),
        owner_id: other.id,
        time_zone: "America/Toronto",
        created_at: "2026-11-10T12:00:00Z",
      })
      .select("id")
      .single();
    if (g3.error) throw g3.error;
    groupIds.push(g3.data.id);
    const m = await db.from("group_members").insert(
      [other, doomed].map((u) => ({
        group_id: g3.data.id,
        user_id: u.id,
        joined_at: "2026-11-01T00:00:00Z",
      })),
    );
    if (m.error) throw m.error;
    for (const u of [other, doomed]) {
      const r = await db.from("lesson_attempts").insert({
        user_id: u.id,
        completed_at: "2026-11-10T18:00:00Z",
        completed_local_date: "2026-11-10",
        xp_earned: 10,
      });
      if (r.error) throw r.error;
    }

    expect(await deleteAccount(db, doomed.id, doomedName.toUpperCase(), NOW)).toEqual({ ok: true });

    const owner = await db.from("groups").select("owner_id").eq("id", g1.groupId).single();
    expect(owner.data?.owner_id).toBe(other.id);
    const gone = await db.from("groups").select("id").eq("id", g2.groupId);
    expect(gone.data).toEqual([]);
    const y = await db
      .from("groups")
      .select("streak, paused, last_evaluated_date")
      .eq("id", g3.data.id)
      .single();
    expect(y.data).toEqual({ streak: 1, paused: false, last_evaluated_date: "2026-11-10" });

    const attempts = await db.from("lesson_attempts").select("id").eq("user_id", doomed.id);
    expect(attempts.data).toEqual([]);
    const profile = await db.from("profiles").select("id").eq("id", doomed.id);
    expect(profile.data).toEqual([]);
    const members = await db.from("group_members").select("group_id").eq("user_id", doomed.id);
    expect(members.data).toEqual([]);

    const anon = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const signIn = await anon.auth.signInWithPassword({
      email: doomed.email,
      password: doomed.password,
    });
    expect(signIn.error).not.toBeNull();
    expect(signIn.data.session).toBeNull();
  });

  it("G3': deleted user unfinished, other finished, roster 2 needs 2 -> day is NOT met", async () => {
    const d = await createTestUser();
    const o = await createTestUser();
    users.push(d, o);
    const dName = "dl2_" + randomUUID().slice(0, 8);
    for (const [u, n] of [
      [d, dName],
      [o, "ot2_" + randomUUID().slice(0, 8)],
    ] as const) {
      const r = await db
        .from("profiles")
        .update({ username: n, time_zone: "America/Toronto" })
        .eq("id", u.id);
      if (r.error) throw r.error;
    }
    const g = await db
      .from("groups")
      .insert({
        name: "Half done",
        invite_code: randomUUID().slice(0, 8).toUpperCase(),
        owner_id: o.id,
        time_zone: "America/Toronto",
        created_at: "2026-11-10T12:00:00Z",
      })
      .select("id")
      .single();
    if (g.error) throw g.error;
    groupIds.push(g.data.id);
    const m = await db.from("group_members").insert(
      [o, d].map((u) => ({ group_id: g.data.id, user_id: u.id, joined_at: "2026-11-01T00:00:00Z" })),
    );
    if (m.error) throw m.error;
    const at = await db.from("lesson_attempts").insert({
      user_id: o.id,
      completed_at: "2026-11-10T18:00:00Z",
      completed_local_date: "2026-11-10",
      xp_earned: 10,
    });
    if (at.error) throw at.error;

    expect(await deleteAccount(db, d.id, dName, NOW)).toEqual({ ok: true });

    const y = await db
      .from("groups")
      .select("streak, last_evaluated_date")
      .eq("id", g.data.id)
      .single();
    expect(y.data?.streak).toBe(0);
    expect(y.data?.last_evaluated_date).toBe("2026-11-10");
  });
});
