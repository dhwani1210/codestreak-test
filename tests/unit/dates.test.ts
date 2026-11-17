import { describe, expect, test } from "vitest";
import { addDays, toLocalDate } from "@/rules/dates";

describe("toLocalDate", () => {
  test("uses the viewer's time zone for the calendar date", () => {
    expect(toLocalDate(new Date("2026-12-01T04:30:00Z"), "America/Toronto")).toBe("2026-11-30");
    expect(toLocalDate(new Date("2026-12-01T04:30:00Z"), "Asia/Kolkata")).toBe("2026-12-01");
  });
});

describe("addDays", () => {
  test("crosses month and year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });
});
