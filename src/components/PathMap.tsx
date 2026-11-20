import Link from "next/link";
import type { CSSProperties } from "react";
import type { PathView } from "@/server/lesson-service";
import { passMark } from "@/rules/xp";
import { Bugsy } from "@/components/Bugsy";
import { Icon } from "@/components/Icon";

const LABEL = { locked: "Locked", available: "Available", completed: "Completed ✓" } as const;

/** Horizontal stone offsets inside a unit: centre, right, centre, left, repeating. */
const ZIGZAG = [0, 1, 0, -1];

/** Extra headroom above the current stone for its "Start" bubble (keep in sync with globals.css). */
const CURRENT_HEADROOM = "var(--stone-headroom)";

type Vars = CSSProperties & Record<`--${string}`, string | number>;

/**
 * The course as a quest map: one coloured world per level, a banner with progress,
 * then each unit's lessons as round stones zig-zagging down a dotted trail.
 * Status is stone style plus a visible word under the stone.
 */
export function PathMap({
  levels,
  nextLessonId = null,
  levelTest = null,
}: {
  levels: PathView["levels"];
  /** The lesson Today's action points at; drawn as the "current" stone with a Start bubble. */
  nextLessonId?: string | null;
  /** The level test on offer, shown as a "Skip ahead" chest at the start of its locked world. */
  levelTest?: { level: number; questionCount: number | null } | null;
}) {
  return (
    <div className="map">
      {levels.map((level, li) => {
        const lessons = level.units.flatMap((u) => u.lessons);
        const done = lessons.filter((l) => l.status === "completed").length;
        const levelLocked = lessons.every((l) => l.status === "locked");
        const world = (li % 5) + 1;
        const style: Vars = {
          "--world": `var(--world-${world})`,
          "--world-ink": `var(--world-${world}-ink)`,
          "--world-fill": `var(--world-${world}-fill)`,
          "--world-glow": `var(--world-${world}-glow)`,
        };
        const levelDone = lessons.length > 0 && done === lessons.length;
        const units = level.units.map((unit) => (
          <div key={unit.id} className="unit">
            <h3 className="unit-title">{unit.title}</h3>
            <ol className="trail">
              {unit.lessons.map((l, i) => {
                const current = l.id === nextLessonId && l.status !== "locked";
                const next = unit.lessons[i + 1];
                const nextCurrent =
                  next !== undefined && next.id === nextLessonId && next.status !== "locked";
                const vars: Vars = {
                  "--o": ZIGZAG[i % ZIGZAG.length],
                  "--no": ZIGZAG[(i + 1) % ZIGZAG.length],
                  "--extra": nextCurrent ? CURRENT_HEADROOM : "0px",
                  // Bugsy stands on the roomier side of the current stone.
                  "--side": ZIGZAG[i % ZIGZAG.length] > 0 ? -1 : 1,
                };
                const cls = `stop stop-${l.status}${current ? " stop-current" : ""}${next ? "" : " stop-last"}`;
                const stone = (
                  <>
                    <span className="stone" aria-hidden="true">
                      <span className="stone-face">
                        {l.status === "completed" ? (
                          <Icon name="star" size={30} />
                        ) : l.status === "locked" ? (
                          <Icon name="lock" size={24} />
                        ) : (
                          i + 1
                        )}
                      </span>
                    </span>
                    <span className="stop-label">
                      <span className="stop-title">{l.title}</span>
                      <span className="stop-status">{LABEL[l.status]}</span>
                    </span>
                  </>
                );
                return (
                  <li key={l.id} id={current ? "current-stop" : undefined} className={cls} style={vars}>
                    {current && (
                      <>
                        <span className="hunt-bubble" aria-hidden="true">
                          Hunt!
                        </span>
                        <Bugsy size={52} className="stop-bugsy" />
                      </>
                    )}
                    {l.status === "locked" ? (
                      <span className="stop-link">{stone}</span>
                    ) : (
                      <Link
                        href={`/lesson/${l.id}`}
                        className="stop-link"
                        aria-current={current ? "step" : undefined}
                      >
                        {stone}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        ));
        return (
          <section
            key={level.number}
            aria-labelledby={`level-${level.number}`}
            className={`world${levelLocked ? " world-locked" : ""}`}
            style={style}
          >
            <div className="world-banner">
              <p className="kicker" aria-hidden="true">
                {levelLocked && <Icon name="lock" size={16} />}
                World {level.number}
              </p>
              <h2 id={`level-${level.number}`} className="world-title">
                <span className="sr-only">Level {level.number}: </span>
                {level.title}
              </h2>
              <div className="world-progress">
                <span className="world-bar" aria-hidden="true">
                  <span style={{ width: `${lessons.length ? (done / lessons.length) * 100 : 0}%` }} />
                </span>
                <span className="world-count">
                  {done} of {lessons.length} lessons
                </span>
              </div>
            </div>
            {levelTest && levelTest.level === level.number && (
              <section className="chest" id="skip-ahead" aria-labelledby="level-test-h">
                <Icon name="chest" size={48} className="chest-art" />
                <div className="chest-body">
                  <h3 id="level-test-h">Level {level.number} test — skip ahead</h3>
                  {levelTest.questionCount !== null && (
                    <p className="auth-note">
                      Pass with {passMark(levelTest.questionCount)} of {levelTest.questionCount} to unlock
                      Level {level.number}.
                    </p>
                  )}
                  <Link href={`/level-test/${level.number}`} className="auth-btn btn-gold btn-link">
                    Take the test
                  </Link>
                </div>
              </section>
            )}
            {levelLocked || levelDone ? (
              // Worlds you can't enter yet, and worlds you've cleared, fold away to keep the map short.
              <details className="world-peek">
                <summary>
                  {levelLocked ? (
                    <>
                      <Icon name="lock" size={18} />
                      {`${lessons.length} lessons locked — show`}
                    </>
                  ) : (
                    `${done} of ${lessons.length} ★ — show`
                  )}
                </summary>
                <div className="world-peek-body">{units}</div>
              </details>
            ) : (
              units
            )}
          </section>
        );
      })}
    </div>
  );
}
