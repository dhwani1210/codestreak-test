import { describe, expect, it } from "vitest";
import { backupAllowed } from "../../scripts/backup-guard";

describe("backupAllowed", () => {
  it("allows the dev project", () => {
    expect(backupAllowed("https://pvafsryaqqflqpaefbom.supabase.co", [])).toEqual({ ok: true });
  });
  it("refuses other projects and a missing url", () => {
    expect(backupAllowed("https://other.supabase.co", []).ok).toBe(false);
    expect(backupAllowed(undefined, ["--allow-any-project"]).ok).toBe(false);
  });
  it("refuses a URL that only mentions the ref in its path, query or a parent domain", () => {
    expect(backupAllowed("https://evil.example/pvafsryaqqflqpaefbom", []).ok).toBe(false);
    expect(backupAllowed("https://evil.example/?x=pvafsryaqqflqpaefbom.supabase.co", []).ok).toBe(false);
    expect(backupAllowed("https://pvafsryaqqflqpaefbom.supabase.co.evil.example", []).ok).toBe(false);
  });
  it("allows other projects with the flag", () => {
    expect(backupAllowed("https://other.supabase.co", ["--allow-any-project"])).toEqual({ ok: true });
  });
});
