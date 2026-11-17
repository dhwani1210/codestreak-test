const dayFormatter = (timeZone: string) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

/** Returns the calendar date (YYYY-MM-DD) of an instant as seen in the given IANA time zone. */
export function toLocalDate(instant: Date, timeZone: string): string {
  return dayFormatter(timeZone).format(instant);
}

/**
 * The UTC instant at which calendar day `date` (YYYY-MM-DD) begins in `timeZone`: the earliest
 * instant whose local date is `date`. Binary-searches the local-date flip within +-15h of UTC midnight.
 */
export function startOfLocalDay(date: string, timeZone: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  const midnightUtc = Date.UTC(year, month - 1, day);
  let lo = midnightUtc - 15 * 3_600_000; // local date is before `date`
  let hi = midnightUtc + 15 * 3_600_000; // local date is on or after `date`
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (toLocalDate(new Date(mid), timeZone) >= date) {
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return new Date(hi);
}

/** Adds a number of days to a YYYY-MM-DD date string, returning a YYYY-MM-DD string. */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return shifted.toISOString().slice(0, 10);
}
