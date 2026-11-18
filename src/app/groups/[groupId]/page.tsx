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
  const view = z.string().uuid().safeParse(groupId).success
    ? await getGroupView(createAdminSupabase(), user.id, groupId, new Date())
    : { notMember: true as const };

  if ("notMember" in view) {
    return (
      <>
        <h1>You&apos;re not in this group</h1>
        <p className="auth-note">Enter an invite code to join.</p>
        <JoinGroupForm />
        <Link href="/groups" className="back-link">
          Back to your groups
        </Link>
      </>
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
    <>
      {welcome === "back" && <WelcomeBack />}
      <Link href="/groups" className="back-link">
        All groups
      </Link>
      <h1 className="group-name">{view.name}</h1>
      <CopyCode code={view.inviteCode} />
      <section className="streak streak-group" aria-labelledby="streak-h">
        <h2 id="streak-h" className="streak-main">
          <span className="streak-num" aria-hidden="true">
            <span className="streak-swash">{view.streak}</span>
          </span>
          <span className="streak-label" aria-hidden="true">day group streak</span>
          <span className="sr-only">Group streak: {view.streak}</span>
        </h2>
        {risk && <p role="status">{risk}</p>}
        {yday && <p className="auth-note" data-testid="yesterday">{yday}</p>}
        <p className="auth-note">
          Today ends {deadline} ({view.timeZone})
        </p>
      </section>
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
    </>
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
    <main className="page-main">
      <Suspense fallback={<p className="auth-note">Loading…</p>}>
        <Body params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
