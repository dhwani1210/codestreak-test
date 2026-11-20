import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { expect, test, type Page } from "@playwright/test";
import { skipPlacement } from "./helpers";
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
type Lesson = { id: string; title: string; questions: Q[] };

function loadLesson(n: number): Lesson {
  return parse(readFileSync(`content/python/lessons/l1-u1-lesson${n}.yaml`, "utf8")) as Lesson;
}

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

async function answerCorrectly(page: Page, q: Q) {
  await selectAnswer(page, q);
  await page.getByRole("button", { name: "Check" }).click();
  await expect(page.getByRole("status")).toContainText("Correct");
  await expectFocusOnFeedback(page);
}

async function expectTappable(page: Page, name: string) {
  const btn = page.getByRole("button", { name, exact: true });
  await btn.waitFor();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const box = (await btn.boundingBox())!;
  const vh = page.viewportSize()!.height;
  expect(box.y + box.height).toBeLessThanOrEqual(vh - 16);
  const isSelf = await btn.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return top === el || el.contains(top);
  });
  expect(isSelf).toBe(true);
}

async function expectFocusOnFeedback(page: Page) {
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe("BODY");
  await expect(page.getByRole("status")).toBeFocused();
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

test.describe.serial("lesson flow", () => {
  let page: Page;
  const lesson1 = loadLesson(1);
  const lesson2 = loadLesson(2);

  test.beforeAll(async ({ browser }) => {
    page = await (await browser.newContext()).newPage();
    await page.goto("/signup");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign up" }).click();
    await expect(page).toHaveURL(/\/onboarding$/);
    await page.getByLabel("Username").fill(username);
    await page.getByRole("button", { name: "Start learning" }).click();
    await skipPlacement(page);
  });

  test.afterAll(async () => {
    await page.context().close();
  });

  test("path shows today's challenge; locked lessons are not reachable", async () => {
    await expect(page.getByRole("heading", { name: "Today's challenge" })).toBeVisible();
    await expect(page.getByText("about 5 minutes")).toBeVisible();
    await page.goto(`/lesson/${lesson2.id}`);
    await expect(page.getByRole("heading", { name: "This lesson is locked" })).toBeVisible();
    await page.getByRole("link", { name: "Back to path" }).click();
    await expect(page).toHaveURL(/\/learn$/);

    await page.goto("/lesson/no-such-lesson");
    // Unknown lessons get the branded 404 with a way back to the path.
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Go to your lessons" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "This lesson is locked" })).toHaveCount(0);
  });

  test("resume, offline retry, completion, summary", async () => {
    await page.goto("/learn");
    await page.getByRole("link", { name: "Start" }).click();
    await expect(page.getByText("Question 1 of 3")).toBeVisible();

    await answerCorrectly(page, lesson1.questions[0]);
    await page.reload();
    await expect(page.getByText("Question 2 of 3")).toBeVisible();

    // Offline: answer is kept, nothing advances, Retry saves it.
    const q2 = lesson1.questions[1];
    // tap_bug lines are accessible, keyboard-focusable buttons.
    const line1 = page.getByRole("button", { name: /^Line 1:/ });
    await expect(line1).toBeVisible();
    await line1.focus();
    await expect(line1).toBeFocused();
    await selectAnswer(page, q2);
    await page.context().setOffline(true);
    await page.getByRole("button", { name: "Check" }).click();
    await expect(page.getByText("Not saved")).toBeVisible();
    await expect(page.getByText("Question 2 of 3")).toBeVisible();
    await page.context().setOffline(false);
    await page.getByRole("button", { name: "Retry" }).click();
    await expect(page.getByRole("status")).toContainText("Correct");
    await expectFocusOnFeedback(page);
    // Inline code in the explanation renders as <code>, never as literal backticks.
    const feedback = page.getByRole("status");
    await expect(feedback.locator("code")).toHaveText("- 1");
    expect(await feedback.innerText()).not.toContain("`");
    await expect(
      page.getByRole("button", { name: new RegExp(`^Line ${q2.answer.line}:.*correct line`) }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();

    await expect(page.getByText("Question 3 of 3")).toBeVisible();

    // Online but the server fails: a different message, Retry still saves.
    const q3 = lesson1.questions[2];
    await selectAnswer(page, q3);
    const failServerActions = (route: import("@playwright/test").Route) =>
      route.request().method() === "POST"
        ? route.fulfill({ status: 500, body: "boom" })
        : route.fallback();
    await page.route("**/lesson/**", failServerActions);
    await page.getByRole("button", { name: "Check" }).click();
    await expect(page.getByText("Couldn't save — try again")).toBeVisible();
    await expect(page.getByText("check your connection")).toHaveCount(0);
    await page.unroute("**/lesson/**", failServerActions);
    await page.getByRole("button", { name: "Retry" }).click();
    await expect(page.getByRole("status")).toContainText("Correct");
    await page.getByRole("button", { name: "Finish" }).click();

    await expect(page.getByText("+45 XP")).toBeVisible();
    await expect(page.getByText(/Streak: 1 day/)).toBeVisible();
    await page.getByRole("link", { name: "Back to path" }).click();

    await expect(page).toHaveURL(/\/learn$/);
    await expect(page.getByText(/Daily goal done/)).toBeVisible();
    await expect(page.getByText("Any lesson, mistakes review, practice or level test keeps your streak.")).toBeVisible();
    await expect(page.getByText("Streak: 1 day", { exact: true })).toBeAttached();
    await expect(page.getByText(/1 days/)).toHaveCount(0);
    await expect(page.getByRole("link", { name: new RegExp(`${lesson2.title}.*Available`) })).toBeVisible();
    // The freeze explanation moved off /learn into Settings.
    await expect(page.getByText(/Freezes save your streak if you miss a day/)).toHaveCount(0);
    await page.goto("/settings");
    await expect(page.getByText(/Freezes save your streak if you miss a day/)).toBeVisible();
  });

  test("375px: code block scrolls inside its box, lines are tappable", async () => {
    await page.setViewportSize({ width: 375, height: 740 });
    await page.goto("/dev/codeblock");
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(sideways).toBeLessThanOrEqual(375);

    const box = page.getByTestId("code-box");
    const dims = await box.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
    expect(dims.sw).toBeGreaterThan(dims.cw);

    const lines = page.getByRole("button", { name: /^Line \d+:/ });
    const count = await lines.count();
    expect(count).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < count; i++) {
      const b = await lines.nth(i).boundingBox();
      expect(b!.height).toBeGreaterThanOrEqual(44);
    }

    await page.keyboard.press("Tab");
    await expect(lines.first()).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(lines.nth(1)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(lines.nth(1)).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("selected")).toHaveText("Selected line 2");
  });

  test("375x740: Check and Finish/Continue stay tappable above the bottom edge", async () => {
    await page.setViewportSize({ width: 375, height: 740 });
    await page.goto(`/lesson/${lesson2.id}`);
    const n = lesson2.questions.length;
    for (let i = 0; i < n; i++) {
      const q = lesson2.questions[i];
      await expect(page.getByText(`Question ${i + 1} of ${n}`)).toBeVisible();
      await selectAnswer(page, q);
      await expectTappable(page, "Check");
      await page.getByRole("button", { name: "Check" }).click();
      await expect(page.getByRole("status")).toContainText("Correct");
      const last = i === n - 1;
      await expectTappable(page, last ? "Finish" : "Continue");
      await page.getByRole("button", { name: last ? "Finish" : "Continue" }).click();
    }
  });
});
