import { describe, expect, test } from "vitest";
import { isCorrect } from "@/rules/check";

describe("isCorrect", () => {
  test("choice answers match on choiceId", () => {
    expect(isCorrect({ kind: "choice", choiceId: "b" }, { kind: "choice", choiceId: "b" })).toBe(true);
    expect(isCorrect({ kind: "choice", choiceId: "b" }, { kind: "choice", choiceId: "c" })).toBe(false);
  });

  test("line answers match on line number", () => {
    expect(isCorrect({ kind: "line", line: 4 }, { kind: "line", line: 3 })).toBe(false);
    expect(isCorrect({ kind: "line", line: 4 }, { kind: "line", line: 4 })).toBe(true);
  });

  test("approve ignores reasonId", () => {
    expect(
      isCorrect(
        { kind: "review", verdict: "approve" },
        { kind: "review", verdict: "approve", reasonId: "x" },
      ),
    ).toBe(true);
  });

  test("request_changes must match reasonId", () => {
    expect(
      isCorrect(
        { kind: "review", verdict: "request_changes", reasonId: "c" },
        { kind: "review", verdict: "request_changes", reasonId: "a" },
      ),
    ).toBe(false);
    expect(
      isCorrect(
        { kind: "review", verdict: "request_changes", reasonId: "c" },
        { kind: "review", verdict: "request_changes", reasonId: "c" },
      ),
    ).toBe(true);
  });

  test("review verdict must match", () => {
    expect(
      isCorrect(
        { kind: "review", verdict: "approve" },
        { kind: "review", verdict: "request_changes", reasonId: "a" },
      ),
    ).toBe(false);
  });

  test("mismatched kinds are never correct", () => {
    expect(isCorrect({ kind: "choice", choiceId: "b" }, { kind: "line", line: 2 })).toBe(false);
  });
});
