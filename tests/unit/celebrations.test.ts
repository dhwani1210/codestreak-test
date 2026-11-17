import { describe, expect, it } from "vitest";
import { celebrationsFor } from "@/rules/celebrations";

const base = {
  unitCompleted: false,
  levelCompleted: false,
  streakBefore: 0,
  streakAfter: 0,
  freezeEarned: false,
  courseCompleteFirstTime: false,
};

describe("celebrationsFor", () => {
  it("fires streak_7 when crossing 7", () => {
    expect(celebrationsFor({ ...base, streakBefore: 6, streakAfter: 7 })).toEqual(["streak_7"]);
  });
  it("does not fire when staying at or past a milestone", () => {
    expect(celebrationsFor({ ...base, streakBefore: 7, streakAfter: 7 })).toEqual([]);
    expect(celebrationsFor({ ...base, streakBefore: 7, streakAfter: 8 })).toEqual([]);
  });
  it("fires 30 and 100", () => {
    expect(celebrationsFor({ ...base, streakBefore: 29, streakAfter: 30 })).toEqual(["streak_30"]);
    expect(celebrationsFor({ ...base, streakBefore: 99, streakAfter: 100 })).toEqual(["streak_100"]);
  });
  it("does not fire when the streak reset", () => {
    expect(celebrationsFor({ ...base, streakBefore: 10, streakAfter: 1 })).toEqual([]);
  });
  it("fires level_unlocked when a level test unlocked a level", () => {
    expect(celebrationsFor({ ...base, levelUnlocked: true })).toEqual(["level_unlocked"]);
    expect(celebrationsFor({ ...base, levelUnlocked: false })).toEqual([]);
  });
  it("combines unit, level, freeze and course", () => {
    expect(
      celebrationsFor({
        unitCompleted: true,
        levelCompleted: true,
        streakBefore: 6,
        streakAfter: 7,
        freezeEarned: true,
        courseCompleteFirstTime: true,
      }),
    ).toEqual(["unit_complete", "level_complete", "streak_7", "freeze_earned", "course_complete"]);
  });
});
