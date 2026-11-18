import Link from "next/link";
import type { PathView } from "@/server/lesson-service";

const LABEL = { locked: "Locked", available: "Available", completed: "Completed ✓" } as const;

/**
 * The learning path drawn as a commit graph: one vertical branch rail, a node per lesson,
 * each level a labelled stretch of the branch. Status is node style plus a visible word.
 */
export function PathMap({
  levels,
  nextLessonId = null,
}: {
  levels: PathView["levels"];
  /** The lesson Today's action points at; drawn as the larger "current" node. */
  nextLessonId?: string | null;
}) {
  return (
    <div className="path">
      {levels.map((level) => {
        const levelLocked = level.units.every((u) => u.lessons.every((l) => l.status === "locked"));
        return (
          <section
            key={level.number}
            aria-labelledby={`level-${level.number}`}
            className={`path-level${levelLocked ? " path-level-locked" : ""}`}
          >
            <h2 id={`level-${level.number}`} className="path-level-title">
              Level {level.number}: {level.title}
            </h2>
            {level.units.map((unit) => (
              <div key={unit.id} className="path-unit">
                <h3 className="path-unit-title">{unit.title}</h3>
                <ol className="path-lessons">
                  {unit.lessons.map((l) => {
                    const current = l.id === nextLessonId && l.status !== "locked";
                    return (
                      <li
                        key={l.id}
                        className={`path-item path-item-${l.status}${current ? " path-item-current" : ""}`}
                      >
                        <span className="path-node" aria-hidden="true" />
                        {l.status === "locked" ? (
                          <span className="path-lesson path-locked">
                            <span className="path-title">{l.title}</span>
                            <span className="path-status">{LABEL.locked}</span>
                          </span>
                        ) : (
                          <Link
                            href={`/lesson/${l.id}`}
                            className={`path-lesson path-${l.status}`}
                            aria-current={current ? "step" : undefined}
                          >
                            <span className="path-title">{l.title}</span>
                            <span className="path-status">{LABEL[l.status]}</span>
                          </Link>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
