import { describe, expect, it } from "vitest";
import { groupTimeZones, timeZoneLabel } from "@/lib/time-zones";

describe("groupTimeZones", () => {
  const all = ["Europe/London", "America/New_York", "Asia/Tokyo", "UTC", "Etc/GMT+1", "Atlantic/Azores", "Africa/Cairo", "Australia/Sydney", "Pacific/Auckland", "America/Chicago"];

  it("puts the detected zone and UTC first in Suggested, without repeating them below", () => {
    const groups = groupTimeZones(all, ["Europe/London", "UTC"]);
    expect(groups[0]).toEqual({ label: "Suggested", zones: ["Europe/London", "UTC"] });
    const rest = groups.slice(1).flatMap((g) => g.zones);
    expect(rest).not.toContain("Europe/London");
    expect(rest).not.toContain("UTC");
  });

  it("groups by region in a fixed order, with everything else under Other", () => {
    const groups = groupTimeZones(all, ["UTC"]);
    expect(groups.map((g) => g.label)).toEqual(["Suggested", "Africa", "America", "Asia", "Australia", "Europe", "Pacific", "Other"]);
    expect(groups.find((g) => g.label === "America")?.zones).toEqual(["America/Chicago", "America/New_York"]);
    expect(groups.find((g) => g.label === "Other")?.zones).toEqual(["Atlantic/Azores", "Etc/GMT+1"]);
  });

  it("deduplicates suggestions, ignores empty ones and drops empty groups", () => {
    const groups = groupTimeZones(["UTC", "Asia/Tokyo"], ["UTC", null, "UTC", ""]);
    expect(groups).toEqual([
      { label: "Suggested", zones: ["UTC"] },
      { label: "Asia", zones: ["Asia/Tokyo"] },
    ]);
  });

  it("keeps a suggested zone the browser list lacks", () => {
    expect(groupTimeZones(["UTC"], ["Mars/Base", "UTC"])[0].zones).toEqual(["Mars/Base", "UTC"]);
  });
});

describe("timeZoneLabel", () => {
  it("shows underscores as spaces", () => {
    expect(timeZoneLabel("America/Argentina/Buenos_Aires")).toBe("America/Argentina/Buenos Aires");
  });
});
