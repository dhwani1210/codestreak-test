import { describe, expect, test } from "vitest";
import { safeNextPath } from "@/lib/safe-next";

describe("safeNextPath", () => {
  test("keeps same-site relative paths", () => {
    expect(safeNextPath("/learn")).toBe("/learn");
    expect(safeNextPath("/lesson/a?x=1")).toBe("/lesson/a?x=1");
  });

  test.each([
    null,
    "",
    "learn",
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "javascript:alert(1)",
  ])("rejects %s", (value) => {
    expect(safeNextPath(value)).toBeNull();
  });
});
