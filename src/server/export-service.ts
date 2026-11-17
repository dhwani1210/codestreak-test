import type { SupabaseClient } from "@supabase/supabase-js";

function must<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return (r.data ?? []) as T;
}

type Row = Record<string, unknown>;

/**
 * Everything the user owns, and nothing about anyone else: no other members'
 * rows or ids (nudge counterparts appear by username only), no answer keys or
 * explanations (questions are limited to id + prompt, for ones the user touched).
 */
export async function exportUserData(db: SupabaseClient, userId: string) {
  const profile = must(
    await db
      .from("profiles")
      .select(
        "id, username, time_zone, xp_total, current_streak, longest_streak, last_completed_date, created_at",
      )
      .eq("id", userId)
      .maybeSingle(),
  ) as Row | never[];

  const attempts = must(
    await db.from("lesson_attempts").select("*").eq("user_id", userId).order("started_at"),
  ) as Row[];
  const attemptIds = attempts.map((a) => a.id as string);
  const attemptAnswers = attemptIds.length
    ? (must(await db.from("attempt_answers").select("*").in("attempt_id", attemptIds)) as Row[])
    : [];

  const sessions = must(
    await db.from("review_sessions").select("*").eq("user_id", userId).order("started_at"),
  ) as Row[];
  const sessionIds = sessions.map((s) => s.id as string);
  const reviewAnswers = sessionIds.length
    ? (must(await db.from("review_answers").select("*").in("session_id", sessionIds)) as Row[])
    : [];

  const mistakes = must(await db.from("mistakes").select("*").eq("user_id", userId)) as Row[];

  const memberships = must(
    await db
      .from("group_members")
      .select("group_id, joined_at, left_at, groups(name)")
      .eq("user_id", userId)
      .order("joined_at"),
  ) as unknown as {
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

  const sentRows = must(await db.from("nudges").select("*").eq("from_user", userId)) as Row[];
  const receivedRows = must(await db.from("nudges").select("*").eq("to_user", userId)) as Row[];
  const counterpartIds = [
    ...new Set([
      ...sentRows.map((n) => n.to_user as string),
      ...receivedRows.map((n) => n.from_user as string),
    ]),
  ].filter((id) => id !== userId);
  const names = new Map<string, string | null>();
  if (counterpartIds.length) {
    for (const p of must(
      await db.from("profiles").select("id, username").in("id", counterpartIds),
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
  const questions = questionIds.length
    ? (must(await db.from("questions").select("id, prompt").in("id", questionIds)) as Row[])
    : [];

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
