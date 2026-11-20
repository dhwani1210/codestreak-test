import { Suspense } from "react";
import { requireUser } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { listMyGroups } from "@/server/group-service";
import { GroupCard } from "@/components/GroupCard";
import { CreateGroupForm, JoinGroupForm } from "@/components/GroupForms";
import { AppShell, AppShellLoading, loadHudStats } from "@/components/AppShell";
import { Bugsy } from "@/components/Bugsy";
import { GROUP_STREAK_RULE } from "@/lib/group-copy";

async function Body({ searchParams }: { searchParams: Promise<{ left?: string | string[]; gone?: string | string[] }> }) {
  const sp = await searchParams;
  const left = sp.left === "1";
  const gone = sp.gone === "1";
  const user = await requireUser();
  const now = new Date();
  const [groups, stats] = await Promise.all([
    listMyGroups(createAdminSupabase(), user.id, now),
    loadHudStats(createAdminSupabase(), user.id, now),
  ]);
  return (
    <AppShell active="groups" stats={stats}>
      <h1>Study groups</h1>
      {left && (
        <p role="status" className="card" data-testid="left-note">
          You left the group.{" "}
          {gone ? "The group had no other members, so it was deleted." : "You can rejoin with the invite code."}
        </p>
      )}
      <section aria-labelledby="mine-h" className="section-block">
        <h2 id="mine-h">Your groups</h2>
        {groups.length === 0 ? (
          <div className="empty">
            <Bugsy size={72} />
            <div className="empty-body">
              <p className="empty-title">You&apos;re not in any group yet.</p>
              <p className="auth-note">Study groups keep each other going: up to 5 people share a streak.</p>
              <p className="auth-note">{GROUP_STREAK_RULE}</p>
              <a href="#create-h" className="auth-btn auth-btn-secondary btn-link btn-sm">
                Create one below
              </a>
            </div>
          </div>
        ) : (
          <ul className="team-list">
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
    </AppShell>
  );
}

export default function GroupsPage({
  searchParams,
}: {
  searchParams: Promise<{ left?: string | string[]; gone?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<AppShellLoading />}>
      <Body searchParams={searchParams} />
    </Suspense>
  );
}
