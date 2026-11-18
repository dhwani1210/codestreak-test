import { addDays, startOfLocalDay, toLocalDate } from "@/rules/dates";
import {
  evaluateDays,
  neededFinishers,
  type GroupDay,
  type GroupStreakState,
} from "@/rules/group-streak";
import type { YesterdaySummary } from "@/rules/group-yesterday";
import { generateInviteCode, normaliseInviteCode } from "@/rules/invite-code";
import { must, type Db } from "@/server/lesson-service";

type GroupRow = {
  id: string;
  time_zone: string;
  streak: number;
  paused: boolean;
  last_evaluated_date: string | null;
  created_at: string;
};

type MemberRow = { user_id: string; joined_at: string; left_at: string | null };

type ActivityRow = { user_id: string; completed_at: string; xp_earned: number };

const PAGE = 1000;

function stateOf(g: GroupRow): GroupStreakState {
  return { streak: g.streak, paused: g.paused, lastEvaluatedDate: g.last_evaluated_date };
}

async function loadGroup(db: Db, groupId: string): Promise<GroupRow> {
  return must(
    await db
      .from("groups")
      .select("id, time_zone, streak, paused, last_evaluated_date, created_at")
      .eq("id", groupId)
      .single<GroupRow>(),
  );
}

async function loadMembers(db: Db, groupId: string): Promise<MemberRow[]> {
  return must(
    await db
      .from("group_members")
      .select("user_id, joined_at, left_at")
      .eq("group_id", groupId)
      .returns<MemberRow[]>(),
  );
}

/**
 * Qualifying activity (lesson attempts and non-placement review sessions that were really
 * completed) by the given users with `completed_at` in [from, to).
 */
async function loadActivity(
  db: Db,
  userIds: string[],
  from: Date,
  to: Date,
): Promise<ActivityRow[]> {
  if (userIds.length === 0) return [];
  const sources = [
    { table: "lesson_attempts", excludePlacement: false },
    { table: "review_sessions", excludePlacement: true },
  ];
  const rows: ActivityRow[] = [];
  for (const { table, excludePlacement } of sources) {
    for (let offset = 0; ; offset += PAGE) {
      let query = db
        .from(table)
        .select("user_id, completed_at, xp_earned")
        .in("user_id", userIds)
        .not("completed_local_date", "is", null)
        .gte("completed_at", from.toISOString())
        .lt("completed_at", to.toISOString());
      if (excludePlacement) query = query.neq("kind", "placement");
      const page = must(
        await query.order("completed_at").order("id").range(offset, offset + PAGE - 1).returns<ActivityRow[]>(),
      );
      rows.push(...page);
      if (page.length < PAGE) break;
    }
  }
  return rows;
}

/** Distinct users eligible for the group day starting at `dayStart` (see Global Constraints). */
function rosterAt(members: MemberRow[], dayStart: Date): string[] {
  const t = dayStart.getTime();
  const ids = new Set<string>();
  for (const m of members) {
    if (new Date(m.joined_at).getTime() < t && (m.left_at === null || new Date(m.left_at).getTime() >= t)) {
      ids.add(m.user_id);
    }
  }
  return [...ids];
}

/**
 * Evaluates every not-yet-evaluated group day up to yesterday (group time zone) and persists the
 * result. Safe under concurrency: the write is conditional on `last_evaluated_date`, and a lost
 * race re-reads the stored state instead of overwriting it.
 */
export async function evaluateGroup(db: Db, groupId: string, now: Date): Promise<GroupStreakState> {
  const group = await loadGroup(db, groupId);
  const tz = group.time_zone;
  const today = toLocalDate(now, tz);
  const yesterday = addDays(today, -1);
  const first = group.last_evaluated_date
    ? addDays(group.last_evaluated_date, 1)
    : toLocalDate(new Date(group.created_at), tz);
  if (first > yesterday) return stateOf(group);

  const dates: string[] = [];
  for (let d = first; d <= yesterday; d = addDays(d, 1)) dates.push(d);
  // starts[i] is the start of dates[i]; starts[dates.length] is the end of the last day.
  const starts = [...dates, today].map((d) => startOfLocalDay(d, tz).getTime());

  const members = await loadMembers(db, groupId);
  const activity = await loadActivity(
    db,
    [...new Set(members.map((m) => m.user_id))],
    new Date(starts[0]),
    new Date(starts[dates.length]),
  );
  const activeByDay: Set<string>[] = dates.map(() => new Set());
  for (const a of activity) {
    const t = new Date(a.completed_at).getTime();
    const i = starts.findIndex((s, idx) => idx < dates.length && t >= s && t < starts[idx + 1]);
    if (i >= 0) activeByDay[i].add(a.user_id);
  }

  const days: GroupDay[] = dates.map((date, i) => {
    const roster = rosterAt(members, new Date(starts[i]));
    return {
      date,
      rosterSize: roster.length,
      finishers: roster.filter((u) => activeByDay[i].has(u)).length,
    };
  });

  const next = evaluateDays(stateOf(group), days);
  let update = db
    .from("groups")
    .update({
      streak: next.streak,
      paused: next.paused,
      last_evaluated_date: next.lastEvaluatedDate,
    })
    .eq("id", groupId);
  update =
    group.last_evaluated_date === null
      ? update.is("last_evaluated_date", null)
      : update.eq("last_evaluated_date", group.last_evaluated_date);
  const updated = must(await update.select("id"));
  if (updated.length > 0) return next;

  // Another request advanced the group first; return what it stored.
  return stateOf(await loadGroup(db, groupId));
}

export type TodayStatus = {
  date: string;
  /** ISO instant at which today's group day ends (midnight in the group time zone). */
  deadline: string;
  roster: { userId: string; username: string | null; finished: boolean; active: boolean }[];
  /** Every active member, with whether they have any qualifying activity in the group's day. */
  members: { userId: string; username: string | null; finishedToday: boolean; onRoster: boolean }[];
  needed: number;
  met: boolean;
};

/** Today's progress for the group: eligible roster, who has finished, and whether it is met. */
export async function todayStatus(db: Db, groupId: string, now: Date): Promise<TodayStatus> {
  const group = await loadGroup(db, groupId);
  const tz = group.time_zone;
  const date = toLocalDate(now, tz);
  const start = startOfLocalDay(date, tz);
  const end = startOfLocalDay(addDays(date, 1), tz);

  const members = await loadMembers(db, groupId);
  const rosterIds = rosterAt(members, start);
  const activeIds = new Set(members.filter((m) => m.left_at === null).map((m) => m.user_id));
  const memberIds = [...activeIds];
  const doneIds = new Set(
    (await loadActivity(db, [...new Set([...rosterIds, ...memberIds])], start, end)).map((a) => a.user_id),
  );
  const finishedIds = doneIds;
  const nameIds = [...new Set([...rosterIds, ...memberIds])];

  const profiles =
    nameIds.length === 0
      ? []
      : must(
          await db
            .from("profiles")
            .select("id, username")
            .in("id", nameIds)
            .returns<{ id: string; username: string | null }[]>(),
        );
  const names = new Map(profiles.map((p) => [p.id, p.username]));

  const roster = rosterIds.map((userId) => ({
    userId,
    username: names.get(userId) ?? null,
    finished: finishedIds.has(userId),
    active: activeIds.has(userId),
  }));
  const memberList = memberIds
    .map((userId) => ({
      userId,
      username: names.get(userId) ?? null,
      finishedToday: doneIds.has(userId),
      onRoster: rosterIds.includes(userId),
    }))
    .sort((a, b) => (a.username ?? "").localeCompare(b.username ?? ""));
  const needed = neededFinishers(roster.length);
  const met = roster.length > 0 && roster.filter((r) => r.finished).length >= needed;
  return { date, deadline: end.toISOString(), roster, members: memberList, needed, met };
}

/** Yesterday's roster / finishers / needed in the group's time zone, or null before the group's first day. */
export async function yesterdaySummary(db: Db, groupId: string, now: Date): Promise<YesterdaySummary | null> {
  const group = await loadGroup(db, groupId);
  const tz = group.time_zone;
  const yesterday = addDays(toLocalDate(now, tz), -1);
  if (yesterday < toLocalDate(new Date(group.created_at), tz)) return null;
  const start = startOfLocalDay(yesterday, tz);
  const end = startOfLocalDay(addDays(yesterday, 1), tz);
  const members = await loadMembers(db, groupId);
  const roster = rosterAt(members, start);
  const done = new Set((await loadActivity(db, roster, start, end)).map((a) => a.user_id));
  return {
    rosterSize: roster.length,
    finishers: roster.filter((u) => done.has(u)).length,
    needed: neededFinishers(roster.length),
  };
}

const MAX_CODE_TRIES = 5;

/** Creates a group in the creator's profile time zone; the creator becomes owner and first member. */
export async function createGroup(
  db: Db,
  userId: string,
  name: string,
): Promise<{ groupId: string; inviteCode: string }> {
  const trimmed = name.trim();
  if (trimmed.length < 1 || trimmed.length > 40) throw new Error("invalid_name");
  const profile = must(
    await db.from("profiles").select("time_zone").eq("id", userId).single<{ time_zone: string }>(),
  );

  for (let attempt = 0; attempt < MAX_CODE_TRIES; attempt++) {
    const inviteCode = generateInviteCode();
    const res = await db
      .from("groups")
      .insert({ name: trimmed, invite_code: inviteCode, owner_id: userId, time_zone: profile.time_zone })
      .select("id")
      .single<{ id: string }>();
    if (res.error) {
      if (res.error.code === "23505") continue; // invite code collision: try another
      throw new Error(res.error.message);
    }
    const groupId = res.data.id;
    const member = await db.from("group_members").insert({ group_id: groupId, user_id: userId });
    if (member.error) {
      await db.from("groups").delete().eq("id", groupId);
      throw new Error(member.error.message);
    }
    return { groupId, inviteCode };
  }
  throw new Error("invite_code_exhausted");
}

/** Joins the group with the given invite code. Throws invalid_code, group_full or already_member. */
export async function joinGroup(
  db: Db,
  userId: string,
  code: string,
): Promise<{ groupId: string; rejoined?: true }> {
  const normalised = normaliseInviteCode(code);
  if (!normalised) throw new Error("invalid_code");
  const found = must(
    await db.from("groups").select("id").eq("invite_code", normalised).maybeSingle<{ id: string }>(),
  );
  if (!found) throw new Error("invalid_code");
  const prior = must(
    await db
      .from("group_members")
      .select("user_id")
      .eq("group_id", found.id)
      .eq("user_id", userId)
      .not("left_at", "is", null)
      .limit(1)
      .returns<{ user_id: string }[]>(),
  );
  const result = must(await db.rpc("join_group", { p_group_id: found.id, p_user_id: userId })) as string;
  if (result === "ok") return prior.length > 0 ? { groupId: found.id, rejoined: true } : { groupId: found.id };
  if (result === "group_full" || result === "already_member") throw new Error(result);
  throw new Error("invalid_code");
}

async function isActiveMember(db: Db, userId: string, groupId: string): Promise<boolean> {
  const rows = must(
    await db
      .from("group_members")
      .select("user_id")
      .eq("group_id", groupId)
      .eq("user_id", userId)
      .is("left_at", null)
      .limit(1)
      .returns<{ user_id: string }[]>(),
  );
  return rows.length > 0;
}

/** Start of the current week (Monday 00:00 in `tz`) as an instant. */
function weekStartDate(now: Date, tz: string): string {
  const today = toLocalDate(now, tz);
  const [y, m, d] = today.split("-").map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  return addDays(today, -((weekday + 6) % 7));
}

function weekStart(now: Date, tz: string): Date {
  return startOfLocalDay(weekStartDate(now, tz), tz);
}

export type GroupView = {
  id: string;
  name: string;
  inviteCode: string;
  isOwner: boolean;
  timeZone: string;
  /** Stored streak, plus one when today is already met. */
  streak: number;
  paused: boolean;
  today: TodayStatus;
  /** What happened on the previous group day; null before the group's first day. */
  yesterday: YesterdaySummary | null;
  /** Stored (evaluated) streak, without today's bonus. */
  storedStreak: number;
  leaderboard: { userId: string; username: string | null; xp: number }[];
  /** Monday and Sunday (YYYY-MM-DD, group time zone) of the week the leaderboard covers. */
  week: { start: string; end: string };
  /** Members the viewer has already nudged today (one nudge per sender, recipient and day). */
  nudgedByMe: string[];
  /** Usernames of members who nudged the viewer today. */
  nudgedMe: string[];
};

/** Everything the group page shows, or `{ notMember: true }` (and nothing else) for outsiders. */
export async function getGroupView(
  db: Db,
  userId: string,
  groupId: string,
  now: Date,
): Promise<GroupView | { notMember: true }> {
  const exists = must(
    await db.from("groups").select("id").eq("id", groupId).maybeSingle<{ id: string }>(),
  );
  if (!exists || !(await isActiveMember(db, userId, groupId))) return { notMember: true };

  const state = await evaluateGroup(db, groupId, now);
  const group = must(
    await db
      .from("groups")
      .select("id, name, invite_code, owner_id, time_zone")
      .eq("id", groupId)
      .single<{ id: string; name: string; invite_code: string; owner_id: string | null; time_zone: string }>(),
  );
  const today = await todayStatus(db, groupId, now);

  const current = (await loadMembers(db, groupId)).filter((m) => m.left_at === null).map((m) => m.user_id);
  const memberIds = [...new Set(current)];
  const activity = await loadActivity(db, memberIds, weekStart(now, group.time_zone), now);
  const xp = new Map<string, number>(memberIds.map((id) => [id, 0]));
  for (const a of activity) xp.set(a.user_id, (xp.get(a.user_id) ?? 0) + a.xp_earned);
  const profiles = must(
    await db
      .from("profiles")
      .select("id, username")
      .in("id", memberIds)
      .returns<{ id: string; username: string | null }[]>(),
  );
  const names = new Map(profiles.map((p) => [p.id, p.username]));
  const leaderboard = memberIds
    .map((id) => ({ userId: id, username: names.get(id) ?? null, xp: xp.get(id) ?? 0 }))
    .sort((a, b) => b.xp - a.xp || (a.username ?? "").localeCompare(b.username ?? ""));

  const nudgeRows = must(
    await db
      .from("nudges")
      .select("from_user, to_user")
      .eq("group_id", groupId)
      .eq("group_date", today.date)
      .or(`from_user.eq.${userId},to_user.eq.${userId}`)
      .returns<{ from_user: string; to_user: string }[]>(),
  );
  const nudgedByMe = [...new Set(nudgeRows.filter((n) => n.from_user === userId).map((n) => n.to_user))];
  const nudgerIds = [...new Set(nudgeRows.filter((n) => n.to_user === userId).map((n) => n.from_user))];
  const nudgedMe = nudgerIds.map((id) => names.get(id) ?? "A groupmate");
  const weekFirst = weekStartDate(now, group.time_zone);

  return {
    id: group.id,
    name: group.name,
    inviteCode: group.invite_code,
    isOwner: group.owner_id === userId,
    timeZone: group.time_zone,
    streak: state.streak + (today.met ? 1 : 0),
    paused: state.paused,
    today,
    yesterday: await yesterdaySummary(db, groupId, now),
    storedStreak: state.streak,
    leaderboard,
    week: { start: weekFirst, end: addDays(weekFirst, 6) },
    nudgedByMe,
    nudgedMe,
  };
}

/** The user's current groups with displayed streak and today's progress. */
export async function listMyGroups(
  db: Db,
  userId: string,
  now: Date,
): Promise<{ id: string; name: string; streak: number; finishedToday: number; rosterSize: number }[]> {
  const memberships = must(
    await db
      .from("group_members")
      .select("group_id, joined_at")
      .eq("user_id", userId)
      .is("left_at", null)
      .order("joined_at")
      .returns<{ group_id: string; joined_at: string }[]>(),
  );
  const out = [];
  for (const { group_id } of memberships) {
    const state = await evaluateGroup(db, group_id, now);
    const today = await todayStatus(db, group_id, now);
    const group = must(
      await db.from("groups").select("name").eq("id", group_id).single<{ name: string }>(),
    );
    out.push({
      id: group_id,
      name: group.name,
      streak: state.streak + (today.met ? 1 : 0),
      finishedToday: today.roster.filter((r) => r.finished).length,
      rosterSize: today.roster.length,
    });
  }
  return out;
}

async function callLeave(
  db: Db,
  groupId: string,
  userId: string,
  now: Date,
  actorId: string | null = null,
): Promise<"left" | "deleted"> {
  const result = must(
    await db.rpc("leave_group", {
      p_group_id: groupId,
      p_user_id: userId,
      p_now: now.toISOString(),
      p_actor: actorId,
    }),
  ) as string;
  if (result === "left" || result === "deleted") return result;
  if (result === "not_owner" || result === "use_leave") throw new Error(result);
  throw new Error("not_member");
}

/** Leaves the group (ownership passes on / empty group is deleted atomically). Throws not_member. */
export async function leaveGroup(
  db: Db,
  userId: string,
  groupId: string,
  now: Date,
): Promise<{ result: "left" | "deleted" }> {
  return { result: await callLeave(db, groupId, userId, now) };
}

/** Owner removes another active member. Throws use_leave (self), not_owner or not_member. */
export async function removeMember(
  db: Db,
  ownerId: string,
  groupId: string,
  memberId: string,
  now: Date,
): Promise<void> {
  await callLeave(db, groupId, memberId, now, ownerId);
}

/** Whether the user has any qualifying activity on the group's current day (group time zone). */
async function activeToday(db: Db, userId: string, tz: string, now: Date): Promise<boolean> {
  const date = toLocalDate(now, tz);
  const start = startOfLocalDay(date, tz);
  const end = startOfLocalDay(addDays(date, 1), tz);
  return (await loadActivity(db, [userId], start, end)).length > 0;
}

/**
 * Nudges a groupmate who has not finished today. Throws cannot_nudge_self, not_member,
 * already_finished or already_nudged (once per sender, recipient and group day).
 */
export async function nudge(
  db: Db,
  fromUser: string,
  groupId: string,
  toUser: string,
  now: Date,
): Promise<void> {
  if (fromUser === toUser) throw new Error("cannot_nudge_self");
  const exists = must(
    await db.from("groups").select("id").eq("id", groupId).maybeSingle<{ id: string }>(),
  );
  if (!exists || !(await isActiveMember(db, fromUser, groupId)) || !(await isActiveMember(db, toUser, groupId))) {
    throw new Error("not_member");
  }
  const group = await loadGroup(db, groupId);
  if (await activeToday(db, toUser, group.time_zone, now)) throw new Error("already_finished");
  const res = await db.from("nudges").insert({
    group_id: groupId,
    from_user: fromUser,
    to_user: toUser,
    group_date: toLocalDate(now, group.time_zone),
  });
  if (res.error) {
    if (res.error.code === "23505") throw new Error("already_nudged");
    throw new Error(res.error.message);
  }
}

/**
 * Nudges addressed to the user on each of their groups' current day, while the user has not yet
 * finished anything today. One entry per (group, sender).
 */
export async function pendingNudges(
  db: Db,
  userId: string,
  now: Date,
): Promise<{ groupId: string; groupName: string; fromUsername: string }[]> {
  const memberships = must(
    await db
      .from("group_members")
      .select("group_id")
      .eq("user_id", userId)
      .is("left_at", null)
      .returns<{ group_id: string }[]>(),
  );
  const out: { groupId: string; groupName: string; fromUsername: string }[] = [];
  for (const groupId of new Set(memberships.map((m) => m.group_id))) {
    const group = must(
      await db
        .from("groups")
        .select("name, time_zone")
        .eq("id", groupId)
        .single<{ name: string; time_zone: string }>(),
    );
    const date = toLocalDate(now, group.time_zone);
    const nudges = must(
      await db
        .from("nudges")
        .select("from_user")
        .eq("group_id", groupId)
        .eq("to_user", userId)
        .eq("group_date", date)
        .order("created_at")
        .returns<{ from_user: string }[]>(),
    );
    if (nudges.length === 0) continue;
    if (await activeToday(db, userId, group.time_zone, now)) continue;
    const senders = [...new Set(nudges.map((n) => n.from_user))];
    const profiles = must(
      await db
        .from("profiles")
        .select("id, username")
        .in("id", senders)
        .returns<{ id: string; username: string | null }[]>(),
    );
    const names = new Map(profiles.map((p) => [p.id, p.username]));
    for (const s of senders) {
      out.push({ groupId, groupName: group.name, fromUsername: names.get(s) ?? "A groupmate" });
    }
  }
  return out;
}
