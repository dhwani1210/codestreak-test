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
  if (path.mistakesCount === 0) {
    return (
      <section className="card empty-card">
        <Bugsy size={80} mood="cheer" />
        <h1>Mistakes</h1>
        <p className="auth-note">Questions you got wrong come back here. Get them right to clear them.</p>
        <p role="status">No mistakes to review — nice work.</p>
        <Link href="/learn" className="auth-btn btn-link">
          Back to lessons
        </Link>
      </section>
    );
  }
  return (
    <>
      <p className="auth-note">Questions you got wrong come back here. Get them right to clear them.</p>
      <ReviewSessionFlow kind="mistakes" />
    </>
  );
}

export default function MistakesPage() {
  return (
    <main className="page-main">
      <Suspense fallback={<p className="auth-note">Loading…</p>}>
        <Body />
      </Suspense>
    </main>
  );
}
