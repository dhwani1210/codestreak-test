import { describe, expect, test } from "vitest";
import { loadCourse } from "@/content/load";
import { validateCourse } from "@/content/validate";

const bad = (name: string) => loadCourse(`tests/fixtures/content-bad/${name}`);

describe("real content", () => {
  test("loads 4 lessons for l1-u1 and validates cleanly", async () => {
    const c = await loadCourse();
    const unit = c.course.levels[0].units.find((u) => u.id === "l1-u1");
    expect(unit?.lessons).toHaveLength(4);
    expect(c.lessons.size).toBe(4);
    expect(validateCourse(c)).toEqual([]);
  });
});

describe("validateCourse errors", () => {
  const cases: [string, string][] = [
    ["duplicate-id", "duplicate question id"],
    ["bad-choice", 'answer choice "z" not in choices'],
    ["bad-line", "line 9 out of range (5 lines)"],
    ["kind-mismatch", "answer kind line does not match type predict_output"],
    ["missing-lesson", 'lesson "missing" listed in course.yaml has no file'],
    ["wrong-count", "lesson must have exactly 3 questions"],
    ["review-no-reason", "review_ai request_changes answer needs reasonId"],
  ];
  test.each(cases)("%s -> %s", async (fixture, message) => {
    const errors = validateCourse(await bad(fixture));
    expect(errors.some((e) => e.includes(message))).toBe(true);
  });
});
