export type YesterdaySummary = { rosterSize: number; finishers: number; needed: number };

/**
 * Explains what happened on the group's previous day. `streak` and `paused` are the stored
 * (evaluated) state. Returns null when there is nothing to explain (no summary or empty roster).
 */
export function yesterdayMessage(
  summary: YesterdaySummary | null,
  state: { streak: number; paused: boolean },
): string | null {
  if (!summary || summary.rosterSize === 0) return null;
  const { rosterSize: r, finishers: f, needed: n } = summary;
  if (f >= n) return `Yesterday: ${f} of ${r} finished ✓`;
  if (state.paused) {
    return `Yesterday only ${f} of ${r} finished (${n} needed), so the streak is paused. Finish today to keep it — another short day resets it.`;
  }
  if (state.streak === 0) {
    return `Yesterday only ${f} of ${r} finished (${n} needed). The group streak reset — start a new one today.`;
  }
  return null;
}

/** Progress line for a paused group today; null when the group is not paused or has no roster. */
export function atRiskLine(paused: boolean, finishers: number, needed: number, rosterSize: number): string | null {
  if (!paused || rosterSize === 0) return null;
  if (finishers >= needed) return "Safe for today ✓";
  return `At risk — ${needed - finishers} more needed today`;
}
