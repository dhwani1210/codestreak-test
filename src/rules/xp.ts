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

/** Level test XP: 10 per correct answer, only the first time the learner passes that level's test. */
export function scoreLevelTest(results: boolean[], firstPass: boolean): number {
  return firstPass ? results.filter(Boolean).length * XP_PER_CORRECT : 0;
}
