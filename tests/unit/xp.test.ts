import { describe, expect, test } from "vitest";
import { passMark, scoreLesson, scoreLevelTest, scorePractice } from "@/rules/xp";

describe("scorePractice", () => {
  test("5 XP per correct answer, no bonuses", () => {
    expect(scorePractice([true, true, true])).toBe(15);
    expect(scorePractice([true, false, true])).toBe(10);
    expect(scorePractice([false])).toBe(0);
    expect(scorePractice([])).toBe(0);
  });
});

describe("scoreLevelTest", () => {
  test("awards 10 per correct answer only on the first pass", () => {
    const r = [true, true, true, true, true, true, true, false];
    expect(scoreLevelTest(r, { passed: true, firstPass: true })).toBe(70);
    expect(scoreLevelTest(r, { passed: true, firstPass: false })).toBe(0);
    expect(scoreLevelTest(r, { passed: false, firstPass: true })).toBe(0);
    expect(scoreLevelTest([], { passed: true, firstPass: true })).toBe(0);
  });
  test("passMark is 80% rounded up", () => {
    expect(passMark(8)).toBe(7);
    expect(passMark(10)).toBe(8);
    expect(passMark(5)).toBe(4);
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
