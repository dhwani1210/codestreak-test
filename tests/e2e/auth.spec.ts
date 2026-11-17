import { createClient } from "@supabase/supabase-js";
import { loadEnvFile } from "node:process";
import { expect, test } from "@playwright/test";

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
  await page.goto("/learn");
  await expect(page).toHaveURL(/\/login$/);

  await page.goto("/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);

  await page.getByLabel("Username").fill(username);
  await page.getByRole("button", { name: "Start learning" }).click();
  await expect(page).toHaveURL(/\/learn$/);
  await expect(page.getByRole("heading", { name: "Your lessons" })).toBeVisible();

  // Signed in with a username: auth pages bounce to /learn.
  await page.goto("/login");
  await expect(page).toHaveURL(/\/learn$/);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/learn");
  await expect(page).toHaveURL(/\/login$/);
});
