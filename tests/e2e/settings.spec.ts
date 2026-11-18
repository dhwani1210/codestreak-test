import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { expect, test } from "@playwright/test";
import { skipPlacement } from "./helpers";

loadEnvFile(".env.test.local");

const rand = () => Math.random().toString(36).slice(2, 8);
const email = `e2e-${rand()}${rand()}@example.com`;
const password = `pw-${rand()}-xx`;
const username = `e2e_s${rand()}`;
const renamed = `e2e_r${rand()}`;

const admin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

test.afterAll(async () => {
  const db = admin();
  const { data } = await db.auth.admin.listUsers({ perPage: 1000 });
  const me = data?.users.find((u) => u.email === email);
  if (me) {
    await db.from("groups").delete().eq("owner_id", me.id);
    await db.auth.admin.deleteUser(me.id);
  }
});

test("change username in settings and see it on a group page", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByLabel("Username").fill(username);
  await page.getByRole("button", { name: "Start learning" }).click();
  await skipPlacement(page);

  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByLabel("Username", { exact: true })).toHaveValue(username);
  await expect(page.getByText("3–20 letters, numbers or underscores")).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Download my data" }).click(),
  ]);
  const path = await download.path();
  expect(JSON.parse(readFileSync(path, "utf8"))).toHaveProperty("profile");
  await expect(page.getByText("Your download has started.")).toBeVisible();
  // Taken username: error shown and the typed value is kept.
  const db = admin();
  const other = await db.auth.admin.createUser({
    email: `e2e-${rand()}${rand()}@example.com`,
    password,
    email_confirm: true,
  });
  if (other.error) throw other.error;
  try {
    const taken = `e2e_t${rand()}`;
    const up = await db.from("profiles").update({ username: taken }).eq("id", other.data.user.id);
    if (up.error) throw up.error;
    await page.getByLabel("Username", { exact: true }).fill(taken);
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "taken" })).toBeVisible();
    await expect(page.getByLabel("Username", { exact: true })).toHaveValue(taken);
    await page.getByLabel("Username", { exact: true }).fill(`${taken}x`);
    await expect(page.getByRole("alert").filter({ hasText: "taken" })).toHaveCount(0);
    await page.getByLabel("Username", { exact: true }).fill(taken);
  } finally {
    await db.auth.admin.deleteUser(other.data.user.id);
  }
  await page.getByLabel("Username", { exact: true }).fill(renamed);
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Settings saved." })).toBeVisible();

  await page.getByRole("link", { name: "Back to lessons" }).click();
  await expect(page).toHaveURL(/\/learn$/);
  await page.getByRole("link", { name: "Groups" }).click();
  await page.getByLabel("Group name").fill("Renamed crew");
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page).toHaveURL(/\/groups\/[0-9a-f-]{36}$/);
  await expect(page.getByText(renamed).first()).toBeVisible();
  await expect(page.getByText(username)).toHaveCount(0);
});

test("delete account from settings", async ({ page }) => {
  const delEmail = `e2e-${rand()}${rand()}@example.com`;
  const delName = `e2e_d${rand()}`;
  await page.goto("/signup");
  await page.getByLabel("Email").fill(delEmail);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByLabel("Username").fill(delName);
  await page.getByRole("button", { name: "Start learning" }).click();
  await skipPlacement(page);

  await page.goto("/settings");
  await page.getByLabel("Type your username to confirm").fill("not_my_name");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Nothing was deleted" })).toBeVisible();

  await page.getByLabel("Type your username to confirm").fill(delName);
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page).toHaveURL(/\/account-deleted$/);
  await expect(page.getByText("Your account has been deleted.").first()).toBeVisible();

  await page.goto("/learn");
  await expect(page).toHaveURL(/\/login$/);

  const { data } = await admin().auth.admin.listUsers({ perPage: 1000 });
  expect(data?.users.find((u) => u.email === delEmail)).toBeUndefined();
});

test("settings requires onboarding when there is no username", async ({ page }) => {
  const e = `e2e-${rand()}${rand()}@example.com`;
  await page.goto("/signup");
  await page.getByLabel("Email").fill(e);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/onboarding$/);
  const db = admin();
  const { data } = await db.auth.admin.listUsers({ perPage: 1000 });
  const me = data?.users.find((u) => u.email === e);
  if (me) await db.auth.admin.deleteUser(me.id);
});

async function newPlacedUser(page: import("@playwright/test").Page, e: string) {
  await page.goto("/signup");
  await page.getByLabel("Email").fill(e);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign up" }).click();
  await page.getByLabel("Username").fill(`e2e_p${rand()}`);
  await page.getByRole("button", { name: "Start learning" }).click();
  await skipPlacement(page);
  const { data } = await admin().auth.admin.listUsers({ perPage: 1000 });
  const me = data?.users.find((u) => u.email === e);
  if (!me) throw new Error("user missing");
  return me.id;
}

test("an already-open level test shows a message (unlocked via placement)", async ({ page }) => {
  const id = await newPlacedUser(page, `e2e-${rand()}${rand()}@example.com`);
  const db = admin();
  try {
    await db.from("profiles").update({ unlocked_level: 2 }).eq("id", id);
    await page.goto("/level-test/2");
    await expect(page.getByText("Level 2 is already open — you don't need this test.")).toBeVisible();
    await page.getByRole("link", { name: "Back to your lessons" }).click();
    await expect(page).toHaveURL(/\/learn$/);
  } finally {
    await db.auth.admin.deleteUser(id);
  }
});

test("an already-open level test shows a message (opened by finishing level 1 lessons)", async ({ page }) => {
  const id = await newPlacedUser(page, `e2e-${rand()}${rand()}@example.com`);
  const db = admin();
  try {
    // A level-2 test is offered first while level 1 is unfinished.
    await page.goto("/level-test/2");
    await expect(page).toHaveURL(/\/level-test\/2$/);
    await expect(page.getByText("already open")).toHaveCount(0);
    const units = await db.from("units").select("id").eq("level_number", 1);
    const lessons = await db
      .from("lessons")
      .select("id")
      .in("unit_id", (units.data ?? []).map((u) => u.id as string));
    const now = new Date().toISOString();
    for (const l of lessons.data ?? []) {
      const r = await db.from("lesson_attempts").insert({
        user_id: id,
        lesson_id: l.id,
        completed_at: now,
        completed_local_date: now.slice(0, 10),
        xp_earned: 10,
      });
      if (r.error) throw r.error;
    }
    await page.goto("/level-test/2");
    await expect(page.getByText("Level 2 is already open — you don't need this test.")).toBeVisible();
  } finally {
    await db.auth.admin.deleteUser(id);
  }
});
