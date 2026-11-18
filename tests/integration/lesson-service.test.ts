import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadCourse } from "../../src/content/load";
import { syncCourse } from "../../src/content/sync";
import {
  finishLesson,
  getLearningPath,
  startLesson,
  submitAnswer,
  type LessonSession,
} from "../../src/server/lesson-service";
import type { Answer } from "../../src/rules/types";
import { admin, createTestUser, deleteTestUser } from "./helpers";

const L1 = "l1-u1-lesson1";
const L2 = "l1-u1-lesson2";
const L3 = "l1-u1-lesson3";
const L4 = "l1-u1-lesson4";
const ZONE = "America/Toronto";

describe("lesson service", () => {
  const db = admin();
  let userId: string;
  let session1: LessonSession;

  async function key(questionId: string): Promise<Answer> {
    const { data } = await db
      .from("question_keys")
      .select("answer")
      .eq("question_id", questionId)
      .single();
    return data!.answer as Answer;
  }

  function wrong(a: Answer): Answer {
    if (a.kind === "choice") return { kind: "choice", choiceId: "__nope__" };
    if (a.kind === "line") return { kind: "line", line: a.line + 999 };
    return {
      kind: "review",
      verdict: a.verdict === "approve" ? "request_changes" : "approve",
      reasonId: "__nope__",
    };
  }

  async function answerAll(session: LessonSession) {
    for (const q of session.questions) {
      await submitAnswer(db, userId, session.attemptId!, q.id, await key(q.id));
    }
  }

  async function profile() {
    const { data } = await db.from("profiles").select("*").eq("id", userId).single();
    return data!;
  }

  beforeAll(async () => {
    await syncCourse(db, await loadCourse());
    const u = await createTestUser();
    userId = u.id;
    await db.from("profiles").update({ time_zone: ZONE }).eq("id", userId);
  });

  afterAll(async () => {
    await deleteTestUser(userId);
  });

  it("new user: lesson1 available, lesson2 locked, doneToday false", async () => {
    const path = await getLearningPath(db, userId, new Date("2026-12-05T15:00:00Z"));
    const lessons = path.levels.flatMap((l) => l.units.flatMap((u) => u.lessons));
    expect(lessons.find((l) => l.id === L1)!.status).toBe("available");
    expect(lessons.find((l) => l.id === L2)!.status).toBe("locked");
    expect(path.doneToday).toBe(false);
    expect(path.nextLessonId).toBe(L1);
  });

  it("Plan 1 style user (unlocked 1, no placement): next is l1-u1-lesson1, level 2 locked", async () => {
    const path = await getLearningPath(db, userId, new Date("2026-12-05T15:00:00Z"));
    expect(path.nextLessonId).toBe(L1);
    expect(path.placed).toBe(false);
    expect(path.courseComplete).toBe(false);
    expect(path.practiceAvailable).toBe(false);
    expect(path.freezes).toBe(0);
    expect(path.mistakesCount).toBe(0);
    expect(path.levelTestLevel).toBe(2);
    const l2 = path.levels.find((l) => l.number === 2)!;
    expect(l2.units.flatMap((u) => u.lessons).every((l) => l.status === "locked")).toBe(true);
    await expect(startLesson(db, userId, "l2-u1-lesson1")).rejects.toThrow("lesson_locked");
  });

  it("starting a locked lesson throws lesson_locked", async () => {
    await expect(startLesson(db, userId, L2)).rejects.toThrow("lesson_locked");
  });

  it("session leaks no answer or explanation before answering", async () => {
    session1 = await startLesson(db, userId, L1);
    const json = JSON.stringify(session1);
    expect(json).not.toContain('"explanation"');
    expect(json).not.toContain('"answer"');
    expect(session1.mode).toBe("learn");
    expect(session1.questions).toHaveLength(3);
  });

  it("concurrent starts share one in-progress attempt", async () => {
    const [a, b] = await Promise.all([startLesson(db, userId, L1), startLesson(db, userId, L1)]);
    expect(a.attemptId).toBe(session1.attemptId);
    expect(b.attemptId).toBe(session1.attemptId);
  });

  it("submitAnswer is idempotent", async () => {
    const q1 = session1.questions[0].id;
    const k = await key(q1);
    const first = await submitAnswer(db, userId, session1.attemptId!, q1, k);
    expect(first.correct).toBe(true);
    expect(first.explanation).toBeTruthy();
    const again = await submitAnswer(db, userId, session1.attemptId!, q1, wrong(k));
    expect(again.correct).toBe(true);
  });

  it("rejects a question from another lesson and another user's attempt", async () => {
    const { data } = await db.from("questions").select("id").eq("lesson_id", L2).limit(1);
    await expect(
      submitAnswer(db, userId, session1.attemptId!, data![0].id, { kind: "choice", choiceId: "a" }),
    ).rejects.toThrow("question_not_in_lesson");
    const other = "00000000-0000-0000-0000-000000000000";
    await expect(
      submitAnswer(db, other, session1.attemptId!, session1.questions[0].id, {
        kind: "choice",
        choiceId: "a",
      }),
    ).rejects.toThrow("attempt_not_found");
    await expect(finishLesson(db, other, session1.attemptId!, new Date())).rejects.toThrow(
      "attempt_not_found",
    );
  });

  it("resume returns the same attempt with q1 answered", async () => {
    const again = await startLesson(db, userId, L1);
    expect(again.attemptId).toBe(session1.attemptId);
    expect(Object.keys(again.answered)).toEqual([session1.questions[0].id]);
  });

  it("finish before all answered throws lesson_incomplete", async () => {
    await expect(
      finishLesson(db, userId, session1.attemptId!, new Date("2026-12-05T15:00:00Z")),
    ).rejects.toThrow("lesson_incomplete");
  });

  it("finish 3/3 awards 45 XP and starts a streak; repeat is a no-op", async () => {
    await answerAll(session1);
    const now = new Date("2026-12-05T15:00:00Z");
    const s = await finishLesson(db, userId, session1.attemptId!, now);
    expect(s).toMatchObject({ correctCount: 3, total: 3, xpEarned: 45 });
    expect(s.streak).toMatchObject({ current: 1, increased: true });
    expect((await profile()).xp_total).toBe(45);

    const again = await finishLesson(db, userId, session1.attemptId!, now);
    expect(again.xpEarned).toBe(45);
    expect(again.streak.increased).toBe(false);
    expect((await profile()).xp_total).toBe(45);
  });

  it("submitting to a completed attempt throws attempt_completed", async () => {
    await expect(
      submitAnswer(db, userId, session1.attemptId!, session1.questions[0].id, {
        kind: "choice",
        choiceId: "a",
      }),
    ).rejects.toThrow("attempt_completed");
  });

  it("concurrent finishes award XP once; same local day keeps streak at 1", async () => {
    const s = await startLesson(db, userId, L2);
    await answerAll(s);
    const now = new Date("2026-12-05T16:00:00Z");
    const [a, b] = await Promise.all([
      finishLesson(db, userId, s.attemptId!, now),
      finishLesson(db, userId, s.attemptId!, now),
    ]);
    expect(a.streak.increased).toBe(false);
    expect(b.streak.increased).toBe(false);
    expect(a.xpEarned).toBe(45);
    expect(b.xpEarned).toBe(45);
    const p = await profile();
    expect(p.xp_total).toBe(90);
    expect(p.current_streak).toBe(1);
  });

  it("path after lessons: completed/available and doneToday", async () => {
    const path = await getLearningPath(db, userId, new Date("2026-12-05T17:00:00Z"));
    const lessons = path.levels.flatMap((l) => l.units.flatMap((u) => u.lessons));
    expect(lessons.find((l) => l.id === L1)!.status).toBe("completed");
    expect(lessons.find((l) => l.id === L2)!.status).toBe("completed");
    expect(lessons.find((l) => l.id === L3)!.status).toBe("available");
    expect(path.doneToday).toBe(true);
    expect(path.nextLessonId).toBe(L3);
    expect(path.xpTotal).toBe(90);
    expect(path.streak).toBe(1);
  });

  it("next day extends streak; finishing across local midnight counts the finish date", async () => {
    const s3 = await startLesson(db, userId, L3);
    await answerAll(s3);
    const r3 = await finishLesson(db, userId, s3.attemptId!, new Date("2026-12-06T15:00:00Z"));
    expect(r3.streak).toMatchObject({ current: 2, increased: true });

    // Start time is irrelevant: the finish instant (00:01 Dec 7 Toronto, 05:01Z) decides the day.
    const s4 = await startLesson(db, userId, L4);
    await answerAll(s4);
    const r4 = await finishLesson(db, userId, s4.attemptId!, new Date("2026-12-07T05:01:00Z"));
    expect(r4.streak).toMatchObject({ current: 3, increased: true });
    expect((await profile()).last_completed_date).toBe("2026-12-07");
  });

  it("uses the profile time zone, not UTC, for the local day", async () => {
    // 03:00Z Dec 8 is 22:00 Dec 7 in Toronto: UTC says Dec 8, local says Dec 7.
    // Lesson 4 was completed on local Dec 7, so doneToday is true only with the right zone.
    const path = await getLearningPath(db, userId, new Date("2026-12-08T03:00:00Z"));
    expect(path.doneToday).toBe(true);
    expect(path.streak).toBe(3);
  });

  it.each([
    ["America/Toronto", "2026-12-08T03:00:00Z", "2026-12-07"], // local day behind UTC
    ["Asia/Kolkata", "2026-12-07T20:00:00Z", "2026-12-08"], // local day ahead of UTC
  ])("finishLesson records the local day for %s", async (zone, instant, expected) => {
    const u = await createTestUser();
    try {
      await db.from("profiles").update({ time_zone: zone }).eq("id", u.id);
      const s = await startLesson(db, u.id, L1);
      for (const q of s.questions) {
        await submitAnswer(db, u.id, s.attemptId!, q.id, await key(q.id));
      }
      await finishLesson(db, u.id, s.attemptId!, new Date(instant));
      const { data: attempt } = await db
        .from("lesson_attempts")
        .select("completed_local_date")
        .eq("id", s.attemptId!)
        .single();
      const { data: prof } = await db
        .from("profiles")
        .select("last_completed_date")
        .eq("id", u.id)
        .single();
      expect(attempt!.completed_local_date).toBe(expected);
      expect(prof!.last_completed_date).toBe(expected);
    } finally {
      await deleteTestUser(u.id);
    }
  });

  it("completed lesson opens in review mode with explanations", async () => {
    const r = await startLesson(db, userId, L1);
    expect(r.mode).toBe("review");
    expect(r.attemptId).toBeNull();
    const answered = Object.values(r.answered);
    expect(answered).toHaveLength(3);
    for (const a of answered) expect(a.explanation).toBeTruthy();
  });
});

describe("choice order", () => {
  const db = admin();
  let userId: string;

  async function key(questionId: string): Promise<Answer> {
    const { data } = await db.from("question_keys").select("answer").eq("question_id", questionId).single();
    return data!.answer as Answer;
  }
  async function complete(lessonId: string) {
    const s = await startLesson(db, userId, lessonId);
    for (const q of s.questions) await submitAnswer(db, userId, s.attemptId!, q.id, await key(q.id));
    await finishLesson(db, userId, s.attemptId!, new Date("2026-12-05T15:00:00Z"));
  }

  beforeAll(async () => {
    await syncCourse(db, await loadCourse());
    userId = (await createTestUser()).id;
  });
  afterAll(async () => {
    await deleteTestUser(userId);
  });

  it("lesson choices (and review_ai reasons) are a stable permutation of the YAML order; grading unaffected", async () => {
    const { lessons } = await loadCourse();
    await complete(L1);
    await complete(L2);
    const first = await startLesson(db, userId, L3);
    const again = await startLesson(db, userId, L3);
    expect(again.questions).toEqual(first.questions);
    const yaml = lessons.get(L3)!.questions;
    const review = first.questions.find((q) => q.type === "review_ai")!;
    expect(review).toBeDefined();
    for (const q of first.questions) {
      if (!q.choices) continue;
      const src = yaml.find((y) => y.id === q.id)!.choices!;
      expect([...q.choices].sort((x, y) => x.id.localeCompare(y.id))).toEqual(
        [...src].sort((x, y) => x.id.localeCompare(y.id)),
      );
    }
    // Grading is by choice id, so the shuffled order does not matter.
    for (const q of first.questions) {
      const res = await submitAnswer(db, userId, first.attemptId!, q.id, await key(q.id));
      expect(res.correct).toBe(true);
    }
  }, 60000);
});


describe("learning path: ended streak and level exposure", () => {
  const db = admin();
  let userId: string;

  beforeAll(async () => {
    userId = (await createTestUser()).id;
  });
  afterAll(async () => {
    await deleteTestUser(userId);
  });

  it("reports the streak that ended once the grace period has passed", async () => {
    const r = await db
      .from("profiles")
      .update({
        time_zone: ZONE,
        current_streak: 4,
        longest_streak: 6,
        last_completed_date: "2026-11-10",
        streak_freezes: 0,
      })
      .eq("id", userId);
    if (r.error) throw r.error;
    const broken = await getLearningPath(db, userId, new Date("2026-11-14T17:00:00Z"));
    expect(broken.streak).toBe(0);
    expect(broken.endedStreak).toBe(4);
    const alive = await getLearningPath(db, userId, new Date("2026-11-11T17:00:00Z"));
    expect(alive.endedStreak).toBeNull();
    expect(alive.unlockedLevel).toBeGreaterThanOrEqual(1);
  });
});
