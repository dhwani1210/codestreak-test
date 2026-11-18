"use client";

import { useEffect } from "react";

/** One-time "Welcome back" note; strips the query param so a reload does not repeat it. */
export function WelcomeBack() {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has("welcome")) {
      url.searchParams.delete("welcome");
      window.history.replaceState(window.history.state, "", url.pathname + url.search);
    }
  }, []);
  return (
    <p role="status" className="card" data-testid="welcome-back">
      Welcome back
    </p>
  );
}
