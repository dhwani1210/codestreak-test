"use client";

import { useEffect, useState } from "react";

export function CopyCode({ code }: { code: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (status !== "copied") return;
    const t = setTimeout(() => setStatus("idle"), 3000);
    return () => clearTimeout(t);
  }, [status]);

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
            setStatus("copied");
          } catch {
            setStatus("failed");
          }
        }}
      >
        Copy code
      </button>
      <span role="status" aria-live="polite" data-testid="copy-status">
        {status === "copied" ? "Copied!" : status === "failed" ? `Couldn't copy — the code is ${code}` : ""}
      </span>
    </p>
  );
}
