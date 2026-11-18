import { describe, expect, test } from "vitest";
import { applyCompletion, displayStreak, isStreakFrozen, MAX_FREEZES, type StreakState } from "@/rules/streak";

describe("applyCompletion", () => {
  const fresh: StreakState = { current: 0, longest: 0, lastCompletedDate: null, freezes: 0 };

  test("first completion → 1", () =>
    expect(applyCompletion(fresh, "2026-12-05")).toEqual({
      state: { current: 1, longest: 1, lastCompletedDate: "2026-12-05", freezes: 0 },
      increased: true,
      freezesUsed: 0,
      freezeEarned: false,
    }));

  test("consecutive day → +1", () =>
    expect(
      applyCompletion(
        { current: 4, longest: 4, lastCompletedDate: "2026-12-04", freezes: 0 },
        "2026-12-05",
      ).state.current,
    ).toBe(5));

  test("missed day → back to 1, longest kept", () =>
    expect(
      applyCompletion(
        { current: 9, longest: 9, lastCompletedDate: "2026-12-02", freezes: 0 },
        "2026-12-05",
      ).state,
    ).toEqual({ current: 1, longest: 9, lastCompletedDate: "2026-12-05", freezes: 0 }));

  test("same day twice → unchanged", () => {
    const s = { current: 3, longest: 5, lastCompletedDate: "2026-12-05", freezes: 1 };
    expect(applyCompletion(s, "2026-12-05")).toEqual({
      state: s,
      increased: false,
      freezesUsed: 0,
      freezeEarned: false,
    });
  });

  test("date before last completion (time-zone moved back) → unchanged", () => {
    const s = { current: 3, longest: 5, lastCompletedDate: "2026-12-05", freezes: 1 };
    expect(applyCompletion(s, "2026-12-04")).toEqual({
      state: s,
      increased: false,
      freezesUsed: 0,
      freezeEarned: false,
    });
  });

  test("missed 1 day with 1 freeze → continues, freeze used", () =>
    expect(
      applyCompletion(
        { current: 5, longest: 5, lastCompletedDate: "2026-12-03", freezes: 1 },
        "2026-12-05",
      ),
    ).toEqual({
      state: { current: 6, longest: 6, lastCompletedDate: "2026-12-05", freezes: 0 },
      increased: true,
      freezesUsed: 1,
      freezeEarned: false,
    }));

  test("missed 2 days with 2 freezes → continues, both freezes used", () =>
    expect(
      applyCompletion(
        { current: 5, longest: 5, lastCompletedDate: "2026-12-02", freezes: 2 },
        "2026-12-05",
      ),
    ).toEqual({
      state: { current: 6, longest: 6, lastCompletedDate: "2026-12-05", freezes: 0 },
      increased: true,
      freezesUsed: 2,
      freezeEarned: false,
    }));

  test("missed 3 days with 2 freezes → resets to 1, freezes not consumed", () =>
    expect(
      applyCompletion(
        { current: 5, longest: 5, lastCompletedDate: "2026-12-02", freezes: 2 },
        "2026-12-06",
      ),
    ).toEqual({
      state: { current: 1, longest: 5, lastCompletedDate: "2026-12-06", freezes: 2 },
      increased: true,
      freezesUsed: 0,
      freezeEarned: false,
    }));

  test("reaching a multiple of 7 earns a freeze", () =>
    expect(
      applyCompletion(
        { current: 6, longest: 6, lastCompletedDate: "2026-12-04", freezes: 0 },
        "2026-12-05",
      ),
    ).toEqual({
      state: { current: 7, longest: 7, lastCompletedDate: "2026-12-05", freezes: 1 },
      increased: true,
      freezesUsed: 0,
      freezeEarned: true,
    }));

  test("reaching 14 with 2 freezes held → stays at 2, no freeze earned", () =>
    expect(
      applyCompletion(
        { current: 13, longest: 13, lastCompletedDate: "2026-12-04", freezes: 2 },
        "2026-12-05",
      ),
    ).toEqual({
      state: { current: 14, longest: 14, lastCompletedDate: "2026-12-05", freezes: MAX_FREEZES },
      increased: true,
      freezesUsed: 0,
      freezeEarned: false,
    }));

  test("a multiple of 7 reached by bridging a missed day with a freeze earns one", () =>
    expect(
      applyCompletion(
        { current: 6, longest: 6, lastCompletedDate: "2026-12-03", freezes: 1 },
        "2026-12-05",
      ),
    ).toEqual({
      state: { current: 7, longest: 7, lastCompletedDate: "2026-12-05", freezes: 1 },
      increased: true,
      freezesUsed: 1,
      freezeEarned: true,
    }));

  test("restart to 1 never earns a freeze", () =>
    expect(
      applyCompletion(
        { current: 20, longest: 20, lastCompletedDate: "2026-12-01", freezes: 0 },
        "2026-12-05",
      ).freezeEarned,
    ).toBe(false));
});

describe("displayStreak", () => {
  test("shows current streak while today or yesterday is completed, else 0", () => {
    const s = { current: 6, longest: 6, lastCompletedDate: "2026-12-04", freezes: 0 };
    expect(displayStreak(s, "2026-12-05")).toBe(6);
    expect(displayStreak(s, "2026-12-06")).toBe(0);
  });

  test("no completion yet → 0", () =>
    expect(
      displayStreak({ current: 0, longest: 0, lastCompletedDate: null, freezes: 0 }, "2026-12-05"),
    ).toBe(0));

  test("completed today → current", () =>
    expect(
      displayStreak(
        { current: 2, longest: 4, lastCompletedDate: "2026-12-05", freezes: 0 },
        "2026-12-05",
      ),
    ).toBe(2));

  test("last completion after today (time zone moved west) → current", () =>
    expect(
      displayStreak(
        { current: 3, longest: 3, lastCompletedDate: "2026-12-06", freezes: 0 },
        "2026-12-05",
      ),
    ).toBe(3));

  test("works across month boundaries", () => {
    const s = { current: 5, longest: 5, lastCompletedDate: "2026-11-30", freezes: 0 };
    expect(displayStreak(s, "2026-12-01")).toBe(5);
    expect(displayStreak(s, "2026-12-02")).toBe(0);
  });

  test("a held freeze keeps the displayed streak alive over a missed day", () => {
    const s = { current: 6, longest: 6, lastCompletedDate: "2026-12-02", freezes: 2 };
    expect(displayStreak(s, "2026-12-05")).toBe(6);
  });

  test("with only 1 freeze, 2 missed days end the displayed streak", () => {
    const s = { current: 6, longest: 6, lastCompletedDate: "2026-12-02", freezes: 1 };
    expect(displayStreak(s, "2026-12-05")).toBe(0);
  });
});

import { endedStreak } from "@/rules/streak";

describe("endedStreak", () => {
  const base: StreakState = { current: 5, longest: 8, lastCompletedDate: "2026-12-01", freezes: 0 };
  test("streak alive → null", () => expect(endedStreak(base, "2026-12-02")).toBeNull());
  test("broken → the length that ended", () => expect(endedStreak(base, "2026-12-04")).toBe(5));
  test("freeze still covers the gap → null", () =>
    expect(endedStreak({ ...base, freezes: 1 }, "2026-12-03")).toBeNull());
  test("new learner → null", () =>
    expect(endedStreak({ current: 0, longest: 0, lastCompletedDate: null, freezes: 0 }, "2026-12-04")).toBeNull());
  test("freeze boundary: last = today-2, no freeze → ended", () =>
    expect(endedStreak({ ...base, lastCompletedDate: "2026-12-02" }, "2026-12-04")).toBe(5));
  test("freeze boundary: last = today-2, one freeze → not ended", () =>
    expect(endedStreak({ ...base, lastCompletedDate: "2026-12-02", freezes: 1 }, "2026-12-04")).toBeNull());
});

describe("isStreakFrozen", () => {
  const base = { current: 5, longest: 5 };
  test("completed today → false", () =>
    expect(isStreakFrozen({ ...base, lastCompletedDate: "2026-12-05", freezes: 1 }, "2026-12-05")).toBe(false));
  test("completed yesterday → false", () =>
    expect(isStreakFrozen({ ...base, lastCompletedDate: "2026-12-04", freezes: 1 }, "2026-12-05")).toBe(false));
  test("missed 1 day with 1 freeze → true", () =>
    expect(isStreakFrozen({ ...base, lastCompletedDate: "2026-12-03", freezes: 1 }, "2026-12-05")).toBe(true));
  test("missed 1 day with 0 freezes → false (streak ended)", () =>
    expect(isStreakFrozen({ ...base, lastCompletedDate: "2026-12-03", freezes: 0 }, "2026-12-05")).toBe(false));
  test("missed 2 days with 2 freezes → true", () =>
    expect(isStreakFrozen({ ...base, lastCompletedDate: "2026-12-02", freezes: 2 }, "2026-12-05")).toBe(true));
  test("missed more days than freezes → false", () =>
    expect(isStreakFrozen({ ...base, lastCompletedDate: "2026-12-01", freezes: 2 }, "2026-12-05")).toBe(false));
  test("null lastCompletedDate → false", () =>
    expect(isStreakFrozen({ current: 0, longest: 0, lastCompletedDate: null, freezes: 2 }, "2026-12-05")).toBe(false));
});
