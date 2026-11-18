export type LessonStatus = "locked" | "available" | "completed";

export type CourseShape = {
  levels: { number: number; units: { id: string; lessons: string[] }[] }[];
};

export type PathComputation = {
  status: Map<string, LessonStatus>;
  nextLessonId: string | null;
  levelTestLevel: number | null;
  courseComplete: boolean;
  /** Numbers of the non-empty levels open to the learner (by unlock, placement, test or finishing the previous level). */
  openLevels: number[];
  /** No available, non-completed lesson at or above `unlockedLevel` (lower levels don't count). */
  practiceAvailable: boolean;
};

/**
 * Pure unlocking rules. Levels with no lessons are ignored. A level is open when it is at or below
 * `unlockedLevel`, or when every lesson of the previous non-empty level is completed. Below
 * `unlockedLevel` every lesson is available (placement skipped them); in open levels at or above
 * it lessons unlock one after another; closed levels are locked.
 * `courseComplete`: no closed non-empty level remains and every lesson in levels at or above
 * `unlockedLevel` is completed (lessons below it, skipped by placement or a level test, don't count).
 */
export function computePath(
  course: CourseShape,
  completed: Set<string>,
  unlockedLevel: number,
  hasLevelTest: (level: number) => boolean,
): PathComputation {
  const levels = course.levels
    .map((l) => ({ number: l.number, lessons: l.units.flatMap((u) => u.lessons) }))
    .filter((l) => l.lessons.length > 0)
    .sort((a, b) => a.number - b.number);

  const status = new Map<string, LessonStatus>();
  const order: { id: string; level: number }[] = [];
  let previousLevelDone = true;
  let highestOpen = -Infinity;
  let anyClosed = false;
  const openLevels: number[] = [];

  for (const level of levels) {
    const open = level.number <= unlockedLevel || previousLevelDone;
    if (open) {
      highestOpen = level.number;
      openLevels.push(level.number);
    }
    else anyClosed = true;
    let previousDone = true;
    for (const id of level.lessons) {
      order.push({ id, level: level.number });
      let s: LessonStatus;
      if (completed.has(id)) s = "completed";
      else if (!open) s = "locked";
      else if (level.number < unlockedLevel || previousDone) s = "available";
      else s = "locked";
      status.set(id, s);
      previousDone = s === "completed";
    }
    previousLevelDone = level.lessons.every((id) => completed.has(id));
  }

  const availableIds = order.filter((o) => status.get(o.id) === "available");
  const nextLessonId =
    (availableIds.find((o) => o.level >= unlockedLevel) ?? availableIds[0])?.id ?? null;

  const nextClosed = levels.find((l) => l.number > highestOpen);
  const levelTestLevel = nextClosed && hasLevelTest(nextClosed.number) ? nextClosed.number : null;

  const relevant = order.filter((o) => o.level >= unlockedLevel);
  const courseComplete =
    !anyClosed && relevant.length > 0 && relevant.every((o) => completed.has(o.id));

  const practiceAvailable = !availableIds.some((o) => o.level >= unlockedLevel);

  return { status, nextLessonId, levelTestLevel, courseComplete, practiceAvailable, openLevels };
}
