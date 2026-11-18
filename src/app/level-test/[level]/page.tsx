import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { getLearningPath } from "@/server/lesson-service";
import { LevelTestFlow } from "@/components/LevelTestFlow";

async function Body({ params }: { params: Promise<{ level: string }> }) {
  const { level: raw } = await params;
  const level = /^\d{1,3}$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isInteger(level) || level < 1) notFound();
  const user = await requireUser();
  const path = await getLearningPath(createAdminSupabase(), user.id, new Date());
  if (path.placed && level > 1 && path.openLevels.includes(level)) {
    return (
      <>
        <h1>Level {level} test</h1>
        <p role="status">Level {level} is already open — you don&apos;t need this test.</p>
        <Link href="/learn" className="auth-btn btn-link">
          Back to your lessons
        </Link>
      </>
    );
  }
  if (!path.placed || path.levelTestLevel !== level) redirect("/learn");
  return <LevelTestFlow level={level} total={path.levelTestQuestionCount ?? 0} />;
}

export default function LevelTestPage({ params }: { params: Promise<{ level: string }> }) {
  return (
    <main className="page-main">
      <Suspense fallback={<p className="auth-note">Loading…</p>}>
        <Body params={params} />
      </Suspense>
    </main>
  );
}
