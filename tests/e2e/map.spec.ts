import { createClient } from "@supabase/supabase-js";
import { loadEnvFile } from "node:process";
import { expect, test } from "@playwright/test";
import { skipPlacement } from "./helpers";

loadEnvFile(".env.test.local");

const rand = () => Math.random().toString(36).slice(2, 8);
const email = `e2e-${rand()}${rand()}@example.com`;
const password = `pw-${rand()}-xx`;
const username = `e2e_m${rand()}`;

test.afterAll(async () => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const user = data?.users.find((u) => u.email === email);
  if (user) await admin.auth.admin.deleteUser(user.id);
});

test("locked worlds are folded away until opened; the banner and skip-ahead chest stay visible", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByLabel("Username").fill(username);
  await page.getByRole("button", { name: "Start learning" }).click();
  await skipPlacement(page);

  const world2 = page.locator("section", { has: page.getByRole("heading", { name: /^Level 2:/ }) });
  await expect(world2.getByRole("heading", { name: /^Level 2:/ })).toBeVisible();
  await expect(world2.getByRole("heading", { name: "Level 2 test — skip ahead" })).toBeVisible();
  const peek = world2.locator("details.world-peek");
  await expect(peek).not.toHaveAttribute("open");
  await expect(world2.getByText("Locked", { exact: true }).first()).toBeHidden();

  await world2.getByText(/lessons locked — show/).click();
  await expect(peek).toHaveAttribute("open", "");
  await expect(world2.getByText("Locked", { exact: true }).first()).toBeVisible();

  // World 1 is open, so its stones show without a disclosure; the quest card can jump to them.
  const world1 = page.locator("section", { has: page.getByRole("heading", { name: /^Level 1:/ }) });
  await expect(world1.locator("details.world-peek")).toHaveCount(0);
  await page.getByRole("link", { name: "Jump to current lesson" }).click();
  await expect(page).toHaveURL(/#current-stop$/);
  await expect(page.locator("#current-stop")).toBeInViewport();
});
