"use client";

import { useState, useTransition } from "react";
import { nudgeAction } from "@/app/actions/group";
import type { TodayStatus } from "@/server/group-service";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";
import { GROUP_STREAK_RULE } from "@/lib/group-copy";

const MESSAGES = {
  invalid: "Something went wrong. Try again.",
  cannot_nudge_self: "You can't nudge yourself.",
  not_member: "That person is no longer in the group.",
  already_finished: "They've already finished today.",
  already_nudged: "You already nudged them today.",
  failed: "Something went wrong. Try again.",
} as const;

export function GroupRoster({
  today,
  groupId,
  currentUserId,
  nudgedByMe = [],
  nudgedMe = [],
}: {
  today: TodayStatus;
  groupId: string;
  currentUserId: string;
  nudgedByMe?: string[];
  nudgedMe?: string[];
}) {
  const [nudged, setNudged] = useState<Set<string>>(new Set(nudgedByMe));
  const [sending, setSending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const doneCount = today.roster.filter((r) => r.finished).length;

  const canNudgeAny = today.members.some((m) => !m.finishedToday && m.userId !== currentUserId);

  function send(userId: string) {
    setError(null);
    setSending(userId);
    start(async () => {
      const result = await nudgeAction(groupId, userId);
      setSending(null);
      if (result.ok || result.error === "already_nudged") {
        setNudged((prev) => new Set(prev).add(userId));
      } else setError(MESSAGES[result.error]);
    });
  }

  return (
    <section className="section-block" aria-labelledby="roster-h">
      <h2 id="roster-h">Today</h2>
      {today.roster.length > 0 && (
        <p className="auth-note">{`${doneCount} of ${today.roster.length} counting today are done. ${today.needed} needed for the streak.`}</p>
      )}
      {today.roster.length === 0 && (
        <p className="auth-note">Nobody counts today yet — everyone counts from tomorrow.</p>
      )}
      <p className="auth-note">
        {GROUP_STREAK_RULE} New members count from their first full day.
      </p>
      {nudgedMe.length > 0 && (
        <p role="status" data-testid="nudged-you">
          {nudgedMe.join(", ")} nudged you today
        </p>
      )}
      <ul className="roster">
        {today.members.map((r) => {
          const name = r.username ?? "Unnamed";
          const sent = nudged.has(r.userId);
          return (
            <li key={r.userId} className={r.finishedToday ? "roster-row roster-row-done" : "roster-row"}>
              <span className="roster-avatar">
                <Avatar id={r.userId} name={name} />
                <span className="roster-badge" aria-hidden="true">
                  <Icon name={r.finishedToday ? "check" : "sleep"} size={14} />
                </span>
              </span>
              <span className="roster-who">
                <span className="group-name">{name}</span>
                <span className={r.finishedToday ? "roster-state roster-done" : "roster-state"}>
                  {r.finishedToday ? "Done today ✓" : "Not yet"}
                  {!r.onRoster && <small className="roster-note">Counts from tomorrow</small>}
                </span>
              </span>
              {!r.finishedToday && r.userId !== currentUserId && (
                <button
                  type="button"
                  className="nudge-chip"
                  disabled={sent || sending === r.userId}
                  aria-label={sent ? `Nudged ${name}` : `Nudge ${name}`}
                  onClick={() => send(r.userId)}
                >
                  <Icon name="wave" size={20} /> {sent ? "Nudged" : "Nudge"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {canNudgeAny && (
        <p className="auth-note" data-testid="nudge-rule">
          You can nudge each member once a day.
        </p>
      )}
      {error && (
        <p role="alert" className="auth-error">
          {error}
        </p>
      )}
    </section>
  );
}
