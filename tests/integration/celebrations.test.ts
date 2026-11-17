import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadCourse } from "../../src/content/load";
import { syncCourse } from "../../src/content/sync";
import {
  finishSession,
  skipPlacement,
  startSession,
  submitSessionAnswer,
} from "../../src/server/session-service";
import {
  finishLesson,
  startLesson,
  submitAnswer,
} from "../../src/server/lesson-service";
import type { Answer } from "../../src/rules/types";
import { admin, createTestUser, deleteTestUser } from "./helpers";

const NOW = new Date("2026-12-05T15:00:00Z");
// Every lesson in course order: 5 levels x 3 units x 4 lessons.
const LESSONS = [1, 2, 3, 4, 5].flatMap((l) =>
  [1, 2, 3].flatMap((u) => [1, 2, 3, 4].map((n) => `l${l}-u${u}-lesson${n}`)),
);

describe("celebrations and course complete", () => {
  const db = admin();
  const users: string[] = [];

  async function key(questionId: string): Promise<Answer> {
    const { data } = await db
      .from("question_keys")
      .select("answer")
      .eq("question_id", questionId)
      .single();
    return data!.answer as Answer;
  }
  async function placedUserWithLessonsDone(count: number) {
    const id = (await createTestUser()).id;
    users.push(id);
    await skipPlacement(db, id, NOW);
    const ins = await db.from("lesson_attempts").insert(
      LESSONS.slice(0, count).map((lesson_id) => ({
        user_id: id,
        lesson_id,
        completed_at: "2026-12-01T10:00:00Z",
        completed_local_date: "2026-12-01",
      })),
    );
    expect(ins.error).toBeNull();
    return id;
  }
  async function finishLessonById(u: string, lessonId: string) {
    const lesson = await startLesson(db, u, lessonId);
    for (const q of lesson.questions) {
      await submitAnswer(db, u, lesson.attemptId!, q.id, await key(q.id));
    }
    return {
      attemptId: lesson.attemptId!,
      summary: await finishLesson(db, u, lesson.attemptId!, NOW),
    };
  }

  beforeAll(async () => {
    await syncCourse(db, await loadCourse());
  });
  afterAll(async () => {
    for (const id of users) await deleteTestUser(id);
  });

  it("finishing the last lesson of a unit/level celebrates both, not course complete", async () => {
    const u = await placedUserWithLessonsDone(11);
    const { summary } = await finishLessonById(u, "l1-u3-lesson4");
    expect(summary.celebrations).toEqual(["unit_complete", "level_complete"]);
    expect(summary.courseStats).toBeNull();
  }, 60000);

  it("a middle lesson earns no unit/level celebration", async () => {
    const u = await placedUserWithLessonsDone(0);
    const { summary } = await finishLessonById(u, "l1-u1-lesson1");
    expect(summary.celebrations).toEqual([]);
  }, 60000);

  it("course stats practiceAvailable is false when practice was already done today", async () => {
    const u = await placedUserWithLessonsDone(59);
    const ins = await db.from("review_sessions").insert({
      user_id: u,
      kind: "practice",
      question_ids: [],
      completed_at: NOW.toISOString(),
      completed_local_date: "2026-12-05",
      xp_earned: 0,
    });
    expect(ins.error).toBeNull();
    const { summary } = await finishLessonById(u, "l5-u3-lesson4");
    expect(summary.courseStats).toMatchObject({ practiceAvailable: false });
  }, 60000);

  it("course complete fires once: not on a repeated finish, not on a later session", async () => {
    const u = await placedUserWithLessonsDone(59);
    const { attemptId, summary } = await finishLessonById(u, "l5-u3-lesson4");
    expect(summary.celebrations).toEqual(
      expect.arrayContaining([
        "unit_complete",
        "level_complete",
        "course_complete",
      ]),
    );
    expect(summary.courseStats).toMatchObject({
      xpTotal: summary.xpEarned,
      longestStreak: 1,
    });
    expect(summary.courseStats!.questionsAnswered).toBe(3);
    const { data: p } = await db
      .from("profiles")
      .select("course_completed_at")
      .eq("id", u)
      .single();
    expect(p!.course_completed_at).not.toBeNull();

    // The losing/repeated finish gets nothing.
    const again = await finishLesson(db, u, attemptId, NOW);
    expect(again.celebrations).toEqual([]);
    expect(again.courseStats).toBeNull();

    // A later practice session does not show it again.
    const s = await startSession(db, u, "practice", {}, NOW);
    for (const q of s.questions) {
      await submitSessionAnswer(db, u, s.sessionId, q.id, await key(q.id));
    }
    const sum = await finishSession(db, u, s.sessionId, NOW);
    expect(sum.celebrations).not.toContain("course_complete");
    expect(sum.courseStats).toBeNull();
  }, 90000);
});
