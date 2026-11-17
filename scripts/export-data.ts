import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { backupAllowed } from "./backup-guard";

const TABLES = [
  "profiles",
  "levels",
  "units",
  "lessons",
  "questions",
  "question_keys",
  "lesson_attempts",
  "attempt_answers",
  "review_sessions",
  "review_answers",
  "mistakes",
  "groups",
  "group_members",
  "nudges",
];
const PAGE = 1000;

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const verdict = backupAllowed(url, process.argv.slice(2));
  if (!verdict.ok) {
    console.error(verdict.reason);
    process.exit(1);
  }
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Missing env var SUPABASE_SERVICE_ROLE_KEY");
  const db = createClient(url!, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const dir = path.join(process.cwd(), "backups", new Date().toISOString().replace(/:/g, "-"));
  const write = (name: string, rows: unknown[]) => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(rows, null, 2));
    console.log(`${name}: ${rows.length} rows`);
  };

  for (const t of TABLES) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += PAGE) {
      const r = await db
        .from(t)
        .select("*")
        .range(from, from + PAGE - 1);
      if (r.error) throw new Error(`${t}: ${r.error.message}`);
      rows.push(...r.data);
      if (r.data.length < PAGE) break;
    }
    write(t, rows);
  }
  const users: unknown[] = [];
  for (let p = 1; ; p++) {
    const r = await db.auth.admin.listUsers({ page: p, perPage: PAGE });
    if (r.error) throw new Error(`auth users: ${r.error.message}`);
    users.push(...r.data.users.map((u) => ({ id: u.id, email: u.email, created_at: u.created_at })));
    if (r.data.users.length < PAGE) break;
  }
  write("auth_users", users);
  console.log(`Backup written to ${dir}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
