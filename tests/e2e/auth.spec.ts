import { createClient } from "@supabase/supabase-js";
import { loadEnvFile } from "node:process";
import { expect, test } from "@playwright/test";
import { skipPlacement } from "./helpers";

loadEnvFile(".env.test.local");

const email = `e2e-${Math.random().toString(36).slice(2, 10)}@example.com`;
const password = `pw-${Math.random().toString(36).slice(2, 12)}-x`;
const username = `e2e_${Math.random().toString(36).slice(2, 8)}`;

test.afterAll(async () => {
  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const user = data?.users.find((u) => u.email === email);
  if (user) await admin.auth.admin.deleteUser(user.id);
});

test("sign up, onboard, sign out, guarded", async ({ page }) => {
  // New visitors land on sign-up; the login page offers a full-width way there too.
  await page.goto("/");
  await expect(page).toHaveURL(/\/signup$/);
  await page.goto("/login");
  await expect(page.getByRole("link", { name: "Create an account" })).toBeVisible();

  await page.goto("/learn");
  await expect(page).toHaveURL(/\/login$/);

  await page.goto("/signup");
  await expect(
    page.getByText("You can delete your account at any time in Settings."),
  ).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await expect(page.getByLabel("Password")).toHaveAccessibleDescription("At least 8 characters");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await expect(page.getByText("We use this to decide when your day starts for streaks.")).toBeVisible();

  await page.getByLabel("Username").fill(username);
  await page.getByRole("button", { name: "Start learning" }).click();
  await skipPlacement(page);
  await expect(page.getByRole("heading", { name: "Your lessons" })).toBeVisible();
  // Streak count is announced through visually hidden text, not an aria-label on a span.
  await expect(page.getByText("Streak: 0 days")).toHaveClass(/sr-only/);

  // Signed in with a username: auth pages and / bounce to /learn.
  await page.goto("/login");
  await expect(page).toHaveURL(/\/learn$/);
  await page.goto("/");
  await expect(page).toHaveURL(/\/learn$/);

  // The top bar has no sign-out; it lives in Settings.
  await expect(page.getByRole("banner").getByRole("button", { name: "Sign out" })).toHaveCount(0);
  await page.goto("/settings");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/learn");
  await expect(page).toHaveURL(/\/login$/);
});

test("unknown pages show the branded 404 with a way back", async ({ page }) => {
  const res = await page.goto("/no-such-page");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await expect(page.getByText("This page doesn't exist.")).toBeVisible();
  await page.getByRole("link", { name: "Go to your lessons" }).click();
  // Signed out, /learn sends visitors to log in.
  await expect(page).toHaveURL(/\/login$/);
});
