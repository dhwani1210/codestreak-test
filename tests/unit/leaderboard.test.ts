import { describe, expect, test } from "vitest";
import { formatWeek } from "@/components/Leaderboard";

describe("formatWeek", () => {
  test("same month", () =>
    expect(formatWeek({ start: "2026-11-16", end: "2026-11-22" })).toBe("Mon 16 – Sun 22 Nov"));
  test("cross month", () =>
    expect(formatWeek({ start: "2026-11-30", end: "2026-12-06" })).toBe("Mon 30 Nov – Sun 6 Dec"));
});
