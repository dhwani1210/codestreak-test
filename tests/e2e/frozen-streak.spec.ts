import { createClient } from "@supabase/supabase-js";
import { loadEnvFile } from "node:process";
import { expect, test, type Page } from "@playwright/test";
import { skipPlacement } from "./helpers";

loadEnvFile(".env.test.local");

const rand = () => Math.random().toString(36).slice(2, 10);
const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const emails: string[] = [];

async function signUp(page: Page, tag: string) {
  const email = `e2e-${rand()}@example.com`;
  emails.push(email);
  await page.goto("/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(`pw-${rand()}-x`);
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByLabel("Username").fill(`${tag}_${rand().slice(0, 5)}`);
  await page.getByRole("button", { name: "Start learning" }).click();
  await skipPlacement(page);
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  return data!.users.find((u) => u.email === email)!.id;
}

/** The learner's local calendar date `daysAgo` days back, in their profile time zone. */
async function localDateDaysAgo(userId: string, daysAgo: number): Promise<string> {
  const { data } = await admin.from("profiles").select("time_zone").eq("id", userId).single();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: data!.time_zone });
  const [y, m, d] = today.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d - daysAgo)).toISOString().slice(0, 10);
}

test.afterAll(async () => {
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  for (const u of data?.users ?? []) {
    if (u.email && emails.includes(u.email)) await admin.auth.admin.deleteUser(u.id);
  }
});

test("a streak kept alive by a freeze shows as frozen in the HUD and on /learn", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  const id = await signUp(page, "frozen");
  const { error } = await admin
    .from("profiles")
    .update({
      current_streak: 3,
      longest_streak: 3,
      last_completed_date: await localDateDaysAgo(id, 2),
      streak_freezes: 1,
    })
    .eq("id", id);
  expect(error).toBeNull();

  await page.goto("/learn");
  const chip = page.locator(".chip-streak");
  await expect(chip).toHaveClass(/chip-frozen/);
  await expect(chip).toHaveAttribute("data-frozen", "true");
  const message = "Streak: 3 days — frozen. Do a lesson today to keep it.";
  await expect(chip.getByText(message)).toHaveClass(/sr-only/);
  await expect(chip.getByText("You have 1 streak freeze.")).toBeAttached();
  await expect(page.getByTestId("streak-frozen")).toContainText(message);
  // The separate freezes chip is gone; XP says what it is.
  await expect(page.locator(".chip-freeze")).toHaveCount(0);
  await expect(page.locator(".chip-xp")).toContainText("XP");
  // The freeze count and explanation live in Settings.
  await page.goto("/settings");
  await expect(page.getByText(/You have 1 freeze\./)).toBeVisible();
  await page.context().close();
});

test("a learner who completed a lesson today does not see a frozen streak", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  const id = await signUp(page, "warm");
  const { error } = await admin
    .from("profiles")
    .update({
      current_streak: 3,
      longest_streak: 3,
      last_completed_date: await localDateDaysAgo(id, 0),
      streak_freezes: 1,
    })
    .eq("id", id);
  expect(error).toBeNull();

  await page.goto("/learn");
  await expect(page.getByText("Streak: 3 days", { exact: true })).toHaveClass(/sr-only/);
  await expect(page.locator(".chip-streak")).not.toHaveClass(/chip-frozen/);
  await expect(page.locator(".chip-streak")).not.toHaveAttribute("data-frozen", /.*/);
  await expect(page.getByTestId("streak-frozen")).toHaveCount(0);
  await page.context().close();
});
