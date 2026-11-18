/** "1 day", "2 days". Pass `plural` for irregular forms. */
export function pluralize(n: number, singular: string, plural = `${singular}s`): string {
  return `${n} ${n === 1 ? singular : plural}`;
}
