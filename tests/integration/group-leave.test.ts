import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createGroup,
  getGroupView,
  joinGroup,
  leaveGroup,
  removeMember,
  todayStatus,
} from "@/server/group-service";
import { admin, createTestUser, deleteTestUser } from "./helpers";

type TestUser = Awaited<ReturnType<typeof createTestUser>>;

const TORONTO = "America/Toronto";

describe("leave, remove and ownership", () => {
  const db = admin();
  const users: TestUser[] = [];
  const groupIds: string[] = [];
  const NOW = new Date("2026-11-11T17:00:00Z"); // Wednesday noon, Toronto (UTC-5)

  beforeAll(async () => {
    for (let i = 0; i < 5; i++) users.push(await createTestUser());
    for (const [i, u] of users.entries()) {
      const r = await db
        .from("profiles")
        .update({ username: `lv_${i}_${randomUUID().slice(0, 6)}`, time_zone: i === 1 ? "Asia/Kolkata" : TORONTO })
        .eq("id", u.id);
      if (r.error) throw r.error;
    }
  });

  afterAll(async () => {
    for (const id of groupIds) await db.from("groups").delete().eq("id", id);
    for (const u of users) await deleteTestUser(u.id);
  });

  async function newGroup(owner: TestUser, others: TestUser[], joinedAt: string[]) {
    const { groupId, inviteCode } = await createGroup(db, owner.id, "Leavers");
    groupIds.push(groupId);
    for (const o of others) await joinGroup(db, o.id, inviteCode);
    const ids = [owner, ...others].map((u) => u.id);
    for (const [i, id] of ids.entries()) {
      const r = await db
        .from("group_members")
        .update({ joined_at: joinedAt[i] })
        .eq("group_id", groupId)
        .eq("user_id", id);
      if (r.error) throw r.error;
    }
    return { groupId, inviteCode };
  }

  it("a member leaving mid-day stays on today's roster but is gone tomorrow", async () => {
    const [a, , , b] = users;
    const { groupId } = await newGroup(a, [b], ["2026-11-01T00:00:00Z", "2026-11-02T00:00:00Z"]);
    await leaveGroup(db, b.id, groupId, NOW);
    const today = await todayStatus(db, groupId, NOW);
    expect(today.roster.map((r) => r.userId).sort()).toEqual([a.id, b.id].sort());
    expect(today.roster.find((r) => r.userId === b.id)?.active).toBe(false);
    expect(today.roster.find((r) => r.userId === a.id)?.active).toBe(true);
    const tomorrow = await todayStatus(db, groupId, new Date("2026-11-12T17:00:00Z"));
    expect(tomorrow.roster.map((r) => r.userId)).toEqual([a.id]);
  });

  it("the left member no longer sees group data, and can rejoin", async () => {
    const [a, , , b] = users;
    const { groupId, inviteCode } = await newGroup(a, [b], ["2026-11-01T00:00:00Z", "2026-11-02T00:00:00Z"]);
    await leaveGroup(db, b.id, groupId, NOW);
    expect(await getGroupView(db, b.id, groupId, NOW)).toEqual({ notMember: true });
    await expect(leaveGroup(db, b.id, groupId, NOW)).rejects.toThrow("not_member");
    expect(await joinGroup(db, b.id, inviteCode)).toEqual({ groupId, rejoined: true });
    const view = await getGroupView(db, b.id, groupId, NOW);
    expect("notMember" in view).toBe(false);
  });

  it("owner leaving passes ownership to the longest-standing member; time zone unchanged", async () => {
    const [a, k, , b] = users; // k's profile time zone differs from the group's
    const { groupId } = await newGroup(
      a,
      [b, k],
      ["2026-11-01T00:00:00Z", "2026-11-03T00:00:00Z", "2026-11-02T00:00:00Z"],
    );
    await leaveGroup(db, a.id, groupId, NOW);
    const g = await db.from("groups").select("owner_id, time_zone").eq("id", groupId).single();
    expect(g.data).toEqual({ owner_id: k.id, time_zone: TORONTO });
    const view = await getGroupView(db, k.id, groupId, NOW);
    expect(view).toMatchObject({ isOwner: true, timeZone: TORONTO });
  });

  it("owner plus exactly one other member: the other becomes owner, time zone unchanged", async () => {
    const [a, k] = users;
    const { groupId } = await newGroup(a, [k], ["2026-11-01T00:00:00Z", "2026-11-02T00:00:00Z"]);
    await leaveGroup(db, a.id, groupId, NOW);
    const g = await db.from("groups").select("owner_id, time_zone").eq("id", groupId).single();
    expect(g.data).toEqual({ owner_id: k.id, time_zone: TORONTO });
    expect(await getGroupView(db, k.id, groupId, NOW)).toMatchObject({ isOwner: true, timeZone: TORONTO });
  });

  it("an ex-owner who already left cannot remove anyone", async () => {
    const [a, , c, b] = users;
    const { groupId } = await newGroup(a, [b, c], [
      "2026-11-01T00:00:00Z",
      "2026-11-02T00:00:00Z",
      "2026-11-03T00:00:00Z",
    ]);
    await leaveGroup(db, a.id, groupId, NOW);
    await expect(removeMember(db, a.id, groupId, c.id, NOW)).rejects.toThrow(/not_owner|not_member/);
    const view = await getGroupView(db, c.id, groupId, NOW);
    expect("notMember" in view).toBe(false);
  });

  it("authenticated clients cannot call leave_group (42501)", async () => {
    const [a] = users;
    const { groupId } = await createGroup(db, a.id, "Locked");
    groupIds.push(groupId);
    const r = await a.client.rpc("leave_group", {
      p_group_id: groupId,
      p_user_id: a.id,
      p_now: NOW.toISOString(),
    });
    expect(r.error?.code).toBe("42501");
  });

  it("authenticated clients cannot call join_group (42501)", async () => {
    const [a] = users;
    const { groupId } = await createGroup(db, a.id, "Locked join");
    groupIds.push(groupId);
    const r = await a.client.rpc("join_group", { p_group_id: groupId, p_user_id: a.id });
    expect(r.error?.code).toBe("42501");
  });

  it("ties on joined_at go to the lowest user id", async () => {
    const [a, , c, b] = users;
    const same = "2026-11-02T00:00:00Z";
    const { groupId } = await newGroup(a, [b, c], ["2026-11-01T00:00:00Z", same, same]);
    await leaveGroup(db, a.id, groupId, NOW);
    const g = await db.from("groups").select("owner_id").eq("id", groupId).single();
    expect(g.data?.owner_id).toBe([b.id, c.id].sort()[0]);
  });

  it("a non-owner leaving keeps the owner", async () => {
    const [a, , , b] = users;
    const { groupId } = await newGroup(a, [b], ["2026-11-01T00:00:00Z", "2026-11-02T00:00:00Z"]);
    await leaveGroup(db, b.id, groupId, NOW);
    const g = await db.from("groups").select("owner_id").eq("id", groupId).single();
    expect(g.data?.owner_id).toBe(a.id);
  });

  it("the last member leaving deletes the group", async () => {
    const [a] = users;
    const { groupId } = await createGroup(db, a.id, "Solo");
    groupIds.push(groupId);
    await leaveGroup(db, a.id, groupId, NOW);
    const g = await db.from("groups").select("id").eq("id", groupId);
    expect(g.data).toEqual([]);
    const m = await db.from("group_members").select("user_id").eq("group_id", groupId);
    expect(m.data).toEqual([]);
  });

  it("only the owner can remove others; no self-removal; target must be active", async () => {
    const [a, , c, b] = users;
    const { groupId } = await newGroup(a, [b, c], [
      "2026-11-01T00:00:00Z",
      "2026-11-02T00:00:00Z",
      "2026-11-03T00:00:00Z",
    ]);
    await expect(removeMember(db, b.id, groupId, c.id, NOW)).rejects.toThrow("not_owner");
    await expect(removeMember(db, a.id, groupId, a.id, NOW)).rejects.toThrow("use_leave");
    await removeMember(db, a.id, groupId, c.id, NOW);
    expect(await getGroupView(db, c.id, groupId, NOW)).toEqual({ notMember: true });
    await expect(removeMember(db, a.id, groupId, c.id, NOW)).rejects.toThrow("not_member");
    const g = await db.from("groups").select("owner_id").eq("id", groupId).single();
    expect(g.data?.owner_id).toBe(a.id);
  });
});
