export type CodeSegment = { text: string; code: boolean };

/** Split on backticks: odd-indexed segments are inline code. An unmatched trailing backtick stays literal. */
export function splitInlineCode(input: string): CodeSegment[] {
  const parts = input.split("`");
  if (parts.length % 2 === 0) {
    // Unbalanced: merge the last two parts back with the literal backtick.
    const last = parts.pop()!;
    parts[parts.length - 1] += "`" + last;
  }
  return parts
    .map((text, i) => ({ text, code: i % 2 === 1 }))
    .filter((s) => s.text !== "");
}
