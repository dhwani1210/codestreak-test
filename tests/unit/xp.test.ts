import { describe, expect, test } from "vitest";
import { scoreLesson, scoreLevelTest } from "@/rules/xp";

describe("scoreLevelTest", () => {
  test("awards 10 per correct answer on the first pass only", () => {
    const r = [true, true, true, true, true, true, true, false];
    expect(scoreLevelTest(r, true)).toBe(70);
    expect(scoreLevelTest(r, false)).toBe(0);
    expect(scoreLevelTest([], true)).toBe(0);
  });
});

describe("scoreLesson", () => {
  test("three correct answers earn combo and perfect bonuses", () => {
    expect(scoreLesson([true, true, true])).toBe(45); // 30 + 5 combo + 10 perfect
  });

  test("a broken run earns no combo or perfect bonus", () => {
    expect(scoreLesson([true, false, true])).toBe(20);
  });

  test("all wrong earns nothing", () => {
    expect(scoreLesson([false, false, false])).toBe(0);
  });

  test("longer lessons keep adding combo bonuses", () => {
    expect(scoreLesson([true, true, true, true])).toBe(60); // 40 + 5 + 5 combo + 10 perfect
  });

  test("empty lesson earns nothing", () => {
    expect(scoreLesson([])).toBe(0);
  });
});
