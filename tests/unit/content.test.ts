import { describe, expect, test } from "vitest";
import { loadCourse } from "@/content/load";
import { validateCourse } from "@/content/validate";

const bad = (name: string) => loadCourse(`tests/fixtures/content-bad/${name}`);

describe("real content", () => {
  test("loads units and pools and validates cleanly", async () => {
    const c = await loadCourse();
    const unit = c.course.levels[0].units.find((u) => u.id === "l1-u1");
    expect(unit?.lessons).toHaveLength(4);
    const unit2 = c.course.levels[1].units.find((u) => u.id === "l2-u1");
    expect(unit2?.lessons).toHaveLength(4);
    const listed = c.course.levels.flatMap((l) =>
      l.units.flatMap((u) => u.lessons),
    );
    for (const id of listed) expect(c.lessons.has(id), id).toBe(true);
    expect(c.lessons.size).toBe(listed.length);
    expect(c.placement?.questions).toHaveLength(8);
    expect(c.levelTests.get(2)?.questions.length).toBeGreaterThanOrEqual(8);
    expect(validateCourse(c)).toEqual([]);
  });

  test("missing pool files are allowed", async () => {
    const c = await bad("wrong-count");
    expect(c.placement).toBeNull();
    expect(c.levelTests.size).toBe(0);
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
    ["pool-placement-count", "placement needs exactly 2 questions for level 3"],
    ["pool-level-test-count", "level test level-test-2 needs at least 8 questions"],
    ["pool-level-test-no-level", "level test for level 6 has no such level"],
    ["pool-duplicate-id", "duplicate question id"],
  ];
  test.each(cases)("%s -> %s", async (fixture, message) => {
    const errors = validateCourse(await bad(fixture));
    expect(errors.some((e) => e.includes(message))).toBe(true);
  });
});
