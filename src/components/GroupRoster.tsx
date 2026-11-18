"use client";

import { useState, useTransition } from "react";
import { nudgeAction } from "@/app/actions/group";
import type { TodayStatus } from "@/server/group-service";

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
}: {
  today: TodayStatus;
  groupId: string;
  currentUserId: string;
}) {
  const [nudged, setNudged] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const doneCount = today.roster.filter((r) => r.finished).length;

  function send(userId: string) {
    setError(null);
    start(async () => {
      const result = await nudgeAction(groupId, userId);
      if (result.ok || result.error === "already_nudged") {
        setNudged((prev) => new Set(prev).add(userId));
      } else setError(MESSAGES[result.error]);
    });
  }

  return (
    <section className="card" aria-labelledby="roster-h">
      <h2 id="roster-h">Today</h2>
      {today.roster.length > 0 && (
        <p className="auth-note">{`${doneCount} of ${today.roster.length} done · ${today.needed} needed`}</p>
      )}
      <p className="auth-note">
        The group streak grows on days when everyone finishes a lesson — one person can miss (in groups of 3 or
        more). New members count from their first full day.
      </p>
      <ul className="group-list">
        {today.members.map((r) => {
          const name = r.username ?? "Unnamed";
          const sent = nudged.has(r.userId);
          return (
            <li key={r.userId}>
              <span className="group-name">{name}</span>
              <span>{r.finishedToday ? "Done today ✓" : "Not yet"}</span>
              {!r.finishedToday && r.userId !== currentUserId && (
                <button
                  type="button"
                  className="auth-btn auth-btn-secondary"
                  disabled={pending || sent}
                  aria-label={sent ? `Nudged ${name}` : `Nudge ${name}`}
                  onClick={() => send(r.userId)}
                >
                  {sent ? "Nudged" : "Nudge"}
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
    </section>
  );
}
