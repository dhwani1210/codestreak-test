import { createHash } from "node:crypto";
import type { PublicQuestion } from "@/content/schema";

/** Deterministic per seed: the same order on every resume. */
export function seededShuffle<T>(items: T[], seed: string): T[] {
  const digest = createHash("sha256").update(seed).digest();
  let state = digest.readUInt32BE(0);
  const next = () => {
    // mulberry32
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Display order of a question's choices (including review_ai reasons) is shuffled per seed so
 * the right answer's position carries no signal. Choice ids are unchanged, so grading is
 * unaffected.
 */
export function shuffleChoices(
  q: PublicQuestion,
  seed: string,
): PublicQuestion {
  if (q.choices) q.choices = seededShuffle(q.choices, seed);
  return q;
}
