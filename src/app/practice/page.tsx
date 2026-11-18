import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { getLearningPath } from "@/server/lesson-service";
import { ReviewSessionFlow } from "@/components/ReviewSessionFlow";
import { Bugsy } from "@/components/Bugsy";

async function Body() {
  const user = await requireUser();
  const path = await getLearningPath(createAdminSupabase(), user.id, new Date());
  if (!path.placed) redirect("/learn");
  if (path.practiceDoneToday || !path.practiceAvailable) {
    return (
      <section className="card empty-card">
        <Bugsy size={80} />
        <h1>Practice</h1>
        <p role="status">
          {path.practiceDoneToday
            ? "Practice done for today — come back tomorrow"
            : "Practice opens once you've finished the lessons at your level"}
        </p>
        <Link href="/learn" className="auth-btn btn-link">
          Back to lessons
        </Link>
      </section>
    );
  }
  return <ReviewSessionFlow kind="practice" />;
}

export default function PracticePage() {
  return (
    <main className="page-main">
      <Suspense fallback={<p className="auth-note">Loading…</p>}>
        <Body />
      </Suspense>
    </main>
  );
}
