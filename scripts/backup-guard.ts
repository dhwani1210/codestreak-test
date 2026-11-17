export const DEV_PROJECT_REF = "pvafsryaqqflqpaefbom";

/** Pure safety check for the owner backup script. */
export function backupAllowed(
  url: string | undefined,
  args: readonly string[],
): { ok: true } | { ok: false; reason: string } {
  if (!url) return { ok: false, reason: "NEXT_PUBLIC_SUPABASE_URL is not set." };
  if (url.includes(DEV_PROJECT_REF) || args.includes("--allow-any-project")) return { ok: true };
  return {
    ok: false,
    reason:
      "Refusing to back up a project other than the dev project. Pass --allow-any-project to override.",
  };
}
