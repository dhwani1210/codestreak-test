"use client";

import { pluralize } from "@/lib/plural";
import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import type { Celebration } from "@/rules/celebrations";
import type { CourseStats } from "@/server/lesson-service";
import { Bugsy } from "@/components/Bugsy";

const BANNERS: Record<Exclude<Celebration, "course_complete">, string> = {
  unit_complete: "Unit complete!",
  level_complete: "Level complete!",
  level_unlocked: "Level unlocked!",
  streak_7: "7-day streak!",
  streak_30: "30-day streak!",
  streak_100: "100-day streak!",
  freeze_earned: "You earned a streak freeze",
};

const ICONS: Record<Exclude<Celebration, "course_complete">, string> = {
  unit_complete: "🏅",
  level_complete: "🏆",
  level_unlocked: "🗝️",
  streak_7: "🔥",
  streak_30: "🔥",
  streak_100: "🔥",
  freeze_earned: "🧊",
};

const BIG: Celebration[] = ["unit_complete", "level_complete", "level_unlocked"];

/** A one-shot CSS confetti burst (≤1.2s). Hidden entirely under reduced motion. */
export function Confetti() {
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: 18 }, (_, i) => (
        <span key={i} style={{ "--i": i } as CSSProperties} />
      ))}
    </div>
  );
}

/** "+N XP" that rolls up from zero once; jumps straight to N under reduced motion. */
export function XpCount({ value, prefix = "+", suffix = " XP" }: { value: number; prefix?: string; suffix?: string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    const ms = 800;
    let raf = 0;
    const tick = (t: number) => {
      const p = reduce ? 1 : Math.min(1, (t - start) / ms);
      setN(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return (
    <>
      {prefix}
      {n}
      {suffix}
    </>
  );
}

/** One banner per celebration; the course-complete one has its own full screen. */
export function CelebrationBanners({
  celebrations,
  unlockedLevel,
}: {
  celebrations: Celebration[];
  /** When given, the level_unlocked banner reads "Level N unlocked!". */
  unlockedLevel?: number;
}) {
  const items = celebrations.filter(
    (c): c is Exclude<Celebration, "course_complete"> => c !== "course_complete",
  );
  if (items.length === 0) return null;
  return (
    <ul className="celebrations" aria-label="Celebrations">
      {items.map((c) => (
        <li key={c} className={`celebration${BIG.includes(c) ? " celebration-trophy" : ""}`}>
          <span className="celebration-icon" aria-hidden="true">
            {ICONS[c]}
          </span>
          <span className="celebration-text">
            {c === "level_unlocked" && unlockedLevel !== undefined
              ? `Level ${unlockedLevel} unlocked!`
              : BANNERS[c]}
          </span>
          {BIG.includes(c) && <Bugsy size={44} mood="cheer" className="celebration-bugsy" />}
        </li>
      ))}
    </ul>
  );
}

export function CourseComplete({ stats }: { stats: CourseStats }) {
  return (
    <section className="summary course-complete" aria-labelledby="course-complete-h">
      <Confetti />
      <div className="trophy-hero" aria-hidden="true">
        <span className="trophy-big">🏆</span>
        <Bugsy size={88} mood="cheer" className="trophy-bugsy" />
      </div>
      <h1 id="course-complete-h">Congratulations — course complete!</h1>
      <p>You&apos;ve reached the end of the course.</p>
      <dl className="course-stats">
        <div className="stat stat-xp">
          <dt>Total XP</dt>
          <dd>
            <span aria-hidden="true">💎 </span>
            {stats.xpTotal}
          </dd>
        </div>
        <div className="stat stat-streak">
          <dt>Longest streak</dt>
          <dd>
            <span aria-hidden="true">🔥 </span>
            {pluralize(stats.longestStreak, "day")}
          </dd>
        </div>
        <div className="stat stat-answered">
          <dt>Questions answered</dt>
          <dd>
            <span aria-hidden="true">🐞 </span>
            {stats.questionsAnswered}
          </dd>
        </div>
      </dl>
      <p>Practice keeps your streak going.</p>
      <div className="summary-actions">
        {stats.practiceAvailable && (
          <Link href="/practice" className="auth-btn btn-big btn-link">
            Start practice
          </Link>
        )}
        <Link href="/learn" className="auth-btn auth-btn-secondary btn-big btn-link">
          Back to path
        </Link>
      </div>
    </section>
  );
}
