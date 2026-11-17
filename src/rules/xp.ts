const XP_PER_CORRECT = 10;
const COMBO_BONUS = 5;
const PERFECT_BONUS = 10;
const COMBO_START = 3;

/**
 * Scores a lesson from per-answer correctness, in order.
 * 10 XP per correct answer; +5 for each correct answer that is the 3rd or later
 * in an unbroken run of correct answers; +10 if every answer is correct.
 */
export function scoreLesson(results: boolean[]): number {
  let xp = 0;
  let run = 0;

  for (const correct of results) {
    if (!correct) {
      run = 0;
      continue;
    }
    run += 1;
    xp += XP_PER_CORRECT;
    if (run >= COMBO_START) {
      xp += COMBO_BONUS;
    }
  }

  if (results.length > 0 && results.every(Boolean)) {
    xp += PERFECT_BONUS;
  }

  return xp;
}

const LEVEL_TEST_PASS_RATIO = 0.8;

/** A level test asks at most this many questions, sampled from the level's pool. */
export const LEVEL_TEST_MAX_QUESTIONS = 8;

/** Correct answers needed to pass a level test of `total` questions (80%, rounded up). */
export function passMark(total: number): number {
  return Math.ceil(total * LEVEL_TEST_PASS_RATIO);
}

/** Level test XP: 10 per correct answer, only on the first PASS of that level's test; a fail or a repeat pass earns 0. */
export function scoreLevelTest(
  results: boolean[],
  { passed, firstPass }: { passed: boolean; firstPass: boolean },
): number {
  return passed && firstPass ? results.filter(Boolean).length * XP_PER_CORRECT : 0;
}

const XP_PER_PRACTICE_CORRECT = 5;

/** Practice and mistakes-review XP: 5 per correct answer, no bonuses. */
export function scorePractice(results: boolean[]): number {
  return results.filter(Boolean).length * XP_PER_PRACTICE_CORRECT;
}
