"use server";

import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { createGroup, joinGroup } from "@/server/group-service";

export type GroupActionResult =
  | { ok: true; groupId: string }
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
    const { groupId } = await joinGroup(createAdminSupabase(), user.id, parsed.data);
    return { ok: true, groupId };
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message === "invalid_code" || message === "group_full" || message === "already_member") {
      return { ok: false, error: message };
    }
    console.error("joinGroup failed", err);
    return { ok: false, error: "failed" };
  }
}
