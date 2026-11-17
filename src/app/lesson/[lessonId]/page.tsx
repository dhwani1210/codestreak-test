import { Suspense } from "react";
import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { startLesson, type LessonSession } from "@/server/lesson-service";
import { LessonPlayer } from "./LessonPlayer";

async function Body({ params }: { params: Promise<{ lessonId: string }> }) {
  const { lessonId } = await params;
  const user = await requireUser();
  let session: LessonSession | null = null;
  try {
    session = await startLesson(createAdminSupabase(), user.id, lessonId);
  } catch {
    session = null;
  }
  if (!session) {
    return (
      <>
        <h1>This lesson is locked</h1>
        <p className="auth-note">Finish the earlier lessons to unlock it.</p>
        <Link href="/learn" className="auth-btn btn-link">
          Back to path
        </Link>
      </>
    );
  }
  return <LessonPlayer session={session} />;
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
