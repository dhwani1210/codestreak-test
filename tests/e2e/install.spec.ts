import { createClient } from "@supabase/supabase-js";
import { loadEnvFile } from "node:process";
import { expect, test } from "@playwright/test";
import { skipPlacement } from "./helpers";

loadEnvFile(".env.test.local");

const rand = () => Math.random().toString(36).slice(2, 8);
const email = `e2e-${rand()}${rand()}@example.com`;
const password = `pw-${rand()}-xx`;
const username = `e2e_i${rand()}`;

test.afterAll(async () => {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data } = await db.auth.admin.listUsers({ perPage: 1000 });
  const me = data?.users.find((u) => u.email === email);
  if (me) await db.auth.admin.deleteUser(me.id);
});

test("manifest has required fields and icons are reachable", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.status()).toBe(200);
  const m = await res.json();
  expect(m.name).toBe("CodeStreak");
  expect(m.short_name).toBe("CodeStreak");
  expect(m.start_url).toBe("/learn");
  expect(m.display).toBe("standalone");
  expect(m.theme_color).toMatch(/^#[0-9a-f]{6}$/i);
  expect(m.background_color).toMatch(/^#[0-9a-f]{6}$/i);
  expect(m.icons.some((i: { purpose?: string }) => i.purpose === "maskable")).toBe(true);
  expect(m.icons.some((i: { sizes: string }) => i.sizes === "192x192")).toBe(true);
  expect(m.icons.some((i: { sizes: string }) => i.sizes === "512x512")).toBe(true);
  for (const icon of m.icons) {
    const r = await request.get(icon.src);
    expect(r.status()).toBe(200);
    expect(r.headers()["content-type"]).toContain("image/png");
  }
  const sw = await request.get("/sw.js");
  expect(sw.status()).toBe(200);
  expect(sw.headers()["content-type"]).toContain("javascript");
  expect(await sw.text()).toContain("skipWaiting");
});

test("install page shows both guides without signing in", async ({ page }) => {
  await page.goto("/install");
  await expect(page).toHaveURL(/\/install$/);
  await expect(page.getByRole("heading", { name: "iPhone (Safari)" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Android (Chrome)" })).toBeVisible();
  await expect(page.getByText("Add to Home Screen").first()).toBeVisible();
  await expect(page.getByText("Install app").first()).toBeVisible();
});

test("install card: dismissible, and hidden when installed (standalone)", async ({ page, browser }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByLabel("Username").fill(username);
  await page.getByRole("button", { name: "Start learning" }).click();
  await skipPlacement(page);

  const card = page.getByRole("link", { name: "Install CodeStreak" });
  await expect(card).toBeVisible();
  await expect(card).toHaveAttribute("href", "/install");

  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(card).toBeHidden();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your lessons" })).toBeVisible();
  await expect(card).toBeHidden();

  // Fresh contexts carry only the session cookies (no localStorage), so the dismissal flag is gone.
  const { cookies } = await page.context().storageState();
  const fresh = () =>
    browser.newContext({ viewport: { width: 375, height: 800 }, storageState: { cookies, origins: [] } });

  // Positive control: same fresh context, no override -> the card shows.
  const control = await fresh();
  const p1 = await control.newPage();
  await p1.goto("/learn");
  await expect(p1.getByRole("link", { name: "Install CodeStreak" })).toBeVisible();
  await control.close();

  // Installed: display-mode: standalone matches -> the card must not render.
  const ctx = await fresh();
  const p2 = await ctx.newPage();
  await p2.addInitScript(() => {
    const orig = window.matchMedia.bind(window);
    window.matchMedia = (q: string) => {
      if (!q.includes("display-mode: standalone")) return orig(q);
      (window as unknown as { __standaloneQueried?: boolean }).__standaloneQueried = true;
      return { ...orig(q), matches: true, media: q } as MediaQueryList;
    };
  });
  await p2.goto("/learn");
  await expect(p2.getByRole("heading", { name: "Your lessons" })).toBeVisible();
  // InstallCard's effect has run once it has evaluated the standalone query.
  await p2.waitForFunction(
    () => (window as unknown as { __standaloneQueried?: boolean }).__standaloneQueried === true,
  );
  await expect(p2.getByRole("link", { name: "Install CodeStreak" })).toHaveCount(0);
  await ctx.close();
});
