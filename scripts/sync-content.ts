import { createClient } from "@supabase/supabase-js";
import { loadCourse } from "../src/content/load";
import { syncCourse } from "../src/content/sync";

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env var ${name}`);
  return v;
}

async function main() {
  const loaded = await loadCourse();
  const db = createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  await syncCourse(db, loaded);
  const questions = [...loaded.lessons.values()].reduce((n, l) => n + l.questions.length, 0);
  console.log(`Synced ${questions} questions`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
