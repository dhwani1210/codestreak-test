import { describe, expect, it } from "vitest";
import { computePath, type CourseShape } from "@/rules/path";

const course: CourseShape = {
  levels: [
    { number: 1, units: [{ id: "u1", lessons: ["a1", "a2"] }, { id: "u2", lessons: ["a3"] }] },
    { number: 2, units: [{ id: "u3", lessons: ["b1", "b2"] }] },
    { number: 3, units: [] },
  ],
};
const test2 = (n: number) => n === 2;

describe("computePath", () => {
  it("fresh user: l1 lesson1 available, rest sequential, l2 locked", () => {
    const r = computePath(course, new Set(), 1, test2);
    expect([...r.status]).toEqual([
      ["a1", "available"], ["a2", "locked"], ["a3", "locked"], ["b1", "locked"], ["b2", "locked"],
    ]);
    expect(r.nextLessonId).toBe("a1");
    expect(r.levelTestLevel).toBe(2);
    expect(r.courseComplete).toBe(false);
  });

  it("unlocked 2: all l1 available, l2 sequential from lesson1; next is in l2", () => {
    const r = computePath(course, new Set(), 2, test2);
    expect(r.status.get("a3")).toBe("available");
    expect(r.status.get("b1")).toBe("available");
    expect(r.status.get("b2")).toBe("locked");
    expect(r.nextLessonId).toBe("b1");
    expect(r.levelTestLevel).toBeNull();
  });

  it("falls back to an earlier level when nothing is available at or above unlocked", () => {
    const r = computePath(course, new Set(["b1", "b2"]), 2, test2);
    expect(r.nextLessonId).toBe("a1");
  });

  it("finishing all of l1 opens l2", () => {
    const r = computePath(course, new Set(["a1", "a2", "a3"]), 1, test2);
    expect(r.status.get("b1")).toBe("available");
    expect(r.nextLessonId).toBe("b1");
    expect(r.levelTestLevel).toBeNull();
  });

  it("no level test offered when none exists", () => {
    expect(computePath(course, new Set(), 1, () => false).levelTestLevel).toBeNull();
  });

  it("unlocked 2 with all L2 done and L1 untouched: courseComplete", () => {
    const r = computePath(course, new Set(["b1", "b2"]), 2, test2);
    expect(r.courseComplete).toBe(true);
  });

  it("unlocked 1 with L1 done but L2 not: not complete", () => {
    expect(computePath(course, new Set(["a1", "a2", "a3"]), 1, test2).courseComplete).toBe(false);
  });

  it("unlocked 1 with everything done: complete", () => {
    const all = new Set(["a1", "a2", "a3", "b1", "b2"]);
    const r = computePath(course, all, 1, test2);
    expect(r.courseComplete).toBe(true);
    expect(r.nextLessonId).toBeNull();
  });

  it("unlocked 2, all L2 done, L1 untouched: practice available, next is first L1 lesson", () => {
    const r = computePath(course, new Set(["b1", "b2"]), 2, test2);
    expect(r.practiceAvailable).toBe(true);
    expect(r.nextLessonId).toBe("a1");
  });

  it("unlocked 1 with an available lesson: practice not available", () => {
    const r = computePath(course, new Set(["a1"]), 1, test2);
    expect(r.status.get("a2")).toBe("available");
    expect(r.practiceAvailable).toBe(false);
  });

  it("gap level: finishing L1 opens L3 sequentially past empty L2", () => {
    const gap: CourseShape = {
      levels: [
        { number: 1, units: [{ id: "u1", lessons: ["a1"] }] },
        { number: 2, units: [] },
        { number: 3, units: [{ id: "u3", lessons: ["c1", "c2"] }] },
      ],
    };
    const r = computePath(gap, new Set(["a1"]), 1, () => false);
    expect(r.status.get("c1")).toBe("available");
    expect(r.status.get("c2")).toBe("locked");
    expect(r.nextLessonId).toBe("c1");
  });

  it("openLevels includes a level opened by finishing the previous level's lessons", () => {
    expect(computePath(course, new Set(), 1, test2).openLevels).toEqual([1]);
    expect(computePath(course, new Set(["a1", "a2", "a3"]), 1, test2).openLevels).toEqual([1, 2]);
    expect(computePath(course, new Set(), 2, test2).openLevels).toEqual([1, 2]);
  });
});
