import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { startLesson, type LessonSession } from "@/server/lesson-service";
import { LessonPlayer } from "./LessonPlayer";
import { Bugsy } from "@/components/Bugsy";
import { Icon } from "@/components/Icon";

type LoadResult =
  | { ok: true; session: LessonSession }
  | { ok: false; reason: "locked" | "not_found" | "error" };

async function load(userId: string, lessonId: string): Promise<LoadResult> {
  try {
    return { ok: true, session: await startLesson(createAdminSupabase(), userId, lessonId) };
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message === "lesson_locked") return { ok: false, reason: "locked" };
    if (message === "lesson_not_found") return { ok: false, reason: "not_found" };
    console.error("startLesson failed", err);
    return { ok: false, reason: "error" };
  }
}

async function Body({ params }: { params: Promise<{ lessonId: string }> }) {
  const { lessonId } = await params;
  const user = await requireUser();
  const result = await load(user.id, lessonId);
  if (result.ok) return <LessonPlayer session={result.session} />;
  if (result.reason === "not_found") notFound();
  const locked = result.reason === "locked";
  return (
    <section className="card empty-card">
      <Bugsy size={80} />
      <h1 className={locked ? "title-with-icon" : undefined}>
        {locked && <Icon name="lock" size={28} />}
        {locked ? "This lesson is locked" : "Something went wrong — try again"}
      </h1>
      <p className="auth-note">
        {locked
          ? "Finish the earlier lessons to unlock it."
          : "We couldn't load this lesson. Go back to your path and try again."}
      </p>
      <Link href="/learn" className="auth-btn btn-link">
        Back to path
      </Link>
    </section>
  );
}

export default function LessonPage({ params }: { params: Promise<{ lessonId: string }> }) {
  return (
    <main className="page-main">
      <Suspense fallback={<p className="auth-note">Loading…</p>}>
        <Body params={params} />
      </Suspense>
    </main>
  );
}
