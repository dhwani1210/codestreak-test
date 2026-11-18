"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { leaveGroupAction, removeMemberAction } from "@/app/actions/group";
import { Avatar } from "@/components/Avatar";

const MESSAGES = {
  invalid: "Something went wrong. Try again.",
  not_owner: "Only the group owner can remove members.",
  use_leave: "Use Leave group to leave.",
  not_member: "That person is no longer in the group.",
  failed: "Something went wrong. Try again.",
} as const;

export function GroupManage({
  groupId,
  isOwner,
  currentUserId,
  members,
}: {
  groupId: string;
  isOwner: boolean;
  currentUserId: string;
  members: { userId: string; username: string | null }[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function leave() {
    const message =
      members.length <= 1
        ? "You're the last member. Leaving will delete this group and its streak."
        : "Leave this group? You can rejoin later with the invite code.";
    if (!window.confirm(message)) return;
    setError(null);
    start(async () => {
      const result = await leaveGroupAction(groupId);
      if (result && !result.ok) {
        if (result.error === "not_member") {
          setError("You're no longer in this group.");
          router.refresh();
        } else setError(MESSAGES[result.error]);
      }
    });
  }

  function remove(memberId: string, name: string) {
    if (!window.confirm(`Remove ${name} from this group?`)) return;
    setError(null);
    start(async () => {
      const result = await removeMemberAction(groupId, memberId);
      if (result.ok) router.refresh();
      else setError(MESSAGES[result.error]);
    });
  }

  return (
    <section className="section-block" aria-labelledby="manage-h">
      <h2 id="manage-h">Members</h2>
      <ul className="roster">
        {members.map((m) => {
          const name = m.username ?? "Unnamed";
          return (
            <li key={m.userId} className="roster-row">
              <Avatar id={m.userId} name={name} />
              <span className="group-name roster-who">{name}</span>
              {isOwner && m.userId !== currentUserId && (
                <button
                  type="button"
                  className="auth-btn auth-btn-secondary btn-sm"
                  disabled={pending}
                  aria-label={`Remove ${name}`}
                  onClick={() => remove(m.userId, name)}
                >
                  Remove
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {error && (
        <p role="alert" className="auth-error">
          {error}
        </p>
      )}
      <button type="button" className="auth-btn auth-btn-secondary" disabled={pending} onClick={leave}>
        Leave group
      </button>
    </section>
  );
}
