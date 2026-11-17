import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { evaluateGroup, todayStatus } from "@/server/group-service";
import { admin, createTestUser, deleteTestUser } from "./helpers";

type TestUser = Awaited<ReturnType<typeof createTestUser>>;

const TORONTO = "America/Toronto";

describe("group evaluation", () => {
  const db = admin();
  const users: TestUser[] = [];
  const groupIds: string[] = [];
  let a: TestUser;
  let b: TestUser;
  let c: TestUser;
  let k: TestUser;

  beforeAll(async () => {
    for (let i = 0; i < 4; i++) users.push(await createTestUser());
    [a, b, c, k] = users;
    for (const [user, username] of [
      [a, "grp_a_" + randomUUID().slice(0, 6)],
      [b, "grp_b_" + randomUUID().slice(0, 6)],
    ] as const) {
      const r = await db.from("profiles").update({ username }).eq("id", user.id);
      if (r.error) throw r.error;
    }
    const r = await db.from("profiles").update({ time_zone: "Asia/Kolkata" }).eq("id", k.id);
    if (r.error) throw r.error;
  });

  afterAll(async () => {
    for (const id of groupIds) await db.from("groups").delete().eq("id", id);
    for (const u of users) await deleteTestUser(u.id);
  });

  async function makeGroup(
    createdAt: string,
    members: { user: TestUser; joinedAt: string; leftAt?: string }[],
  ): Promise<string> {
    const g = await db
      .from("groups")
      .insert({
        name: "Test group",
        invite_code: randomUUID().slice(0, 8).toUpperCase(),
        owner_id: members[0].user.id,
        time_zone: TORONTO,
        created_at: createdAt,
      })
      .select("id")
      .single();
    if (g.error) throw g.error;
    groupIds.push(g.data.id);
    const m = await db.from("group_members").insert(
      members.map((x) => ({
        group_id: g.data.id,
        user_id: x.user.id,
        joined_at: x.joinedAt,
        left_at: x.leftAt ?? null,
      })),
    );
    if (m.error) throw m.error;
    return g.data.id;
  }

  async function lesson(user: TestUser, completedAt: string, localDate: string | null = "2026-01-01") {
    const r = await db.from("lesson_attempts").insert({
      user_id: user.id,
      completed_at: completedAt,
      completed_local_date: localDate,
      xp_earned: 10,
    });
    if (r.error) throw r.error;
  }

  async function review(user: TestUser, kind: string, completedAt: string) {
    const r = await db.from("review_sessions").insert({
      user_id: user.id,
      kind,
      question_ids: [],
      completed_at: completedAt,
      completed_local_date: "2026-01-01",
    });
    if (r.error) throw r.error;
  }

  async function stored(groupId: string) {
    const r = await db
      .from("groups")
      .select("streak, paused, last_evaluated_date")
      .eq("id", groupId)
      .single();
    if (r.error) throw r.error;
    return r.data;
  }

  it("a member who joins mid-day is not on that day's roster (Review Focus 1)", async () => {
    // Toronto is UTC-5 in November. B joins 2026-11-03 15:00 local (20:00Z).
    const g = await makeGroup("2026-11-02T12:00:00Z", [
      { user: a, joinedAt: "2026-11-02T12:00:00Z" },
      { user: b, joinedAt: "2026-11-03T20:00:00Z" },
    ]);
    await lesson(a, "2026-11-03T18:00:00Z");

    // Day 11-02: roster empty (A joined during it) -> skipped. Day 11-03: roster is A only, met.
    const now = new Date("2026-11-04T17:00:00Z");
    const state = await evaluateGroup(db, g, now);
    expect(state).toEqual({ streak: 1, paused: false, lastEvaluatedDate: "2026-11-03" });
    expect(await stored(g)).toEqual({ streak: 1, paused: false, last_evaluated_date: "2026-11-03" });

    // Re-evaluating the same day changes nothing.
    expect(await evaluateGroup(db, g, now)).toEqual(state);

    // Today (11-04): both are on the roster; everyone is needed for a roster of 2.
    await lesson(a, "2026-11-04T15:00:00Z");
    const t1 = await todayStatus(db, g, now);
    expect(t1.date).toBe("2026-11-04");
    expect(t1.deadline).toBe("2026-11-05T05:00:00.000Z");
    expect(t1.needed).toBe(2);
    expect(t1.met).toBe(false);
    expect(t1.roster).toHaveLength(2);
    expect(t1.roster.find((r) => r.userId === a.id)).toMatchObject({ finished: true });
    expect(t1.roster.find((r) => r.userId === b.id)).toMatchObject({ finished: false });
    expect(t1.roster.find((r) => r.userId === a.id)?.username).toMatch(/^grp_a_/);

    await review(b, "practice", "2026-11-04T16:00:00Z");
    const t2 = await todayStatus(db, g, now);
    expect(t2.met).toBe(true);
  });

  async function gapGroup(): Promise<string> {
    const g = await makeGroup("2026-11-01T12:00:00Z", [
      { user: a, joinedAt: "2026-10-25T12:00:00Z" },
      { user: b, joinedAt: "2026-10-25T12:00:00Z" },
      { user: c, joinedAt: "2026-10-25T12:00:00Z" },
    ]);
    // 11-01 (Toronto fall-back day): A, B finish; C finishes at 23:30 local (2026-11-02T04:30Z). Met.
    await lesson(a, "2026-11-01T18:00:00Z");
    await lesson(b, "2026-11-01T18:00:00Z");
    await lesson(c, "2026-11-02T04:30:00Z");
    // 11-02: only A finishes; B has a stale (never really completed) attempt. Missed.
    await lesson(a, "2026-11-02T18:00:00Z");
    await lesson(b, "2026-11-02T18:00:00Z", null);
    // 11-03: A finishes; B only has a placement session. Roster 3 needs 2: missed, but it would be
    // met (and the final streak 3) if placement sessions counted.
    await lesson(a, "2026-11-03T18:00:00Z");
    await review(b, "placement", "2026-11-03T18:00:00Z");
    // 11-04: A and B finish. Met.
    await lesson(a, "2026-11-04T18:00:00Z");
    await review(b, "mistakes", "2026-11-04T18:00:00Z");
    return g;
  }

  it("evaluates every missed day in order when nobody opened the group (Review Focus 2)", async () => {
    const g = await gapGroup();
    // met, missed (paused), missed (reset), met -> streak 1
    const state = await evaluateGroup(db, g, new Date("2026-11-05T15:00:00Z"));
    expect(state).toEqual({ streak: 1, paused: false, lastEvaluatedDate: "2026-11-04" });
    expect(await stored(g)).toEqual({ streak: 1, paused: false, last_evaluated_date: "2026-11-04" });
  });

  it("concurrent evaluations produce the same stored state", async () => {
    const g = await gapGroup();
    const now = new Date("2026-11-05T15:00:00Z");
    const results = await Promise.all([1, 2, 3, 4].map(() => evaluateGroup(db, g, now)));
    for (const r of results) {
      expect(r).toEqual({ streak: 1, paused: false, lastEvaluatedDate: "2026-11-04" });
    }
    expect(await stored(g)).toEqual({ streak: 1, paused: false, last_evaluated_date: "2026-11-04" });
  });

  it("counts a member's activity by the group's time zone, not theirs (Review Focus 3)", async () => {
    const g = await makeGroup("2026-11-03T12:00:00Z", [
      { user: a, joinedAt: "2026-10-30T12:00:00Z" },
      { user: k, joinedAt: "2026-10-30T12:00:00Z" },
    ]);
    await lesson(a, "2026-11-03T18:00:00Z");
    // 01:00 on 11-04 in Asia/Kolkata == 2026-11-03T19:30Z == 14:30 on 11-03 in Toronto.
    await lesson(k, "2026-11-03T19:30:00Z");
    const state = await evaluateGroup(db, g, new Date("2026-11-04T15:00:00Z"));
    expect(state).toEqual({ streak: 1, paused: false, lastEvaluatedDate: "2026-11-03" });
  });

  it("rejects a second active membership for the same (group, user)", async () => {
    const g = await makeGroup("2026-11-01T12:00:00Z", [{ user: a, joinedAt: "2026-10-25T12:00:00Z" }]);
    const dup = await db
      .from("group_members")
      .insert({ group_id: g, user_id: a.id, joined_at: "2026-10-26T12:00:00Z" });
    expect(dup.error?.code).toBe("23505");
    // Rejoining after leaving is fine.
    const left = await db.from("group_members").update({ left_at: "2026-10-27T12:00:00Z" }).eq("group_id", g);
    expect(left.error).toBeNull();
    const rejoin = await db
      .from("group_members")
      .insert({ group_id: g, user_id: a.id, joined_at: "2026-10-28T12:00:00Z" });
    expect(rejoin.error).toBeNull();
  });

  it("counts a user once and respects leaving before the day starts", async () => {
    // Fresh users: A and B above already have activity on these days.
    const x = await createTestUser();
    const y = await createTestUser();
    users.push(x, y);
    // X has two membership rows (left and rejoined); Y left before 11-03 started.
    const g = await makeGroup("2026-11-01T12:00:00Z", [
      { user: x, joinedAt: "2026-10-20T12:00:00Z", leftAt: "2026-10-22T12:00:00Z" },
      { user: x, joinedAt: "2026-10-25T12:00:00Z" },
      { user: y, joinedAt: "2026-10-25T12:00:00Z", leftAt: "2026-11-02T12:00:00Z" },
    ]);
    await lesson(x, "2026-11-03T18:00:00Z");
    // 11-01, 11-02: roster {X, Y} -> X alone misses (paused, then reset). 11-03: roster {X} -> met.
    const state = await evaluateGroup(db, g, new Date("2026-11-04T15:00:00Z"));
    expect(state).toEqual({ streak: 1, paused: false, lastEvaluatedDate: "2026-11-03" });
  });
});
