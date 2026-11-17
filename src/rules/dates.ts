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

/** Adds a number of days to a YYYY-MM-DD date string, returning a YYYY-MM-DD string. */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return shifted.toISOString().slice(0, 10);
}
