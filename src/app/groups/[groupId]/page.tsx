import { Suspense } from "react";
import Link from "next/link";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { getGroupView } from "@/server/group-service";
import { CopyCode } from "@/components/CopyCode";
import { GroupRoster } from "@/components/GroupRoster";
import { Leaderboard } from "@/components/Leaderboard";
import { GroupManage } from "@/components/GroupManage";
import { JoinGroupForm } from "@/components/GroupForms";

async function Body({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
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
        <Link href="/groups" className="auth-links">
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
  return (
    <>
      <h1 className="group-name">{view.name}</h1>
      <Link href="/groups" className="auth-links">
        All groups
      </Link>
      <CopyCode code={view.inviteCode} />
      <section className="card" aria-labelledby="streak-h">
        <h2 id="streak-h">
          <span aria-hidden="true">🔥 </span>
          Group streak: {view.streak}
        </h2>
        {view.paused && view.streak > 0 && !view.today.met && <p role="status">At risk — finish today to keep it going</p>}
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

export default function GroupPage({ params }: { params: Promise<{ groupId: string }> }) {
  return (
    <main className="page-main">
      <Suspense fallback={<p className="auth-note">Loading…</p>}>
        <Body params={params} />
      </Suspense>
    </main>
  );
}
