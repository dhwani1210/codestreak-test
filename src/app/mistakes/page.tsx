import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { getLearningPath } from "@/server/lesson-service";
import { ReviewSessionFlow } from "@/components/ReviewSessionFlow";

async function Body() {
  const user = await requireUser();
  const path = await getLearningPath(createAdminSupabase(), user.id, new Date());
  if (!path.placed || path.mistakesCount === 0) redirect("/learn");
  return <ReviewSessionFlow kind="mistakes" />;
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
