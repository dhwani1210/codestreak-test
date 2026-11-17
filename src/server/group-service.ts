import { addDays, startOfLocalDay, toLocalDate } from "@/rules/dates";
import {
  evaluateDays,
  neededFinishers,
  type GroupDay,
  type GroupStreakState,
} from "@/rules/group-streak";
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

type ActivityRow = { user_id: string; completed_at: string };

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
        .select("user_id, completed_at")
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
  roster: { userId: string; username: string | null; finished: boolean }[];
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
  const finishedIds = new Set((await loadActivity(db, rosterIds, start, end)).map((a) => a.user_id));

  const profiles =
    rosterIds.length === 0
      ? []
      : must(
          await db
            .from("profiles")
            .select("id, username")
            .in("id", rosterIds)
            .returns<{ id: string; username: string | null }[]>(),
        );
  const names = new Map(profiles.map((p) => [p.id, p.username]));

  const roster = rosterIds.map((userId) => ({
    userId,
    username: names.get(userId) ?? null,
    finished: finishedIds.has(userId),
  }));
  const needed = neededFinishers(roster.length);
  const met = roster.length > 0 && roster.filter((r) => r.finished).length >= needed;
  return { date, deadline: end.toISOString(), roster, needed, met };
}
