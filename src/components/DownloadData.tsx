"use client";

import { useState } from "react";

export function DownloadData() {
  const [started, setStarted] = useState(false);
  return (
    <>
      <a
        href="/settings/export"
        download
        className="auth-btn auth-btn-secondary btn-link"
        onClick={() => setStarted(true)}
      >
        Download my data
      </a>
      <p role="status" aria-live="polite">
        {started ? "Your download has started." : ""}
      </p>
    </>
  );
}
