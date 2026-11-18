"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  createGroupAction,
  joinGroupAction,
  type GroupActionResult,
} from "@/app/actions/group";

const MESSAGES = {
  invalid_name: "Enter a group name (1-40 characters).",
  invalid_code: "That code doesn't match any group.",
  group_full: "That group is full (5 members).",
  already_member: "You're already in that group.",
  failed: "Something went wrong. Try again.",
} as const;

function useGroupForm(run: (value: string) => Promise<GroupActionResult>) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  function submit(value: string) {
    setError(null);
    start(async () => {
      const result = await run(value);
      if (result.ok) {
        router.push(`/groups/${result.groupId}${result.rejoined ? "?welcome=back" : ""}`);
        router.refresh();
      } else {
        setError(MESSAGES[result.error]);
      }
    });
  }
  return { error, pending, submit };
}

export function CreateGroupForm() {
  const { error, pending, submit } = useGroupForm(createGroupAction);
  return (
    <form
      className="auth-form"
      onSubmit={(e) => {
        e.preventDefault();
        submit(String(new FormData(e.currentTarget).get("name") ?? ""));
      }}
    >
      <label className="auth-label">
        Group name
        <input className="auth-input" name="name" maxLength={40} required />
      </label>
      {error && (
        <p role="alert" className="auth-error">
          {error}
        </p>
      )}
      <button className="auth-btn" type="submit" disabled={pending}>
        {pending ? "Creating..." : "Create group"}
      </button>
    </form>
  );
}

export function JoinGroupForm() {
  const { error, pending, submit } = useGroupForm(joinGroupAction);
  return (
    <form
      className="auth-form"
      onSubmit={(e) => {
        e.preventDefault();
        submit(String(new FormData(e.currentTarget).get("code") ?? ""));
      }}
    >
      <label className="auth-label">
        Invite code
        <input
          className="auth-input"
          name="code"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          required
        />
      </label>
      {error && (
        <p role="alert" className="auth-error">
          {error}
        </p>
      )}
      <button className="auth-btn" type="submit" disabled={pending}>
        {pending ? "Joining..." : "Join group"}
      </button>
    </form>
  );
}
