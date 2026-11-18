import { describe, expect, it } from "vitest";
import { pluralize } from "@/lib/plural";

describe("pluralize", () => {
  it("uses singular for exactly 1", () => {
    expect(pluralize(1, "day")).toBe("1 day");
    expect(pluralize(1, "lesson")).toBe("1 lesson");
    expect(pluralize(1, "streak freeze")).toBe("1 streak freeze");
  });
  it("uses plural for 0 and many", () => {
    expect(pluralize(0, "day")).toBe("0 days");
    expect(pluralize(2, "freeze")).toBe("2 freezes");
  });
  it("supports irregular plurals", () => {
    expect(pluralize(2, "person", "people")).toBe("2 people");
  });
});
