"use client";

import { useState } from "react";

export function CopyCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <p className="group-code">
      <span>
        Invite code: <code data-testid="invite-code">{code}</code>
      </span>
      <button
        type="button"
        className="auth-btn auth-btn-secondary"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(code);
            setCopied(true);
          } catch {
            setCopied(false);
          }
        }}
      >
        Copy code
      </button>
      <span role="status" aria-live="polite" data-testid="copy-status">
        {copied ? "Copied!" : ""}
      </span>
    </p>
  );
}
