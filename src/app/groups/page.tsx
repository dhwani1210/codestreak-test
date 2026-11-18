import { Suspense } from "react";
import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { listMyGroups } from "@/server/group-service";
import { GroupCard } from "@/components/GroupCard";
import { CreateGroupForm, JoinGroupForm } from "@/components/GroupForms";

async function Body({ searchParams }: { searchParams: Promise<{ left?: string | string[]; gone?: string | string[] }> }) {
  const sp = await searchParams;
  const left = sp.left === "1";
  const gone = sp.gone === "1";
  const user = await requireUser();
  const groups = await listMyGroups(createAdminSupabase(), user.id, new Date());
  return (
    <>
      <Link href="/learn" className="back-link">
        Back to lessons
      </Link>
      <h1>Study groups</h1>
      {left && (
        <p role="status" className="card" data-testid="left-note">
          You left the group.{" "}
          {gone ? "The group had no other members, so it was deleted." : "You can rejoin with the invite code."}
        </p>
      )}
      <section aria-labelledby="mine-h" className="section-block section-block-first">
        <h2 id="mine-h">Your groups</h2>
        {groups.length === 0 ? (
          <>
            <p className="auth-note">You&apos;re not in any group yet.</p>
            <p className="auth-note">
              Study groups keep each other going: up to 5 people share a streak that grows when
              everyone but one finishes a lesson that day.
            </p>
          </>
        ) : (
          <ul className="group-list">
            {groups.map((g) => (
              <li key={g.id}>
                <GroupCard {...g} />
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="create-h" className="section-block">
        <h2 id="create-h">Create a group</h2>
        <CreateGroupForm />
      </section>
      <section aria-labelledby="join-h" className="section-block">
        <h2 id="join-h">Join with a code</h2>
        <JoinGroupForm />
      </section>
    </>
  );
}

export default function GroupsPage({
  searchParams,
}: {
  searchParams: Promise<{ left?: string | string[]; gone?: string | string[] }>;
}) {
  return (
    <main className="page-main">
      <Suspense fallback={<p className="auth-note">Loading…</p>}>
        <Body searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
