import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createGroup,
  getGroupView,
  joinGroup,
  nudge,
  listMyGroups,
} from "@/server/group-service";
import { admin, createTestUser, deleteTestUser } from "./helpers";

type TestUser = Awaited<ReturnType<typeof createTestUser>>;

const TORONTO = "America/Toronto";

describe("create, join and view", () => {
  const db = admin();
  const users: TestUser[] = [];
  const groupIds: string[] = [];
  const NOW = new Date("2026-11-11T17:00:00Z"); // Wednesday, Toronto (UTC-5)

  beforeAll(async () => {
    for (let i = 0; i < 7; i++) users.push(await createTestUser());
    for (const [i, u] of users.entries()) {
      const r = await db
        .from("profiles")
        .update({ username: `cj_${i}_${randomUUID().slice(0, 6)}`, time_zone: TORONTO })
        .eq("id", u.id);
      if (r.error) throw r.error;
    }
  });

  afterAll(async () => {
    for (const id of groupIds) await db.from("groups").delete().eq("id", id);
    for (const u of users) await deleteTestUser(u.id);
  });

  it("creates a group with an 8-character code and the creator's time zone", async () => {
    const { groupId, inviteCode } = await createGroup(db, users[0].id, "  Night owls ");
    groupIds.push(groupId);
    expect(inviteCode).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    const view = await getGroupView(db, users[0].id, groupId, NOW);
    expect(view).toMatchObject({
      id: groupId,
      name: "Night owls",
      inviteCode,
      isOwner: true,
      timeZone: TORONTO,
      streak: 0,
      paused: false,
    });
  });

  it("joins with a lowercase, dashed code; rejects bad codes and double joins", async () => {
    const { groupId, inviteCode } = await createGroup(db, users[0].id, "Joiners");
    groupIds.push(groupId);
    const messy = `${inviteCode.slice(0, 4)}-${inviteCode.slice(4)}`.toLowerCase();
    expect(await joinGroup(db, users[1].id, messy)).toEqual({ groupId });
    await expect(joinGroup(db, users[1].id, inviteCode)).rejects.toThrow("already_member");
    await expect(joinGroup(db, users[2].id, "nope")).rejects.toThrow("invalid_code");
    await expect(joinGroup(db, users[2].id, "AAAAAAAA")).rejects.toThrow("invalid_code");
  });

  it("allows at most 5 active members, even under concurrent joins", async () => {
    const { groupId, inviteCode } = await createGroup(db, users[0].id, "Full house");
    groupIds.push(groupId);
    const results = await Promise.allSettled(
      users.slice(1, 7).map((u) => joinGroup(db, u.id, inviteCode)),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(4);
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(rejected).toHaveLength(2);
    for (const r of rejected) expect((r.reason as Error).message).toBe("group_full");
    const active = await db
      .from("group_members")
      .select("user_id")
      .eq("group_id", groupId)
      .is("left_at", null);
    expect(active.data).toHaveLength(5);
  });

  it("a non-member gets exactly { notMember: true }", async () => {
    const { groupId } = await createGroup(db, users[0].id, "Private");
    groupIds.push(groupId);
    expect(await getGroupView(db, users[1].id, groupId, NOW)).toEqual({ notMember: true });
    expect(await getGroupView(db, users[1].id, randomUUID(), NOW)).toEqual({ notMember: true });
  });

  it("the leaderboard sums only this week's XP, ties broken by username", async () => {
    const { groupId, inviteCode } = await createGroup(db, users[0].id, "Board");
    groupIds.push(groupId);
    await joinGroup(db, users[1].id, inviteCode);
    const [u0, u1] = users;
    const ins = async (table: string, row: Record<string, unknown>) => {
      const r = await db.from(table).insert(row);
      if (r.error) throw r.error;
    };
    // Week = Mon 2026-11-09 00:00 Toronto (05:00Z) up to NOW.
    await ins("lesson_attempts", { user_id: u0.id, completed_at: "2026-11-09T04:59:00Z", completed_local_date: "2026-11-08", xp_earned: 100 }); // last week
    await ins("lesson_attempts", { user_id: u0.id, completed_at: "2026-11-09T05:00:00Z", completed_local_date: "2026-11-09", xp_earned: 10 });
    await ins("lesson_attempts", { user_id: u1.id, completed_at: "2026-11-10T15:00:00Z", completed_local_date: "2026-11-10", xp_earned: 10 });
    await ins("lesson_attempts", { user_id: u1.id, completed_at: "2026-11-12T15:00:00Z", completed_local_date: "2026-11-12", xp_earned: 50 }); // after NOW
    await ins("review_sessions", { user_id: u1.id, kind: "practice", question_ids: [], completed_at: "2026-11-10T16:00:00Z", completed_local_date: "2026-11-10", xp_earned: 5 });
    await ins("review_sessions", { user_id: u1.id, kind: "placement", question_ids: [], completed_at: "2026-11-10T16:00:00Z", completed_local_date: "2026-11-10", xp_earned: 40 });
    await ins("review_sessions", { user_id: u0.id, kind: "mistakes", question_ids: [], completed_at: "2026-11-10T17:00:00Z", completed_local_date: null, xp_earned: 40 }); // stale-closed

    const view = await getGroupView(db, u0.id, groupId, NOW);
    if ("notMember" in view) throw new Error("expected a member view");
    expect(view.leaderboard.map((l) => [l.userId, l.xp])).toEqual([
      [u1.id, 15],
      [u0.id, 10],
    ]);
  });

  it("displays stored streak + 1 only when today is met (also when paused)", async () => {
    const owner = users[4];
    const { groupId } = await createGroup(db, owner.id, "Streaky");
    groupIds.push(groupId);
    // Put the owner on today's roster and make yesterday the last evaluated day.
    let r = await db
      .from("group_members")
      .update({ joined_at: "2026-11-09T12:00:00Z" })
      .eq("group_id", groupId);
    if (r.error) throw r.error;
    const setState = async (paused: boolean) => {
      r = await db
        .from("groups")
        .update({ streak: 7, paused, last_evaluated_date: "2026-11-10" })
        .eq("id", groupId);
      if (r.error) throw r.error;
    };
    const shown = async () => {
      const view = await getGroupView(db, owner.id, groupId, NOW);
      if ("notMember" in view) throw new Error("expected a member view");
      const item = (await listMyGroups(db, owner.id, NOW)).find((g) => g.id === groupId);
      return { view, listed: item?.streak };
    };

    await setState(false);
    let s = await shown();
    expect(s.view.today.met).toBe(false);
    expect([s.view.streak, s.listed]).toEqual([7, 7]);

    await setState(true);
    s = await shown();
    expect(s.view.paused).toBe(true);
    expect([s.view.streak, s.listed]).toEqual([7, 7]);

    const ins = await db.from("lesson_attempts").insert({
      user_id: owner.id,
      completed_at: "2026-11-11T15:00:00Z",
      completed_local_date: "2026-11-11",
      xp_earned: 10,
    });
    if (ins.error) throw ins.error;

    s = await shown();
    expect(s.view.today.met).toBe(true);
    expect(s.view.paused).toBe(true);
    expect([s.view.streak, s.listed]).toEqual([8, 8]);

    await setState(false);
    s = await shown();
    expect([s.view.streak, s.listed]).toEqual([8, 8]);
  });

  it("lists every active member with today's done status, even on the day the group forms", async () => {
    const owner = users[5];
    const other = users[6];
    const { groupId, inviteCode } = await createGroup(db, owner.id, "Same day");
    groupIds.push(groupId);
    await joinGroup(db, other.id, inviteCode);
    const ins = await db.from("lesson_attempts").insert({
      user_id: other.id,
      completed_at: "2026-11-11T15:00:00Z",
      completed_local_date: "2026-11-11",
      xp_earned: 10,
    });
    if (ins.error) throw ins.error;
    const view = await getGroupView(db, owner.id, groupId, NOW);
    if ("notMember" in view) throw new Error("expected a member view");
    // Just-formed group: nobody is on today's roster, but both members are listed.
    expect(view.today.roster).toEqual([]);
    expect(view.today.members.map((m) => [m.userId, m.finishedToday]).sort()).toEqual(
      [
        [owner.id, false],
        [other.id, true],
      ].sort(),
    );
  });

  it("lists my groups with streak and progress", async () => {
    const { groupId } = await createGroup(db, users[3].id, "Listed");
    groupIds.push(groupId);
    const list = await listMyGroups(db, users[3].id, NOW);
    expect(list.filter((g) => g.id === groupId)).toEqual([
      { id: groupId, name: "Listed", streak: 0, finishedToday: 0, rosterSize: 0 },
    ]);
  });
});

describe("roster labels, nudges and week range", () => {
  const db = admin();
  const users: TestUser[] = [];
  const groupIds: string[] = [];

  beforeAll(async () => {
    for (let i = 0; i < 2; i++) users.push(await createTestUser());
    for (const [i, u] of users.entries()) {
      const r = await db
        .from("profiles")
        .update({ username: `rl_${i}_${randomUUID().slice(0, 6)}`, time_zone: TORONTO })
        .eq("id", u.id);
      if (r.error) throw r.error;
    }
  });

  afterAll(async () => {
    for (const id of groupIds) await db.from("groups").delete().eq("id", id);
    for (const u of users) await deleteTestUser(u.id);
  });

  it("a member who joined today is off today's roster; nudges and week are reported", async () => {
    const { groupId, inviteCode } = await createGroup(db, users[0].id, "Labels");
    groupIds.push(groupId);
    await joinGroup(db, users[1].id, inviteCode);
    const view = await getGroupView(db, users[0].id, groupId, new Date());
    if ("notMember" in view) throw new Error("expected member");
    expect(view.today.members.length).toBe(2);
    expect(view.today.members.every((m) => !m.onRoster)).toBe(true);
    expect(view.week.start < view.week.end).toBe(true);
    expect(new Date(`${view.week.start}T00:00:00Z`).getUTCDay()).toBe(1);

    await nudge(db, users[0].id, groupId, users[1].id, new Date());
    const sender = await getGroupView(db, users[0].id, groupId, new Date());
    const target = await getGroupView(db, users[1].id, groupId, new Date());
    if ("notMember" in sender || "notMember" in target) throw new Error("expected member");
    expect(sender.nudgedByMe).toEqual([users[1].id]);
    expect(target.nudgedMe).toHaveLength(1);
  });
});

describe("yesterday summary and rejoin", () => {
  const db = admin();
  const users: TestUser[] = [];
  const groupIds: string[] = [];
  const NOW = new Date("2026-11-11T17:00:00Z"); // Wednesday, Toronto

  beforeAll(async () => {
    for (let i = 0; i < 3; i++) users.push(await createTestUser());
    for (const u of users) {
      const r = await db.from("profiles").update({ time_zone: TORONTO }).eq("id", u.id);
      if (r.error) throw r.error;
    }
  });

  afterAll(async () => {
    for (const id of groupIds) await db.from("groups").delete().eq("id", id);
    for (const u of users) await deleteTestUser(u.id);
  });

  it("summarises yesterday's roster, finishers and needed; null before the first day", async () => {
    const { groupId, inviteCode } = await createGroup(db, users[0].id, "Yesterday");
    groupIds.push(groupId);
    await joinGroup(db, users[1].id, inviteCode);
    await joinGroup(db, users[2].id, inviteCode);
    // Created today (real time): yesterday precedes the group's first day.
    let view = await getGroupView(db, users[0].id, groupId, NOW);
    if ("notMember" in view) throw new Error("expected a member view");
    expect(view.yesterday).toBeNull();

    let r = await db.from("groups").update({ created_at: "2026-11-01T12:00:00Z" }).eq("id", groupId);
    if (r.error) throw r.error;
    r = await db.from("group_members").update({ joined_at: "2026-11-02T12:00:00Z" }).eq("group_id", groupId);
    if (r.error) throw r.error;
    // Tuesday 2026-11-10 Toronto: only users[0] finishes (1 of 3, 2 needed).
    const ins = await db.from("lesson_attempts").insert({
      user_id: users[0].id,
      completed_at: "2026-11-10T15:00:00Z",
      completed_local_date: "2026-11-10",
      xp_earned: 10,
    });
    if (ins.error) throw ins.error;
    view = await getGroupView(db, users[0].id, groupId, NOW);
    if ("notMember" in view) throw new Error("expected a member view");
    expect(view.yesterday).toEqual({ rosterSize: 3, finishers: 1, needed: 2 });
  });

  it("joinGroup flags a rejoin only for a previous member", async () => {
    const { groupId, inviteCode } = await createGroup(db, users[0].id, "Comeback");
    groupIds.push(groupId);
    expect(await joinGroup(db, users[1].id, inviteCode)).toEqual({ groupId });
    expect((await joinGroup2(users[1].id, groupId, inviteCode)).rejoined).toBe(true);
  });

  async function joinGroup2(userId: string, groupId: string, code: string) {
    const left = await db.rpc("leave_group", {
      p_group_id: groupId,
      p_user_id: userId,
      p_now: new Date().toISOString(),
      p_actor: null,
    });
    if (left.error) throw left.error;
    return joinGroup(db, userId, code);
  }
});
