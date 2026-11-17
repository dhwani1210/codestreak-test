import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createTestUser, deleteTestUser } from "./helpers";
import { completeOnboarding, updateSettings } from "@/server/profile-service";
import { loadCourse } from "../../src/content/load";
import { syncCourse } from "../../src/content/sync";
import { finishLesson, startLesson, submitAnswer } from "../../src/server/lesson-service";
import type { Answer } from "../../src/rules/types";

describe("completeOnboarding", () => {
  const ids: string[] = [];
  let a: { id: string };
  let b: { id: string };
  const name = `Ana_${Math.random().toString(36).slice(2, 8)}`;

  beforeAll(async () => {
    a = await createTestUser();
    b = await createTestUser();
    ids.push(a.id, b.id);
  });
  afterAll(async () => {
    for (const id of ids) await deleteTestUser(id);
  });

  it("stores lowercased username and time zone", async () => {
    const r = await completeOnboarding(admin(), a.id, {
      username: name,
      timeZone: "America/Toronto",
    });
    expect(r).toEqual({ ok: true });
    const { data } = await admin()
      .from("profiles")
      .select("username,time_zone")
      .eq("id", a.id)
      .single();
    expect(data).toEqual({
      username: name.toLowerCase(),
      time_zone: "America/Toronto",
    });
  });

  it("rejects a taken username", async () => {
    const r = await completeOnboarding(admin(), b.id, {
      username: name.toUpperCase(),
      timeZone: "UTC",
    });
    expect(r).toEqual({ ok: false, error: "username_taken" });
  });

  it("rejects invalid username", async () => {
    const r = await completeOnboarding(admin(), b.id, {
      username: "a!",
      timeZone: "UTC",
    });
    expect(r).toEqual({ ok: false, error: "username_invalid" });
  });

  it("accepts engine-specific alias zones", async () => {
    for (const timeZone of ["Asia/Kolkata", "Asia/Calcutta"]) {
      const r = await completeOnboarding(admin(), b.id, {
        username: "alias_zone_b",
        timeZone,
      });
      expect(r).toEqual({ ok: true });
    }
  });

  it("rejects invalid time zone", async () => {
    const r = await completeOnboarding(admin(), b.id, {
      username: "valid_name_b",
      timeZone: "Mars/Base",
    });
    expect(r).toEqual({ ok: false, error: "timezone_invalid" });
  });
});

describe("updateSettings", () => {
  const db = admin();
  const ids: string[] = [];
  let a: { id: string };
  let b: { id: string };
  const rand = () => Math.random().toString(36).slice(2, 8);
  const nameA = `set_a${rand()}`;
  const nameB = `set_b${rand()}`;

  beforeAll(async () => {
    await syncCourse(db, await loadCourse());
    a = await createTestUser();
    b = await createTestUser();
    ids.push(a.id, b.id);
    expect(await completeOnboarding(db, a.id, { username: nameA, timeZone: "UTC" })).toEqual({ ok: true });
    expect(await completeOnboarding(db, b.id, { username: nameB, timeZone: "UTC" })).toEqual({ ok: true });
  });
  afterAll(async () => {
    for (const id of ids) await deleteTestUser(id);
  });

  async function row(id: string) {
    const { data } = await db.from("profiles").select("username,time_zone").eq("id", id).single();
    return data!;
  }

  it("renames, including to the same value", async () => {
    const renamed = `${nameA}x`;
    expect(await updateSettings(db, a.id, { username: renamed.toUpperCase() })).toEqual({ ok: true });
    expect((await row(a.id)).username).toBe(renamed);
    expect(await updateSettings(db, a.id, { username: renamed })).toEqual({ ok: true });
  });

  it("maps a username collision to username_taken", async () => {
    expect(await updateSettings(db, a.id, { username: nameB })).toEqual({
      ok: false,
      error: "username_taken",
    });
  });

  it("rejects an invalid username", async () => {
    expect(await updateSettings(db, a.id, { username: "a!" })).toEqual({
      ok: false,
      error: "username_invalid",
    });
  });

  it("stores the time zone canonicalised", async () => {
    expect(await updateSettings(db, a.id, { timeZone: "asia/kolkata" })).toEqual({ ok: true });
    const expected = new Intl.DateTimeFormat("en-US", { timeZone: "asia/kolkata" }).resolvedOptions().timeZone;
    expect((await row(a.id)).time_zone).toBe(expected);
    expect(["Asia/Calcutta", "Asia/Kolkata"]).toContain(expected);
  });

  it("onboarding canonicalises too", async () => {
    await completeOnboarding(db, b.id, { username: nameB, timeZone: "america/toronto" });
    expect((await row(b.id)).time_zone).toBe("America/Toronto");
  });

  it("rejects an invalid time zone and leaves the profile alone", async () => {
    const before = await row(a.id);
    expect(await updateSettings(db, a.id, { timeZone: "Mars/Base" })).toEqual({
      ok: false,
      error: "timezone_invalid",
    });
    expect(await row(a.id)).toEqual(before);
  });

  it("a time zone change that moves today backwards gives no second streak increment", async () => {
    const u = await createTestUser();
    ids.push(u.id);
    const now = new Date("2026-12-05T01:00:00Z"); // 12-05 in Auckland, 12-04 in Toronto
    await updateSettings(db, u.id, { timeZone: "Pacific/Auckland" });

    async function finish(lessonId: string) {
      const s = await startLesson(db, u.id, lessonId);
      for (const q of s.questions) {
        const { data } = await db.from("question_keys").select("answer").eq("question_id", q.id).single();
        await submitAnswer(db, u.id, s.attemptId!, q.id, data!.answer as Answer);
      }
      return finishLesson(db, u.id, s.attemptId!, now);
    }

    const first = await finish("l1-u1-lesson1");
    expect(first.streak).toMatchObject({ current: 1, increased: true });

    await updateSettings(db, u.id, { timeZone: "America/Toronto" });
    const second = await finish("l1-u1-lesson2");
    expect(second.streak).toMatchObject({ current: 1, increased: false });
    const { data: p } = await db
      .from("profiles")
      .select("current_streak,last_completed_date")
      .eq("id", u.id)
      .single();
    expect(p).toEqual({ current_streak: 1, last_completed_date: "2026-12-05" });
  });
});
