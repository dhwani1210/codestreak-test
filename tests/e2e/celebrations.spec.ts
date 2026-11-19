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

type Q = {
  id: string;
  type: string;
  choices?: { id: string; text: string }[];
  answer: {
    kind: string;
    choiceId?: string;
    line?: number;
    verdict?: string;
    reasonId?: string;
  };
};
type Lesson = { id: string; questions: Q[] };

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

function loadLesson(id: string): Lesson {
  return parse(
    readFileSync(`content/python/lessons/${id}.yaml`, "utf8"),
  ) as Lesson;
}

async function selectAnswer(page: Page, q: Q) {
  const a = q.answer;
  if (a.kind === "line") {
    await page
      .getByRole("button", { name: new RegExp(`^Line ${a.line}:`) })
      .click();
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

async function playLesson(page: Page, lessonId: string) {
  const lesson = loadLesson(lessonId);
  await page.goto(`/lesson/${lessonId}`);
  for (const [i, q] of lesson.questions.entries()) {
    await expect(page.getByText(`Question ${i + 1} of 3`)).toBeVisible();
    await selectAnswer(page, q);
    await page.getByRole("button", { name: "Check" }).click();
    await expect(page.getByRole("status")).toContainText("Correct");
    await page
      .getByRole("button", { name: i === 2 ? "Finish" : "Continue" })
      .click();
  }
}

async function userId(): Promise<string> {
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  return data!.users.find((u) => u.email === email)!.id;
}

async function seedCompleted(lessonIds: string[]) {
  const id = await userId();
  const { error } = await admin.from("lesson_attempts").insert(
    lessonIds.map((lesson_id) => ({
      user_id: id,
      lesson_id,
      completed_at: "2026-01-01T10:00:00Z",
      completed_local_date: "2026-01-01",
    })),
  );
  expect(error).toBeNull();
}

test.afterAll(async () => {
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const user = data?.users.find((u) => u.email === email);
  if (user) await admin.auth.admin.deleteUser(user.id);
});

test.describe.serial("celebrations", () => {
  let page: Page;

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

  test("learn header shows freezes; the mute toggle lives in Settings and persists", async () => {
    await expect(page.getByText("0 streak freezes")).toBeAttached();
    // The sound toggle was moved out of the top bar into Settings (owner request).
    await expect(page.getByRole("button", { name: /Mute sounds/ })).toHaveCount(0);
    await page.goto("/settings");
    const toggle = page.getByRole("button", { name: /Mute sounds/ });
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await expect(
      page.getByRole("button", { name: /Mute sounds/ }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  const all = [1, 2, 3, 4, 5].flatMap((l) =>
    [1, 2, 3].flatMap((u) => [1, 2, 3, 4].map((n) => `l${l}-u${u}-lesson${n}`)),
  );

  test("finishing the last lesson of l1-u3 shows unit and level complete", async () => {
    await seedCompleted(all.slice(0, 11));
    await playLesson(page, "l1-u3-lesson4");
    await expect(page.getByText("Unit complete!")).toBeVisible();
    await expect(page.getByText("Level complete!")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /course complete/i }),
    ).toHaveCount(0);
  });

  test("finishing the last lesson shows the course-complete screen once", async () => {
    await seedCompleted(all.slice(12, 59));
    await playLesson(page, "l5-u3-lesson4");
    await expect(
      page.getByRole("heading", { name: /course complete/i }),
    ).toBeVisible();
    await expect(page.getByText("Total XP")).toBeVisible();
    await expect(page.getByText("Longest streak")).toBeVisible();
    await expect(page.getByText("Questions answered")).toBeVisible();
    await expect(
      page.getByText("Practice keeps your streak going"),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Start practice" }),
    ).toBeVisible();

    // Replaying a finished lesson is read-only and never shows it again.
    await page.goto("/lesson/l5-u3-lesson4");
    await expect(
      page.getByRole("heading", { name: /course complete/i }),
    ).toHaveCount(0);
  });
});
