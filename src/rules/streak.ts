import { addDays } from "@/rules/dates";

/** A learner holds at most this many streak freezes. */
export const MAX_FREEZES = 2;

/** A freeze is earned each time `current` reaches a positive multiple of this. */
const FREEZE_EVERY = 7;

export type StreakState = {
  current: number;
  longest: number;
  lastCompletedDate: string | null;
  freezes: number;
};

export type CompletionResult = {
  state: StreakState;
  increased: boolean;
  /** Freezes spent to cover missed days (one per missed day). */
  freezesUsed: number;
  /** True only when a freeze was added to the held count. */
  freezeEarned: boolean;
};

/**
 * Records a completion on `today` (YYYY-MM-DD). Repeat or earlier dates leave the state unchanged.
 * A completion on the day after the last one extends the streak. Missed days are covered by held
 * freezes, one per missed day, when there are enough of them; otherwise the streak restarts at 1
 * and the freezes are left untouched. `longest` never decreases.
 * Reaching a positive multiple of 7 earns one freeze, up to MAX_FREEZES.
 */
export function applyCompletion(state: StreakState, today: string): CompletionResult {
  if (state.lastCompletedDate !== null && today <= state.lastCompletedDate) {
    return { state, increased: false, freezesUsed: 0, freezeEarned: false };
  }

  const { missed, reachedToday } = countMissedDays(state.lastCompletedDate, today, state.freezes);
  const continues = reachedToday && missed <= state.freezes;

  const freezesUsed = continues ? missed : 0;
  const current = continues ? state.current + 1 : 1;
  const heldAfterUse = state.freezes - freezesUsed;

  const earn = current % FREEZE_EVERY === 0 && heldAfterUse < MAX_FREEZES;
  const freezes = earn ? heldAfterUse + 1 : heldAfterUse;

  return {
    state: {
      current,
      longest: Math.max(state.longest, current),
      lastCompletedDate: today,
      freezes,
    },
    increased: true,
    freezesUsed,
    freezeEarned: earn,
  };
}

/**
 * Counts the whole days strictly between `last` and `today`. Stops counting once more than
 * `freezes` days are missed, since the streak cannot be saved beyond that.
 * `reachedToday` is false when the scan stopped early.
 */
function countMissedDays(
  last: string | null,
  today: string,
  freezes: number,
): { missed: number; reachedToday: boolean } {
  if (last === null) {
    return { missed: 0, reachedToday: false };
  }
  let missed = 0;
  let day = addDays(last, 1);
  while (day < today && missed <= freezes) {
    missed++;
    day = addDays(day, 1);
  }
  return { missed, reachedToday: day === today };
}

/**
 * The streak to display: `current` while the last completion is within the grace period
 * (yesterday, plus one more day per held freeze), otherwise 0.
 * "Later" includes a date after `today`, which happens when a learner's time zone moved west
 * after they completed a lesson; the streak is still alive in that case.
 */
export function displayStreak(state: StreakState, today: string): number {
  if (state.lastCompletedDate === null) {
    return 0;
  }
  return state.lastCompletedDate >= addDays(today, -1 - state.freezes) ? state.current : 0;
}

/**
 * The length of the streak that was lost, or null. The stored `current` is only reset by the next
 * completion, so while the learner has not completed anything since the break, a positive
 * `current` with a display streak of 0 is the streak that ended. Completing anything resets
 * `current` to 1 and clears the notice. Whether a freeze was used is only known at
 * completion time (CompletionResult.freezesUsed) and is not stored, so it cannot be derived here.
 */
export function endedStreak(state: StreakState, today: string): number | null {
  if (state.lastCompletedDate === null || state.longest <= 0 || state.current <= 0) return null;
  return displayStreak(state, today) === 0 ? state.current : null;
}

/**
 * True when the learner has missed at least one whole day (the last completion is before
 * yesterday) but the streak is still alive only because held freezes cover the gap.
 * Doing any activity today spends the freezes and keeps the streak going.
 */
export function isStreakFrozen(state: StreakState, today: string): boolean {
  if (state.lastCompletedDate === null) {
    return false;
  }
  return state.lastCompletedDate < addDays(today, -1) && displayStreak(state, today) > 0;
}
