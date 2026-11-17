/**
 * Needed finishers for a roster of `rosterSize`: a roster of 1 or 2 needs everyone,
 * a larger roster needs all but one.
 */
export function neededFinishers(rosterSize: number): number {
  return rosterSize <= 2 ? rosterSize : rosterSize - 1;
}

export type GroupStreakState = {
  streak: number;
  paused: boolean;
  lastEvaluatedDate: string | null;
};

export type GroupDay = {
  /** Group-local calendar day, YYYY-MM-DD. */
  date: string;
  /** Eligible roster for that day (see Global Constraints). */
  rosterSize: number;
  /** Members on that roster who finished a qualifying activity that day. */
  finishers: number;
};

/**
 * Applies the group streak rules to `days` (ascending order). A day with an empty roster is
 * skipped; `lastEvaluatedDate` still advances to the last day passed.
 * - met → streak + 1, not paused
 * - missed with streak 0 → stays 0, not paused (nothing to protect)
 * - missed, not paused → paused (streak kept)
 * - missed, already paused → streak 0, not paused
 */
export function evaluateDays(state: GroupStreakState, days: GroupDay[]): GroupStreakState {
  let { streak, paused } = state;

  for (const day of days) {
    if (day.rosterSize === 0) {
      continue;
    }
    if (day.finishers >= neededFinishers(day.rosterSize)) {
      streak += 1;
      paused = false;
    } else if (streak === 0) {
      // Nothing to protect at 0: stay at 0, not paused.
      paused = false;
    } else if (!paused) {
      paused = true;
    } else {
      streak = 0;
      paused = false;
    }
  }

  const last = days.length > 0 ? days[days.length - 1].date : state.lastEvaluatedDate;
  return { streak, paused, lastEvaluatedDate: last };
}
