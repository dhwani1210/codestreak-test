import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createGroup, joinGroup, nudge, pendingNudges } from "@/server/group-service";
import { admin, createTestUser, deleteTestUser } from "./helpers";

type TestUser = Awaited<ReturnType<typeof createTestUser>>;

const TORONTO = "America/Toronto";
const NOW = new Date("2026-11-11T17:00:00Z"); // Wed 12:00 Toronto
const TOMORROW = new Date("2026-11-12T17:00:00Z");

describe("nudges", () => {
  const db = admin();
  const users: TestUser[] = [];
  const names: string[] = [];
  const groupIds: string[] = [];
  let groupId: string;
  let otherGroupId: string;
  let [a, b, c, d]: TestUser[] = [];

  beforeAll(async () => {
    for (let i = 0; i < 4; i++) users.push(await createTestUser());
    [a, b, c, d] = users;
    for (const [i, u] of users.entries()) {
      const username = `nd_${i}_${randomUUID().slice(0, 6)}`;
      names.push(username);
      const r = await db.from("profiles").update({ username, time_zone: TORONTO }).eq("id", u.id);
      if (r.error) throw r.error;
    }
    const g = await createGroup(db, a.id, "Nudgers");
    groupId = g.groupId;
    groupIds.push(groupId);
    await joinGroup(db, b.id, g.inviteCode);
    await joinGroup(db, c.id, g.inviteCode);
    const o = await createGroup(db, d.id, "Elsewhere");
    otherGroupId = o.groupId;
    groupIds.push(otherGroupId);
  });

  afterAll(async () => {
    for (const id of groupIds) await db.from("groups").delete().eq("id", id);
    for (const u of users) await deleteTestUser(u.id);
  });

  async function lesson(user: TestUser, completedAt: string) {
    const r = await db.from("lesson_attempts").insert({
      user_id: user.id,
      completed_at: completedAt,
      completed_local_date: "2026-11-11",
      xp_earned: 10,
    });
    if (r.error) throw r.error;
  }

  it("nudges once; a second nudge the same group day is already_nudged", async () => {
    await nudge(db, a.id, groupId, b.id, NOW);
    await expect(nudge(db, a.id, groupId, b.id, NOW)).rejects.toThrow("already_nudged");
    // a different sender may nudge the same recipient
    await nudge(db, c.id, groupId, b.id, NOW);
    // the next group day is a fresh allowance
    await nudge(db, a.id, groupId, b.id, TOMORROW);
  });

  it("rejects self-nudges and non-members", async () => {
    await expect(nudge(db, a.id, groupId, a.id, NOW)).rejects.toThrow("cannot_nudge_self");
    await expect(nudge(db, a.id, groupId, d.id, NOW)).rejects.toThrow("not_member");
    await expect(nudge(db, d.id, groupId, a.id, NOW)).rejects.toThrow("not_member");
    await expect(nudge(db, a.id, randomUUID(), b.id, NOW)).rejects.toThrow("not_member");
  });

  it("rejects nudging someone who finished today (group time zone)", async () => {
    // 04:30Z Wed = 23:30 Tue in Toronto: yesterday, so it does not count.
    await lesson(c, "2026-11-11T04:30:00Z");
    await nudge(db, a.id, groupId, c.id, NOW);
    // 14:00Z Wed = 09:00 Wed Toronto: today.
    await lesson(c, "2026-11-11T14:00:00Z");
    await expect(nudge(db, b.id, groupId, c.id, NOW)).rejects.toThrow("already_finished");
  });

  it("pendingNudges lists senders for today until the recipient finishes", async () => {
    const pending = await pendingNudges(db, b.id, NOW);
    expect(pending.map((p) => p.fromUsername).sort()).toEqual([names[0], names[2]].sort());
    expect(pending.every((p) => p.groupName === "Nudgers" && p.groupId === groupId)).toBe(true);

    expect(await pendingNudges(db, a.id, NOW)).toEqual([]); // never nudged
    expect(await pendingNudges(db, b.id, TOMORROW)).toHaveLength(1); // only a's Thursday nudge
    await lesson(b, "2026-11-11T15:00:00Z");
    expect(await pendingNudges(db, b.id, NOW)).toEqual([]);
  });

  it("does not list nudges once the sender-day has passed", async () => {
    // a's Wednesday nudge to c is not shown on Thursday, and c finished Wednesday anyway
    expect(await pendingNudges(db, c.id, TOMORROW)).toEqual([]);
  });
});
