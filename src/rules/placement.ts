/**
 * Start level from a placement score: 1 plus the number of consecutive levels, from Level 1,
 * in which the learner got all `perLevel` questions right. Never above `highestPublished`, never below 1.
 */
export function recommendLevel(
  correctByLevel: Map<number, number>,
  perLevel: number,
  highestPublished: number,
): number {
  let level = 1;
  while ((correctByLevel.get(level) ?? 0) >= perLevel) level++;
  return Math.max(1, Math.min(level, highestPublished));
}
