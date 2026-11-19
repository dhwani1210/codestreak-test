import { createClient } from "@supabase/supabase-js";
import { loadEnvFile } from "node:process";
import { expect, test, type Page } from "@playwright/test";
import { skipPlacement } from "./helpers";

loadEnvFile(".env.test.local");

const rand = () => Math.random().toString(36).slice(2, 8);
const email = `e2e-${rand()}${rand()}@example.com`;
const password = `pw-${rand()}-xx`;
const username = `e2e_t${rand()}`;

const html = (page: Page) => page.locator("html");
const bodyBg = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const DARK_BG = "rgb(21, 18, 43)";
const LIGHT_BG = "rgb(245, 243, 255)";

test.afterAll(async () => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const user = data?.users.find((u) => u.email === email);
  if (user) await admin.auth.admin.deleteUser(user.id);
});

test("theme is chosen in Settings, persists across reload, and follows the device", async ({ page }) => {
  // The theme must never cause a hydration mismatch.
  const hydration: string[] = [];
  page.on("console", (m) => {
    if (/hydrat/i.test(m.text())) hydration.push(m.text());
  });
  page.on("pageerror", (e) => {
    if (/hydrat/i.test(e.message)) hydration.push(e.message);
  });

  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByLabel("Username").fill(username);
  await page.getByRole("button", { name: "Start learning" }).click();
  await skipPlacement(page);

  // Default: follow the device (light here), no data-theme on <html>.
  await expect(html(page)).not.toHaveAttribute("data-theme");
  expect(await bodyBg(page)).toBe(LIGHT_BG);

  // The theme lives in Settings only: no theme button in the top bar or the lesson header.
  await expect(page.getByRole("button", { name: /^Theme: / })).toHaveCount(0);

  // Settings radio sets an explicit choice.
  await page.goto("/settings");
  const group = () => page.getByRole("group", { name: "Theme" });
  await expect(group().getByRole("radio", { name: "Match device" })).toBeChecked();
  await group().getByRole("radio", { name: "Dark" }).check();
  await expect(html(page)).toHaveAttribute("data-theme", "dark");
  expect(await bodyBg(page)).toBe(DARK_BG);

  // Persists across reload (applied before paint by the head script).
  await page.goto("/learn");
  await expect(html(page)).toHaveAttribute("data-theme", "dark");

  // Before-paint path: with the app's JS blocked, only the inline head script can set the theme.
  await page.route(/\/_next\/static\/.*\.js(\?.*)?$/, (r) => r.abort());
  await page.reload();
  await expect(html(page)).toHaveAttribute("data-theme", "dark");
  expect(await bodyBg(page)).toBe(DARK_BG);
  await page.unroute(/\/_next\/static\/.*\.js(\?.*)?$/);

  // "Match device" clears the stored choice and follows the device live, without a reload.
  await page.goto("/settings");
  await group().getByRole("radio", { name: "Match device" }).check();
  await expect(html(page)).not.toHaveAttribute("data-theme");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(() => bodyBg(page)).toBe(DARK_BG);
  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(() => bodyBg(page)).toBe(LIGHT_BG);

  // Light sticks after a reload.
  await group().getByRole("radio", { name: "Light" }).check();
  await expect(html(page)).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(html(page)).toHaveAttribute("data-theme", "light");
  await expect(group().getByRole("radio", { name: "Light" })).toBeChecked();

  // Signed-out pages follow the stored choice too.
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(html(page)).toHaveAttribute("data-theme", "light");

  // "Match device" stored → prefers-color-scheme wins on signed-out pages as well.
  await page.evaluate(() => localStorage.setItem("codestreak-theme", "system"));
  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload();
  await expect(html(page)).not.toHaveAttribute("data-theme");
  expect(await bodyBg(page)).toBe(DARK_BG);

  expect(hydration).toEqual([]);
});
