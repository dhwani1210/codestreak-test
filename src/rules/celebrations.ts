export type Celebration =
  | "unit_complete"
  | "level_complete"
  | "level_unlocked"
  | "streak_7"
  | "streak_30"
  | "streak_100"
  | "freeze_earned"
  | "course_complete";

const MILESTONES: { at: number; celebration: Celebration }[] = [
  { at: 7, celebration: "streak_7" },
  { at: 30, celebration: "streak_30" },
  { at: 100, celebration: "streak_100" },
];

export type CelebrationInput = {
  unitCompleted: boolean;
  levelCompleted: boolean;
  /** A level test pass that newly unlocked a level. */
  levelUnlocked?: boolean;
  streakBefore: number;
  streakAfter: number;
  freezeEarned: boolean;
  courseCompleteFirstTime: boolean;
};

/** Which celebrations a finish earned. A streak milestone fires only when this finish crossed it. */
export function celebrationsFor(input: CelebrationInput): Celebration[] {
  const out: Celebration[] = [];
  if (input.unitCompleted) out.push("unit_complete");
  if (input.levelCompleted) out.push("level_complete");
  if (input.levelUnlocked) out.push("level_unlocked");
  for (const m of MILESTONES) {
    if (input.streakBefore < m.at && m.at <= input.streakAfter) out.push(m.celebration);
  }
  if (input.freezeEarned) out.push("freeze_earned");
  if (input.courseCompleteFirstTime) out.push("course_complete");
  return out;
}
