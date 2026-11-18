import { Suspense } from "react";
import Link from "next/link";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { atRiskLine, yesterdayMessage } from "@/rules/group-yesterday";
import { WelcomeBack } from "@/components/WelcomeBack";
import { getGroupView } from "@/server/group-service";
import { CopyCode } from "@/components/CopyCode";
import { GroupRoster } from "@/components/GroupRoster";
import { Leaderboard } from "@/components/Leaderboard";
import { GroupManage } from "@/components/GroupManage";
import { JoinGroupForm } from "@/components/GroupForms";
import { AppShell, AppShellLoading, loadHudStats, type HudStats } from "@/components/AppShell";
import { Bugsy } from "@/components/Bugsy";

async function Body({
  params,
  searchParams,
}: {
  params: Promise<{ groupId: string }>;
  searchParams: Promise<{ welcome?: string }>;
}) {
  const { groupId } = await params;
  const { welcome } = await searchParams;
  const user = await requireUser();
  const now = new Date();
  const [view, stats]: [Awaited<ReturnType<typeof getGroupView>>, HudStats] = await Promise.all([
    z.string().uuid().safeParse(groupId).success
      ? getGroupView(createAdminSupabase(), user.id, groupId, now)
      : Promise.resolve({ notMember: true as const }),
    loadHudStats(createAdminSupabase(), user.id, now),
  ]);

  if ("notMember" in view) {
    return (
      <AppShell active="groups" stats={stats}>
        <div className="empty empty-center">
          <Bugsy size={80} />
          <div className="empty-body">
            <h1>You&apos;re not in this group</h1>
            <p className="auth-note">Enter an invite code to join.</p>
          </div>
        </div>
        <JoinGroupForm />
        <Link href="/groups" className="back-link">
          Back to your groups
        </Link>
      </AppShell>
    );
  }

  const deadline = new Intl.DateTimeFormat("en-GB", {
    timeZone: view.timeZone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(view.today.deadline));
  const finishers = view.today.roster.filter((r) => r.finished).length;
  const risk = atRiskLine(view.paused, finishers, view.today.needed, view.today.roster.length);
  const yday = yesterdayMessage(view.yesterday, { streak: view.storedStreak, paused: view.paused });
  return (
    <AppShell active="groups" stats={stats}>
      {welcome === "back" && <WelcomeBack />}
      <Link href="/groups" className="back-link">
        All groups
      </Link>
      <div className="team-banner">
        <p className="team-kicker" aria-hidden="true">
          Team
        </p>
        <h1 className="group-name">{view.name}</h1>
        <section className="team-streak" aria-labelledby="streak-h">
          <h2 id="streak-h" className="team-flame">
            <span className="team-flame-icon" aria-hidden="true">
              🔥
            </span>
            <span className="team-flame-num" aria-hidden="true">
              {view.streak}
            </span>
            <span className="team-flame-label" aria-hidden="true">
              day group streak
            </span>
            <span className="sr-only">Group streak: {view.streak}</span>
          </h2>
          {risk && (
            <p role="status" className="team-risk">
              {risk}
            </p>
          )}
          {yday && (
            <p className="team-note" data-testid="yesterday">
              {yday}
            </p>
          )}
          <p className="team-note">
            Today ends {deadline} ({view.timeZone})
          </p>
        </section>
        <CopyCode code={view.inviteCode} />
      </div>
      <GroupRoster today={view.today} groupId={view.id} currentUserId={user.id}
        nudgedByMe={view.nudgedByMe}
        nudgedMe={view.nudgedMe}
      />
      <Leaderboard rows={view.leaderboard} week={view.week} />
      <GroupManage
        groupId={view.id}
        isOwner={view.isOwner}
        currentUserId={user.id}
        members={view.leaderboard.map((r) => ({ userId: r.userId, username: r.username }))}
      />
    </AppShell>
  );
}

export default function GroupPage({
  params,
  searchParams,
}: {
  params: Promise<{ groupId: string }>;
  searchParams: Promise<{ welcome?: string }>;
}) {
  return (
    <Suspense fallback={<AppShellLoading />}>
      <Body params={params} searchParams={searchParams} />
    </Suspense>
  );
}
