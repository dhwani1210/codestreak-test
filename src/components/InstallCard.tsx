"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

const KEY = "codestreak:install-dismissed";

export function InstallCard() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(KEY) === "1";
    } catch {}
    const standalone = window.matchMedia("(display-mode: standalone)").matches;
    const mobile =
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
      window.matchMedia("(max-width: 600px)").matches;
    // localStorage / matchMedia are only readable in the browser, so decide after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShow(mobile && !standalone && !dismissed);
  }, []);

  if (!show) return null;
  return (
    <section className="card" aria-labelledby="install-h">
      <h2 id="install-h">Add CodeStreak to your home screen</h2>
      <p className="auth-note">Open it like an app, one tap from your home screen.</p>
      <div className="card-actions">
        <Link href="/install" className="auth-btn btn-link">
          Install CodeStreak
        </Link>
        <button
          type="button"
          className="auth-btn auth-btn-secondary"
          onClick={() => {
            try {
              localStorage.setItem(KEY, "1");
            } catch {}
            setShow(false);
          }}
        >
          Dismiss
        </button>
      </div>
    </section>
  );
}
