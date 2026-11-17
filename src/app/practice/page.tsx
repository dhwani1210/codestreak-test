import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { getLearningPath } from "@/server/lesson-service";
import { ReviewSessionFlow } from "@/components/ReviewSessionFlow";

async function Body() {
  const user = await requireUser();
  const path = await getLearningPath(createAdminSupabase(), user.id, new Date());
  if (!path.placed || !path.practiceAvailable) redirect("/learn");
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
