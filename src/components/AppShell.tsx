import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import type { Db } from "@/server/lesson-service";
import { getProfile, streakState } from "@/server/lesson-service";
import { displayStreak, isStreakFrozen } from "@/rules/streak";
import { toLocalDate } from "@/rules/dates";
import { pluralize } from "@/lib/plural";
import { requireUser } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { signOut } from "@/app/actions/auth";
import { Bugsy } from "@/components/Bugsy";
import { MuteToggle } from "@/components/MuteToggle";
import { ThemeButton } from "@/components/ThemeControls";

export type HudStats = { streak: number; xp: number; freezes: number; frozen: boolean };

/** Accessible text for a frozen streak (also shown as a note on /learn). */
export function frozenStreakMessage(streak: number): string {
  return `Streak: ${pluralize(streak, "day")} — frozen. Do a lesson today to keep it.`;
}

/** Read-only HUD numbers for pages that don't already load the learning path. */
export async function loadHudStats(db: Db, userId: string, now: Date): Promise<HudStats> {
  const profile = await getProfile(db, userId);
  const state = streakState(profile);
  const today = toLocalDate(now, profile.time_zone);
  return {
    streak: displayStreak(state, today),
    xp: profile.xp_total,
    freezes: profile.streak_freezes,
    frozen: isStreakFrozen(state, today),
  };
}

type Section = "learn" | "groups" | "settings";

const NAV: { id: Section; href: string; label: string; icon: string }[] = [
  { id: "learn", href: "/learn", label: "Learn", icon: "🗺️" },
  { id: "groups", href: "/groups", label: "Groups", icon: "👥" },
  { id: "settings", href: "/settings", label: "Settings", icon: "⚙️" },
];

/**
 * Signed-in frame: a sticky HUD (streak / XP chips, nav, theme, sign out) and,
 * on phones, a bottom tab bar in place of the top nav. Only one nav is displayed at a time.
 */
export function AppShell({
  active,
  stats,
  showMute = false,
  children,
}: {
  active?: Section;
  /** Pages that already load these numbers pass them; otherwise the chips load in their own Suspense. */
  stats?: HudStats;
  /** Settings has its own Sound row, so it hides the HUD toggle. */
  showMute?: boolean;
  children: ReactNode;
}) {
  return (
    <>
      <header className="hud">
        <div className="hud-inner">
          <Link href="/learn" className="hud-brand" aria-label="CodeStreak home">
            <Bugsy size={34} />
            <span className="hud-brand-name" aria-hidden="true">
              CodeStreak
            </span>
          </Link>
          {stats ? (
            <HudChips stats={stats} />
          ) : (
            <Suspense fallback={<ul className="hud-chips" aria-hidden="true" />}>
              <LoadedHudChips />
            </Suspense>
          )}
          <nav className="hud-nav" aria-label="Main">
            {NAV.map((n) => (
              <Link
                key={n.id}
                href={n.href}
                className="hud-link"
                aria-current={active === n.id ? "page" : undefined}
              >
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="hud-actions">
            {showMute && <MuteToggle variant="icon" />}
            <ThemeButton />
            <form action={signOut} className="hud-signout">
              <button className="auth-btn btn-ghost btn-sm" type="submit">
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="page-main has-tabbar">{children}</main>
      <nav className="tabbar" aria-label="Main">
        {NAV.map((n) => (
          <Link key={n.id} href={n.href} className="tab" aria-current={active === n.id ? "page" : undefined}>
            <span className="tab-icon" aria-hidden="true">
              {n.icon}
            </span>
            <span className="tab-label">{n.label}</span>
          </Link>
        ))}
      </nav>
    </>
  );
}

function HudChips({ stats }: { stats: HudStats }) {
  const frozen = stats.frozen;
  return (
    <ul className="hud-chips" aria-label="Your stats">
      <li
        className={`chip chip-streak${frozen ? " chip-frozen" : ""}`}
        title={frozen ? "Streak frozen" : "Day streak"}
        data-frozen={frozen ? "true" : undefined}
      >
        <span className="chip-icon" aria-hidden="true">
          {frozen ? "❄️" : "🔥"}
        </span>
        <span className="chip-num" aria-hidden="true">
          {stats.streak}
        </span>
        <span className="sr-only">
          {frozen ? frozenStreakMessage(stats.streak) : `Streak: ${pluralize(stats.streak, "day")}`}
        </span>
        <span className="sr-only">You have {pluralize(stats.freezes, "streak freeze")}.</span>
      </li>
      <li className="chip chip-xp" title="Total XP">
        <span className="chip-icon" aria-hidden="true">
          ⚡
        </span>
        <span className="chip-num" aria-hidden="true">
          {stats.xp}
        </span>
        <span className="chip-label" aria-hidden="true">
          XP
        </span>
        <span className="sr-only">{stats.xp} XP</span>
      </li>
    </ul>
  );
}

async function LoadedHudChips() {
  const user = await requireUser();
  return <HudChips stats={await loadHudStats(createAdminSupabase(), user.id, new Date())} />;
}

/** Suspense fallback with the same frame so the page doesn't jump when data arrives. */
export function AppShellLoading() {
  return (
    <>
      <header className="hud" aria-hidden="true">
        <div className="hud-inner" />
      </header>
      <main className="page-main has-tabbar">
        <p className="auth-note">Loading…</p>
      </main>
    </>
  );
}
