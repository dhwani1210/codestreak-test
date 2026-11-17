import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { getProfile, loadCourseOrder } from "@/server/lesson-service";
import { getPlacementResult } from "@/server/session-service";
import { PlacementFlow } from "@/components/PlacementFlow";

async function Body() {
  const user = await requireUser();
  const db = createAdminSupabase();
  const profile = await getProfile(db, user.id);
  if (profile.placed_at) redirect("/learn");
  const [finished, course] = await Promise.all([
    getPlacementResult(db, user.id),
    loadCourseOrder(db),
  ]);
  const levels = course.map((l) => ({ number: l.number, title: l.title }));
  return <PlacementFlow levels={levels} finished={finished} />;
}

export default function PlacementPage() {
  return (
    <main className="page-main">
      <Suspense fallback={<p className="auth-note">Loading…</p>}>
        <Body />
      </Suspense>
    </main>
  );
}
