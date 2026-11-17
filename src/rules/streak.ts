import { addDays } from "@/rules/dates";

export type StreakState = {
  current: number;
  longest: number;
  lastCompletedDate: string | null;
};

/**
 * Records a completion on `today` (YYYY-MM-DD). Repeat or earlier dates leave the state unchanged.
 * A completion on the day after the last one extends the streak; any gap restarts it at 1.
 * `longest` never decreases.
 */
export function applyCompletion(
  state: StreakState,
  today: string,
): { state: StreakState; increased: boolean } {
  if (state.lastCompletedDate !== null && today <= state.lastCompletedDate) {
    return { state, increased: false };
  }

  const continues = state.lastCompletedDate === addDays(today, -1);
  const current = continues ? state.current + 1 : 1;

  return {
    state: {
      current,
      longest: Math.max(state.longest, current),
      lastCompletedDate: today,
    },
    increased: true,
  };
}

/**
 * The streak to display: `current` if the last completion was yesterday or later, otherwise 0.
 * "Later" includes a date after `today`, which happens when a learner's time zone moved west
 * after they completed a lesson; the streak is still alive in that case.
 */
export function displayStreak(state: StreakState, today: string): number {
  if (state.lastCompletedDate === null) {
    return 0;
  }
  return state.lastCompletedDate >= addDays(today, -1) ? state.current : 0;
}
