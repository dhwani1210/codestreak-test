import { describe, expect, it } from "vitest";
import { recommendLevel } from "@/rules/placement";

describe("recommendLevel", () => {
  it("recommends Level 1 when everything is wrong", () => {
    expect(recommendLevel(new Map(), 2, 4)).toBe(1);
  });
  it("stops at the first level that is not fully correct", () => {
    expect(recommendLevel(new Map([[1, 2], [2, 1], [3, 2]]), 2, 4)).toBe(2);
  });
  it("is capped at the highest published level", () => {
    expect(recommendLevel(new Map([[1, 2], [2, 2], [3, 2], [4, 2]]), 2, 2)).toBe(2);
  });
  it("is never below 1, even with nothing published", () => {
    expect(recommendLevel(new Map([[1, 2]]), 2, 0)).toBe(1);
  });
});
