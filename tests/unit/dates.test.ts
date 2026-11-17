import { describe, expect, test } from "vitest";
import { addDays, startOfLocalDay, toLocalDate } from "@/rules/dates";

describe("startOfLocalDay", () => {
  test("fixed-offset and half-hour zones", () => {
    expect(startOfLocalDay("2026-06-10", "UTC").toISOString()).toBe("2026-06-10T00:00:00.000Z");
    expect(startOfLocalDay("2026-06-10", "Asia/Kolkata").toISOString()).toBe("2026-06-09T18:30:00.000Z");
    expect(startOfLocalDay("2026-06-10", "America/Toronto").toISOString()).toBe("2026-06-10T04:00:00.000Z");
  });

  test("Toronto spring-forward day (2026-03-08) is 23 hours long", () => {
    const start = startOfLocalDay("2026-03-08", "America/Toronto");
    const next = startOfLocalDay("2026-03-09", "America/Toronto");
    expect(start.toISOString()).toBe("2026-03-08T05:00:00.000Z");
    expect(next.toISOString()).toBe("2026-03-09T04:00:00.000Z");
    expect((next.getTime() - start.getTime()) / 3_600_000).toBe(23);
  });

  test("Toronto fall-back day (2026-11-01) is 25 hours long", () => {
    const start = startOfLocalDay("2026-11-01", "America/Toronto");
    const next = startOfLocalDay("2026-11-02", "America/Toronto");
    expect(start.toISOString()).toBe("2026-11-01T04:00:00.000Z");
    expect(next.toISOString()).toBe("2026-11-02T05:00:00.000Z");
    expect((next.getTime() - start.getTime()) / 3_600_000).toBe(25);
  });

  test("is the exact flip instant", () => {
    const start = startOfLocalDay("2026-11-01", "America/Toronto");
    expect(toLocalDate(new Date(start.getTime() - 1), "America/Toronto")).toBe("2026-10-31");
    expect(toLocalDate(start, "America/Toronto")).toBe("2026-11-01");
  });
});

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
