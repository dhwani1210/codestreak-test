import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { expect, test, type Page } from "@playwright/test";
import { parse } from "yaml";
import { skipPlacement } from "./helpers";

loadEnvFile(".env.test.local");

const email = `e2e-${Math.random().toString(36).slice(2, 10)}@example.com`;
const password = `pw-${Math.random().toString(36).slice(2, 12)}-x`;
const username = `e2e_${Math.random().toString(36).slice(2, 8)}`;
const email2 = `e2e-${Math.random().toString(36).slice(2, 10)}@example.com`;
const username2 = `e2e_${Math.random().toString(36).slice(2, 8)}`;

type Q = {
  id: string;
  type: string;
  prompt: string;
  code: string;
  choices?: { id: string; text: string }[];
  answer: { kind: string; choiceId?: string; line?: number; verdict?: string; reasonId?: string };
};

const levelTest = parse(readFileSync("content/python/level-tests/level-2.yaml", "utf8")) as {
  questions: Q[];
};

/** Whitespace and digits (line numbers) removed, so rendered code compares with the source. */
const norm = (t: string) => t.replace(/[\s\d]/g, "");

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
  for (const user of data?.users.filter((u) => u.email === email || u.email === email2) ?? []) {
    await admin.auth.admin.deleteUser(user.id);
  }
});

test("learner skips ahead by passing the Level 2 test", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByLabel("Username").fill(username);
  await page.getByRole("button", { name: "Start learning" }).click();
  await skipPlacement(page);

  await expect(page.getByRole("heading", { name: "Level 2 test — skip ahead" })).toBeVisible();
  await page.getByRole("link", { name: "Take the test" }).click();
  await expect(page).toHaveURL(/\/level-test\/2$/);
  await expect(
    page.getByRole("heading", {
      name: "Level 2 test — 8 questions, pass with 7 of 8 to unlock Level 2",
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Start", exact: true }).click();

  // Read the sampled question count N from "Question 1 of N".
  const counter = page.getByText(/^Question 1 of \d+$/);
  await expect(counter).toBeVisible();
  const total = Number((await counter.innerText()).match(/of (\d+)/)![1]);
  for (let i = 0; i < total; i++) {
    await expect(page.getByText(`Question ${i + 1} of ${total}`)).toBeVisible();
    // Level tests sample and shuffle each session: find the shown question by prompt + code.
    const shownCode = norm(await page.getByTestId("code-box").innerText());
    const current = levelTest.questions.find(
      (q) => norm(q.code) === shownCode,
    ) as Q | undefined;
    expect(current, "the shown question is one of the level's pool").toBeDefined();
    await selectAnswer(page, current!);
    await page.getByRole("button", { name: "Check" }).click();
    await expect(page.getByRole("status")).toContainText(/Correct|Not quite|Incorrect/);
    await page.getByRole("button", { name: i === total - 1 ? "Finish" : "Continue" }).click();
  }

  await expect(page.getByRole("heading", { name: "Passed" })).toBeVisible();
  await expect(page.getByText("Score: 8 / 8")).toBeVisible();
  await expect(page.getByText("80 XP earned")).toBeVisible();
  await expect(page.getByText("Streak: 1 day")).toBeVisible();
  await page.getByRole("link", { name: "Back to path" }).click();

  await expect(page).toHaveURL(/\/learn$/);
  const level2 = page.locator("section", { has: page.getByRole("heading", { name: /^Level 2:/ }) });
  await expect(level2.getByRole("link", { name: /Available/ }).first()).toBeVisible();
});

const lesson1 = parse(readFileSync("content/python/lessons/l1-u1-lesson1.yaml", "utf8")) as {
  questions: Q[];
};

test("a missed lesson question appears under Review mistakes until answered correctly", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Email").fill(email2);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByLabel("Username").fill(username2);
  await page.getByRole("button", { name: "Start learning" }).click();
  await skipPlacement(page);

  await page.getByRole("link", { name: "Start", exact: true }).click();
  await expect(page.getByText("Question 1 of 3")).toBeVisible();
  const [q1, ...rest] = lesson1.questions;
  expect(q1.answer.kind).toBe("choice");
  const wrongChoice = q1.choices!.find((c) => c.id !== q1.answer.choiceId)!;
  await page.getByRole("radio", { name: wrongChoice.text, exact: true }).check();
  await page.getByRole("button", { name: "Check" }).click();
  await expect(page.getByRole("status")).toContainText(/Not quite|Incorrect/);
  await page.getByRole("button", { name: "Continue" }).click();
  for (const [i, q] of rest.entries()) {
    await selectAnswer(page, q);
    await page.getByRole("button", { name: "Check" }).click();
    await expect(page.getByRole("status")).toContainText("Correct");
    await page.getByRole("button", { name: i === rest.length - 1 ? "Finish" : "Continue" }).click();
  }
  await page.getByRole("link", { name: "Back to path" }).click();
  await expect(page).toHaveURL(/\/learn$/);

  await expect(page.getByRole("heading", { name: "Review 1 mistake", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Review mistakes" }).click();
  await expect(page).toHaveURL(/\/mistakes$/);
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByText("Question 1 of 1")).toBeVisible();
  await selectAnswer(page, q1);
  await page.getByRole("button", { name: "Check" }).click();
  await expect(page.getByRole("status")).toContainText("Correct");
  // The visible "Correct answer" tag is separated from the option text in the accessible name.
  const correctText = q1.choices!.find((c) => c.id === q1.answer.choiceId)!.text;
  await expect(
    page.getByRole("radio", { name: `${correctText} — Correct answer`, exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(page.getByRole("heading", { name: "Review complete" })).toBeVisible();
  await expect(page.getByText("Score: 1 / 1")).toBeVisible();
  await expect(page.getByTestId("mistakes-progress")).toHaveText("1 cleared this session · no mistakes left");
  await page.getByRole("link", { name: "Back to path" }).click();

  await expect(page).toHaveURL(/\/learn$/);
  await expect(page.getByRole("heading", { name: /Review \d+ mistake/ })).toHaveCount(0);

  // No mistakes left: the page explains instead of silently redirecting.
  await page.goto("/mistakes");
  await expect(page).toHaveURL(/\/mistakes$/);
  await expect(page.getByText("No mistakes to review — nice work.")).toBeVisible();
  await expect(page.getByText("Questions you got wrong come back here.")).toBeVisible();
  await page.getByRole("link", { name: "Back to lessons" }).click();
  await expect(page).toHaveURL(/\/learn$/);

  await page.goto("/groups");
  await expect(page.getByText(/Study groups keep each other going: up to 5 people/)).toBeVisible();

  // Practice not open yet: explained, not redirected.
  await page.goto("/practice");
  await expect(page).toHaveURL(/\/practice$/);
  await expect(page.getByText("Practice opens once you've finished the lessons at your level")).toBeVisible();
});
