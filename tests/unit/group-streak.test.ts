import { describe, expect, test } from "vitest";
import {
  evaluateDays,
  neededFinishers,
  type GroupDay,
  type GroupStreakState,
} from "@/rules/group-streak";

const fresh: GroupStreakState = { streak: 0, paused: false, lastEvaluatedDate: null };

/** A day with a roster of 3 (needs 2 finishers). */
const met = (date: string): GroupDay => ({ date, rosterSize: 3, finishers: 2 });
const missed = (date: string): GroupDay => ({ date, rosterSize: 3, finishers: 1 });

describe("neededFinishers", () => {
  test.each([
    [1, 1],
    [2, 2],
    [3, 2],
    [4, 3],
    [5, 4],
  ])("roster of %i needs %i finishers", (rosterSize, needed) =>
    expect(neededFinishers(rosterSize)).toBe(needed),
  );
});

describe("evaluateDays", () => {
  test("a met day from 0 → streak 1", () =>
    expect(evaluateDays(fresh, [met("2026-12-01")])).toEqual({
      streak: 1,
      paused: false,
      lastEvaluatedDate: "2026-12-01",
    }));

  test("a missed day at streak 0 does not pause", () =>
    expect(evaluateDays(fresh, [missed("2026-12-01")])).toEqual({
      streak: 0,
      paused: false,
      lastEvaluatedDate: "2026-12-01",
    }));

  test("met then missed → streak 1, paused (value kept)", () =>
    expect(evaluateDays(fresh, [met("2026-12-01"), missed("2026-12-02")])).toEqual({
      streak: 1,
      paused: true,
      lastEvaluatedDate: "2026-12-02",
    }));

  test("met, missed, met → streak 2, not paused", () =>
    expect(
      evaluateDays(fresh, [met("2026-12-01"), missed("2026-12-02"), met("2026-12-03")]),
    ).toEqual({ streak: 2, paused: false, lastEvaluatedDate: "2026-12-03" }));

  test("met, missed, missed → streak 0, not paused", () =>
    expect(
      evaluateDays(fresh, [met("2026-12-01"), missed("2026-12-02"), missed("2026-12-03")]),
    ).toEqual({ streak: 0, paused: false, lastEvaluatedDate: "2026-12-03" }));

  test("pause then reset: [missed] from 5 → paused, [missed, missed] → 0, [missed, met] → 6", () => {
    const start: GroupStreakState = { streak: 5, paused: false, lastEvaluatedDate: "2026-11-30" };

    const once = evaluateDays(start, [missed("2026-12-01")]);
    expect(once).toEqual({ streak: 5, paused: true, lastEvaluatedDate: "2026-12-01" });

    const twice = evaluateDays(start, [missed("2026-12-01"), missed("2026-12-02")]);
    expect(twice).toEqual({ streak: 0, paused: false, lastEvaluatedDate: "2026-12-02" });

    const recovered = evaluateDays(start, [missed("2026-12-01"), met("2026-12-02")]);
    expect(recovered).toEqual({ streak: 6, paused: false, lastEvaluatedDate: "2026-12-02" });
  });

  test("an empty-roster day is skipped but still advances lastEvaluatedDate", () =>
    expect(
      evaluateDays({ streak: 3, paused: true, lastEvaluatedDate: "2026-11-30" }, [
        { date: "2026-12-01", rosterSize: 0, finishers: 0 },
      ]),
    ).toEqual({ streak: 3, paused: true, lastEvaluatedDate: "2026-12-01" }));

  test("an empty-roster day between met days does not break the chain", () =>
    expect(
      evaluateDays(fresh, [
        met("2026-12-01"),
        { date: "2026-12-02", rosterSize: 0, finishers: 0 },
        met("2026-12-03"),
      ]),
    ).toEqual({ streak: 2, paused: false, lastEvaluatedDate: "2026-12-03" }));

  test("no days → state unchanged", () => {
    const state: GroupStreakState = { streak: 4, paused: true, lastEvaluatedDate: "2026-11-30" };
    expect(evaluateDays(state, [])).toEqual(state);
  });

  test("a roster of 5 needs 4 finishers", () => {
    const day = { date: "2026-12-01", rosterSize: 5, finishers: 3 };
    expect(evaluateDays({ ...fresh, streak: 2 }, [day])).toEqual({
      streak: 2,
      paused: true,
      lastEvaluatedDate: "2026-12-01",
    });
    expect(evaluateDays(fresh, [{ ...day, finishers: 4 }]).streak).toBe(1);
  });
});
