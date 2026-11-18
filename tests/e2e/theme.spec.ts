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

test.afterAll(async () => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const user = data?.users.find((u) => u.email === email);
  if (user) await admin.auth.admin.deleteUser(user.id);
});

test("theme switch cycles, persists across reload, and Settings radio sets it", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByLabel("Username").fill(username);
  await page.getByRole("button", { name: "Start learning" }).click();
  await skipPlacement(page);

  // Default: follow the device, no data-theme on <html>.
  const button = page.getByRole("button", { name: /^Theme: / });
  await expect(button).toHaveAccessibleName("Theme: System");
  await expect(html(page)).not.toHaveAttribute("data-theme");

  // Top-bar button cycles Light → Dark → System.
  await button.click();
  await expect(button).toHaveAccessibleName("Theme: Light");
  await expect(html(page)).toHaveAttribute("data-theme", "light");
  await button.click();
  await expect(button).toHaveAccessibleName("Theme: Dark");
  await expect(html(page)).toHaveAttribute("data-theme", "dark");
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(21, 18, 43)");

  // Persists across reload (applied before paint by the head script).
  await page.reload();
  await expect(html(page)).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: /^Theme: / })).toHaveAccessibleName("Theme: Dark");

  await page.getByRole("button", { name: /^Theme: / }).click();
  await expect(page.getByRole("button", { name: /^Theme: / })).toHaveAccessibleName("Theme: System");
  await expect(html(page)).not.toHaveAttribute("data-theme");

  // Settings radio group sets it too, and the top-bar button follows.
  await page.goto("/settings");
  const group = page.getByRole("group", { name: "Theme" });
  await expect(group.getByRole("radio", { name: "Match device" })).toBeChecked();
  await group.getByRole("radio", { name: "Dark" }).check();
  await expect(html(page)).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: /^Theme: / })).toHaveAccessibleName("Theme: Dark");
  await group.getByRole("radio", { name: "Light" }).check();
  await expect(html(page)).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(html(page)).toHaveAttribute("data-theme", "light");
  await expect(page.getByRole("group", { name: "Theme" }).getByRole("radio", { name: "Light" })).toBeChecked();

  // Signed-out pages follow the stored choice too.
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(html(page)).toHaveAttribute("data-theme", "light");

  // "Match device" clears the attribute so prefers-color-scheme wins.
  await page.evaluate(() => localStorage.setItem("codestreak-theme", "system"));
  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload();
  await expect(html(page)).not.toHaveAttribute("data-theme");
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(21, 18, 43)");
});
