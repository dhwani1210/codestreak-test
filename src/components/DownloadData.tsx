"use client";

import { useState } from "react";

export function DownloadData() {
  const [status, setStatus] = useState<"idle" | "started" | "failed">("idle");

  async function download(e: React.MouseEvent<HTMLAnchorElement>) {
    e.preventDefault();
    try {
      const res = await fetch("/settings/export", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = "codestreak-data.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setStatus("started");
    } catch {
      setStatus("failed");
    }
  }

  return (
    <>
      <a
        href="/settings/export"
        download
        className="auth-btn auth-btn-secondary btn-link"
        onClick={download}
      >
        Download my data
      </a>
      <p role="status" aria-live="polite">
        {status === "started"
          ? "Your download has started."
          : status === "failed"
            ? "Couldn't prepare your data — try again."
            : ""}
      </p>
    </>
  );
}
