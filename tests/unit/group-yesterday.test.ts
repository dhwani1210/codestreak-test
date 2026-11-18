import { describe, expect, it } from "vitest";
import { atRiskLine, yesterdayMessage } from "@/rules/group-yesterday";

const short = { rosterSize: 4, finishers: 2, needed: 3 };

describe("yesterdayMessage", () => {
  it("explains a pause", () => {
    expect(yesterdayMessage(short, { streak: 5, paused: true })).toBe(
      "Yesterday only 2 of 4 finished (3 needed), so the streak is paused. Finish today to keep it — another short day resets it.",
    );
  });
  it("explains a reset", () => {
    expect(yesterdayMessage(short, { streak: 0, paused: false })).toBe(
      "Yesterday only 2 of 4 finished (3 needed). The group streak reset — start a new one today.",
    );
  });
  it("confirms a met day", () => {
    expect(yesterdayMessage({ rosterSize: 4, finishers: 3, needed: 3 }, { streak: 6, paused: false })).toBe(
      "Yesterday: 3 of 4 finished ✓",
    );
  });
  it("says nothing for an empty roster or no summary", () => {
    expect(yesterdayMessage({ rosterSize: 0, finishers: 0, needed: 0 }, { streak: 0, paused: false })).toBeNull();
    expect(yesterdayMessage(null, { streak: 0, paused: false })).toBeNull();
  });
});

describe("atRiskLine", () => {
  it("counts down and then is safe", () => {
    expect(atRiskLine(true, 0, 3, 4)).toBe("At risk — 3 more needed today");
    expect(atRiskLine(true, 2, 3, 4)).toBe("At risk — 1 more needed today");
    expect(atRiskLine(true, 3, 3, 4)).toBe("Safe for today ✓");
  });
  it("is absent when not paused or no roster", () => {
    expect(atRiskLine(false, 0, 3, 4)).toBeNull();
    expect(atRiskLine(true, 0, 0, 0)).toBeNull();
  });
});
