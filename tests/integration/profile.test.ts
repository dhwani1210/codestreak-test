import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createTestUser, deleteTestUser } from "./helpers";
import { completeOnboarding } from "@/server/profile-service";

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
