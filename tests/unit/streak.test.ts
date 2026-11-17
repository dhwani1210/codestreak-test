import { describe, expect, test } from "vitest";
import { applyCompletion, displayStreak, type StreakState } from "@/rules/streak";

describe("applyCompletion", () => {
  const fresh: StreakState = { current: 0, longest: 0, lastCompletedDate: null };

  test("first completion → 1", () =>
    expect(applyCompletion(fresh, "2026-12-05")).toEqual({
      state: { current: 1, longest: 1, lastCompletedDate: "2026-12-05" },
      increased: true,
    }));

  test("consecutive day → +1", () =>
    expect(
      applyCompletion({ current: 4, longest: 4, lastCompletedDate: "2026-12-04" }, "2026-12-05").state.current,
    ).toBe(5));

  test("missed day → back to 1, longest kept", () =>
    expect(
      applyCompletion({ current: 9, longest: 9, lastCompletedDate: "2026-12-02" }, "2026-12-05").state,
    ).toEqual({ current: 1, longest: 9, lastCompletedDate: "2026-12-05" }));

  test("same day twice → unchanged", () => {
    const s = { current: 3, longest: 5, lastCompletedDate: "2026-12-05" };
    expect(applyCompletion(s, "2026-12-05")).toEqual({ state: s, increased: false });
  });

  test("date before last completion (time-zone moved back) → unchanged", () => {
    const s = { current: 3, longest: 5, lastCompletedDate: "2026-12-05" };
    expect(applyCompletion(s, "2026-12-04")).toEqual({ state: s, increased: false });
  });
});

describe("displayStreak", () => {
  test("shows current streak while today or yesterday is completed, else 0", () => {
    const s = { current: 6, longest: 6, lastCompletedDate: "2026-12-04" };
    expect(displayStreak(s, "2026-12-05")).toBe(6);
    expect(displayStreak(s, "2026-12-06")).toBe(0);
  });
});
