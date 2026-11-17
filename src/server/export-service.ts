import type { SupabaseClient } from "@supabase/supabase-js";

function must<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return (r.data ?? []) as T;
}

type Row = Record<string, unknown>;

const PAGE = 1000;

/** Reads every row: PostgREST caps a single response (max_rows), so page with an ordered range. */
async function fetchAll<T = Row>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const rows = must(await page(from, from + PAGE - 1)) as T[];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

function stripJoin(rows: Row[], key: string): Row[] {
  return rows.map((r) => {
    const rest = { ...r };
    delete rest[key];
    return rest;
  });
}

/**
 * Everything the user owns, and nothing about anyone else: no other members'
 * rows or ids (nudge counterparts appear by username only), no answer keys or
 * explanations (questions are limited to id + prompt, for ones the user touched).
 */
export async function exportUserData(db: SupabaseClient, userId: string, email: string | null = null) {
  const profileRes = await db
    .from("profiles")
    .select(
      "id, username, time_zone, xp_total, current_streak, longest_streak, last_completed_date, streak_freezes, unlocked_level, placed_at, course_completed_at, created_at",
    )
    .eq("id", userId)
    .maybeSingle<Row>();
  if (profileRes.error) throw new Error(profileRes.error.message);
  const profile = profileRes.data ? { ...profileRes.data, email } : null;

  const attempts = await fetchAll((f, t) =>
    db.from("lesson_attempts").select("*").eq("user_id", userId).order("id").range(f, t),
  );
  const attemptAnswers = stripJoin(
    await fetchAll((f, t) =>
      db
        .from("attempt_answers")
        .select("*, lesson_attempts!inner(user_id)")
        .eq("lesson_attempts.user_id", userId)
        .order("attempt_id")
        .order("question_id")
        .range(f, t),
    ),
    "lesson_attempts",
  );

  const sessions = await fetchAll((f, t) =>
    db.from("review_sessions").select("*").eq("user_id", userId).order("id").range(f, t),
  );
  const reviewAnswers = stripJoin(
    await fetchAll((f, t) =>
      db
        .from("review_answers")
        .select("*, review_sessions!inner(user_id)")
        .eq("review_sessions.user_id", userId)
        .order("session_id")
        .order("question_id")
        .range(f, t),
    ),
    "review_sessions",
  );

  const mistakes = await fetchAll((f, t) =>
    db.from("mistakes").select("*").eq("user_id", userId).order("question_id").range(f, t),
  );

  const memberships = (await fetchAll((f, t) =>
    db
      .from("group_members")
      .select("group_id, joined_at, left_at, groups(name)")
      .eq("user_id", userId)
      .order("group_id")
      .order("joined_at")
      .range(f, t),
  )) as unknown as {
    group_id: string;
    joined_at: string;
    left_at: string | null;
    groups: { name: string } | { name: string }[] | null;
  }[];
  const groups = memberships.map((m) => {
    const g = Array.isArray(m.groups) ? m.groups[0] : m.groups;
    return {
      group_id: m.group_id,
      name: g?.name ?? null,
      joined_at: m.joined_at,
      left_at: m.left_at,
    };
  });

  const nudgeOrder = ["group_id", "from_user", "to_user", "group_date"] as const;
  const sentRows = await fetchAll((f, t) => {
    let q = db.from("nudges").select("*").eq("from_user", userId);
    for (const c of nudgeOrder) q = q.order(c);
    return q.range(f, t);
  });
  const receivedRows = await fetchAll((f, t) => {
    let q = db.from("nudges").select("*").eq("to_user", userId);
    for (const c of nudgeOrder) q = q.order(c);
    return q.range(f, t);
  });
  const counterpartIds = [
    ...new Set([
      ...sentRows.map((n) => n.to_user as string),
      ...receivedRows.map((n) => n.from_user as string),
    ]),
  ].filter((id) => id !== userId);
  const names = new Map<string, string | null>();
  for (let i = 0; i < counterpartIds.length; i += 100) {
    for (const p of must(
      await db.from("profiles").select("id, username").in("id", counterpartIds.slice(i, i + 100)),
    ) as { id: string; username: string | null }[])
      names.set(p.id, p.username);
  }
  const base = (n: Row) => ({
    group_id: n.group_id,
    group_date: n.group_date,
    created_at: n.created_at,
  });
  const nudgesSent = sentRows.map((n) => ({
    ...base(n),
    to_username: names.get(n.to_user as string) ?? null,
  }));
  const nudgesReceived = receivedRows.map((n) => ({
    ...base(n),
    from_username: names.get(n.from_user as string) ?? null,
  }));

  const questionIds = [
    ...new Set([
      ...attemptAnswers.map((a) => a.question_id as string),
      ...reviewAnswers.map((a) => a.question_id as string),
      ...mistakes.map((m) => m.question_id as string),
    ]),
  ];
  const questions: Row[] = [];
  for (let i = 0; i < questionIds.length; i += 100) {
    questions.push(
      ...(must(
        await db.from("questions").select("id, prompt").in("id", questionIds.slice(i, i + 100)).order("id"),
      ) as Row[]),
    );
  }

  return {
    exported_at: new Date().toISOString(),
    profile,
    lesson_attempts: attempts,
    attempt_answers: attemptAnswers,
    review_sessions: sessions,
    review_answers: reviewAnswers,
    mistakes,
    group_memberships: groups,
    nudges_sent: nudgesSent,
    nudges_received: nudgesReceived,
    questions,
  };
}
