import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { expect, test, type Page } from "@playwright/test";
import { parse } from "yaml";

loadEnvFile(".env.test.local");

const email = `e2e-${Math.random().toString(36).slice(2, 10)}@example.com`;
const password = `pw-${Math.random().toString(36).slice(2, 12)}-x`;
const username = `e2e_${Math.random().toString(36).slice(2, 8)}`;

type Q = {
  id: string;
  type: string;
  choices?: { id: string; text: string }[];
  answer: { kind: string; choiceId?: string; line?: number; verdict?: string; reasonId?: string };
};

const placement = parse(readFileSync("content/python/placement.yaml", "utf8")) as { questions: Q[] };

async function selectAnswer(page: Page, q: Q) {
  const a = q.answer;
  if (a.kind === "line") {
    await page.getByRole("button", { name: new RegExp(`^Line ${a.line}:`) }).click();
  } else if (a.kind === "choice") {
    const text = q.choices!.find((c) => c.id === a.choiceId)!.text;
    await page.getByRole("radio", { name: text, exact: true }).check();
  } else if (a.verdict === "approve") {
    await page.getByRole("button", { name: "Approve" }).click();
  } else {
    await page.getByRole("button", { name: "Request changes" }).click();
    const text = q.choices!.find((c) => c.id === a.reasonId)!.text;
    await page.getByRole("radio", { name: text, exact: true }).check();
  }
}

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

test("new user takes the placement quiz and starts at Level 5", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByLabel("Username").fill(username);
  await page.getByRole("button", { name: "Start learning" }).click();

  await expect(page).toHaveURL(/\/placement$/);
  await expect(
    page.getByText("8 quick questions, about 2 minutes. Strong students can start higher up the map."),
  ).toBeVisible();
  // Unplaced learners cannot reach the path.
  await page.goto("/learn");
  await expect(page).toHaveURL(/\/placement$/);

  await page.getByRole("button", { name: "Start", exact: true }).click();
  for (let i = 0; i < placement.questions.length; i++) {
    await expect(page.getByText(`Question ${i + 1} of 8`)).toBeVisible();
    await selectAnswer(page, placement.questions[i]);
    await page.getByRole("button", { name: "Check" }).click();
    await expect(page.getByRole("status")).toContainText(/Correct|Not quite|Incorrect/);
    await page.getByRole("button", { name: i === 7 ? "Finish" : "Continue" }).click();
  }

  await expect(page.getByRole("heading", { name: "We recommend Level 5" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Start at Level 1/ })).toBeVisible();
  await page.getByRole("button", { name: /Start at Level 5/ }).click();

  await expect(page).toHaveURL(/\/learn$/);
  const level1 = page.locator("section", { has: page.getByRole("heading", { name: /^Level 1:/ }) });
  const level5 = page.locator("section", { has: page.getByRole("heading", { name: /^Level 5:/ }) });
  await expect(level1.getByRole("link", { name: /Available/ }).first()).toBeVisible();
  await expect(level5.getByRole("link", { name: /Available/ }).first()).toBeVisible();

  // Placed: the placement page is no longer reachable.
  await page.goto("/placement");
  await expect(page).toHaveURL(/\/learn$/);
});
