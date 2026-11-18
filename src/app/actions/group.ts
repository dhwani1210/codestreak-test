"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { createGroup, joinGroup, leaveGroup, nudge, removeMember } from "@/server/group-service";

export type LeaveActionResult = { ok: false; error: "invalid" | "not_member" | "failed" };
export type RemoveActionResult =
  | { ok: true }
  | { ok: false; error: "invalid" | "not_owner" | "use_leave" | "not_member" | "failed" };

const idSchema = z.string().uuid();

/** Leaves the group and redirects to /groups; returns a result object only on failure. */
export async function leaveGroupAction(groupId: string): Promise<LeaveActionResult> {
  const user = await requireUser();
  const parsed = idSchema.safeParse(groupId);
  if (!parsed.success) return { ok: false, error: "invalid" };
  let query = "";
  try {
    const db = createAdminSupabase();
    const row = await db.from("groups").select("name").eq("id", parsed.data).maybeSingle<{ name: string }>();
    const { result } = await leaveGroup(db, user.id, parsed.data, new Date());
    if (row.data) {
      query = `?left=${encodeURIComponent(row.data.name)}${result === "deleted" ? "&gone=1" : ""}`;
    }
  } catch (err) {
    if (err instanceof Error && err.message === "not_member") return { ok: false, error: "not_member" };
    console.error("leaveGroup failed", err);
    return { ok: false, error: "failed" };
  }
  redirect(`/groups${query}`);
}

export async function removeMemberAction(groupId: string, memberId: string): Promise<RemoveActionResult> {
  const user = await requireUser();
  const g = idSchema.safeParse(groupId);
  const m = idSchema.safeParse(memberId);
  if (!g.success || !m.success) return { ok: false, error: "invalid" };
  try {
    await removeMember(createAdminSupabase(), user.id, g.data, m.data, new Date());
    revalidatePath(`/groups/${g.data}`);
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message === "not_owner" || message === "use_leave" || message === "not_member") {
      return { ok: false, error: message };
    }
    console.error("removeMember failed", err);
    return { ok: false, error: "failed" };
  }
}

export type NudgeActionResult =
  | { ok: true }
  | {
      ok: false;
      error: "invalid" | "cannot_nudge_self" | "not_member" | "already_finished" | "already_nudged" | "failed";
    };

export async function nudgeAction(groupId: string, toUserId: string): Promise<NudgeActionResult> {
  const user = await requireUser();
  const g = idSchema.safeParse(groupId);
  const t = idSchema.safeParse(toUserId);
  if (!g.success || !t.success) return { ok: false, error: "invalid" };
  try {
    await nudge(createAdminSupabase(), user.id, g.data, t.data, new Date());
    revalidatePath(`/groups/${g.data}`);
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (
      message === "cannot_nudge_self" ||
      message === "not_member" ||
      message === "already_finished" ||
      message === "already_nudged"
    ) {
      return { ok: false, error: message };
    }
    console.error("nudge failed", err);
    return { ok: false, error: "failed" };
  }
}

export type GroupActionResult =
  | { ok: true; groupId: string; rejoined?: boolean }
  | { ok: false; error: "invalid_name" | "invalid_code" | "group_full" | "already_member" | "failed" };

const nameSchema = z.string().trim().min(1).max(40);
const codeSchema = z.string().max(64);

export async function createGroupAction(name: string): Promise<GroupActionResult> {
  const user = await requireUser();
  const parsed = nameSchema.safeParse(name);
  if (!parsed.success) return { ok: false, error: "invalid_name" };
  try {
    const { groupId } = await createGroup(createAdminSupabase(), user.id, parsed.data);
    return { ok: true, groupId };
  } catch (err) {
    console.error("createGroup failed", err);
    return { ok: false, error: "failed" };
  }
}

export async function joinGroupAction(code: string): Promise<GroupActionResult> {
  const user = await requireUser();
  const parsed = codeSchema.safeParse(code);
  if (!parsed.success) return { ok: false, error: "invalid_code" };
  try {
    const { groupId, rejoined } = await joinGroup(createAdminSupabase(), user.id, parsed.data);
    return { ok: true, groupId, rejoined };
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message === "invalid_code" || message === "group_full" || message === "already_member") {
      return { ok: false, error: message };
    }
    console.error("joinGroup failed", err);
    return { ok: false, error: "failed" };
  }
}
