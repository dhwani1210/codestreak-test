import { createClient } from "@supabase/supabase-js";
import { loadEnvFile } from "node:process";
import { expect, test } from "@playwright/test";
import { skipPlacement } from "./helpers";

loadEnvFile(".env.test.local");

const rand = () => Math.random().toString(36).slice(2, 8);
const email = `e2e-${rand()}${rand()}@example.com`;
const password = `pw-${rand()}-xx`;
const username = `e2e_s${rand()}`;

test.afterAll(async () => {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data } = await db.auth.admin.listUsers({ perPage: 1000 });
  const me = data?.users.find((u) => u.email === email);
  if (me) await db.auth.admin.deleteUser(me.id);
});

test("service worker caches static assets only, never pages", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByLabel("Username").fill(username);
  await page.getByRole("button", { name: "Start learning" }).click();
  await skipPlacement(page);

  // Wait for the SW to be registered, active and controlling the page.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);

  // Static asset: find a /_next/static URL on the page, fetch twice.
  const assetUrl = await page.evaluate(() => {
    const el = document.querySelector<HTMLScriptElement>('script[src*="/_next/static/"]');
    return el ? new URL(el.src).pathname : null;
  });
  expect(assetUrl).toBeTruthy();
  await page.evaluate((u) => fetch(u!).then((r) => r.arrayBuffer()), assetUrl);
  const cachedAsset = await page.evaluate(async (u) => {
    const c = await caches.open("codestreak-static-v1");
    return !!(await c.match(u!));
  }, assetUrl);
  expect(cachedAsset).toBe(true);
  const second = page.waitForResponse((r) => new URL(r.url()).pathname === assetUrl);
  await page.evaluate((u) => fetch(u!).then((r) => r.arrayBuffer()), assetUrl);
  expect((await second).fromServiceWorker()).toBe(true);

  // Documents: never served by the SW, never cached.
  for (let i = 0; i < 2; i++) {
    const res = await page.goto("/learn");
    expect(res!.fromServiceWorker()).toBe(false);
    await expect(page.getByRole("heading", { name: "Your lessons" })).toBeVisible();
  }
  const cachedPages = await page.evaluate(async () => {
    const out: string[] = [];
    for (const name of await caches.keys()) {
      const c = await caches.open(name);
      for (const req of await c.keys()) {
        const res = await c.match(req);
        const p = new URL(req.url).pathname;
        if (
          (res?.headers.get("content-type") ?? "").includes("text/html") ||
          p === "/learn" ||
          p === "/settings/export" ||
          !(p.startsWith("/_next/static/") || p.startsWith("/icons/") || p === "/manifest.webmanifest")
        )
          out.push(p);
      }
    }
    return out;
  });
  expect(cachedPages).toEqual([]);
});
