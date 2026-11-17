import Link from "next/link";
import type { PathView } from "@/server/lesson-service";

const LABEL = { locked: "Locked", available: "Available", completed: "Completed ✓" } as const;

export function PathMap({ levels }: { levels: PathView["levels"] }) {
  return (
    <div className="path">
      {levels.map((level) => (
        <section key={level.number} aria-labelledby={`level-${level.number}`}>
          <h2 id={`level-${level.number}`}>
            Level {level.number}: {level.title}
          </h2>
          {level.units.map((unit) => (
            <div key={unit.id} className="path-unit">
              <h3>{unit.title}</h3>
              <ol className="path-lessons">
                {unit.lessons.map((l) => (
                  <li key={l.id}>
                    {l.status === "locked" ? (
                      <span className="path-lesson path-locked">
                        <span>{l.title}</span>
                        <span className="path-status">🔒 {LABEL.locked}</span>
                      </span>
                    ) : (
                      <Link
                        href={`/lesson/${l.id}`}
                        className={`path-lesson path-${l.status}`}
                      >
                        <span>{l.title}</span>
                        <span className="path-status">{LABEL[l.status]}</span>
                      </Link>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
