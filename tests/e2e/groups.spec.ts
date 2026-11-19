import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { parse } from "yaml";
import { skipPlacement } from "./helpers";

loadEnvFile(".env.test.local");

const rand = () => Math.random().toString(36).slice(2, 8);
const people = ["a", "b", "c"].map((k) => ({
  k,
  email: `e2e-${rand()}${rand()}@example.com`,
  password: `pw-${rand()}-xx`,
  username: `e2e_${k}${rand()}`,
}));
const [A, B, C] = people;
const nudgers = ["n1", "n2"].map((k) => ({
  k,
  email: `e2e-${rand()}${rand()}@example.com`,
  password: `pw-${rand()}-xx`,
  username: `e2e_${k}${rand()}`,
}));
const [N1, N2] = nudgers;
const sameDay = ["s1", "s2"].map((k) => ({
  k,
  email: `e2e-${rand()}${rand()}@example.com`,
  password: `pw-${rand()}-xx`,
  username: `e2e_${k}${rand()}`,
}));
const [S1, S2] = sameDay;
const narrow = {
  k: "w",
  email: `e2e-${rand()}${rand()}@example.com`,
  password: `pw-${rand()}-xx`,
  username: `e2e_${"w".repeat(20)}`.slice(0, 20),
};
const LONG_NAME = "G".repeat(40);

type Q = {
  type: string;
  choices?: { id: string; text: string }[];
  answer: { kind: string; choiceId?: string; line?: number; verdict?: string; reasonId?: string };
};
const lesson1 = parse(readFileSync("content/python/lessons/l1-u1-lesson1.yaml", "utf8")) as {
  questions: Q[];
};

const admin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

test.afterAll(async () => {
  const db = admin();
  const { data } = await db.auth.admin.listUsers({ perPage: 1000 });
  const mine = data?.users.filter((u) => [...people, ...nudgers, ...sameDay, narrow].some((p) => p.email === u.email)) ?? [];
  const ids = mine.map((u) => u.id);
  if (ids.length > 0) await db.from("groups").delete().in("owner_id", ids);
  for (const u of mine) await db.auth.admin.deleteUser(u.id);
});

async function signUp(browser: Browser, p: (typeof people)[number]): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/signup");
  await page.getByLabel("Email").fill(p.email);
  await page.getByLabel("Password").fill(p.password);
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByLabel("Username").fill(p.username);
  await page.getByRole("button", { name: "Start learning" }).click();
  await skipPlacement(page);
  return page;
}

async function answer(page: Page, q: Q) {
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

test("create, join and view a study group", async ({ browser }) => {
  // Three sign-ups plus group setup take ~29s locally; the default 30s budget made this flaky.
  test.slow();
  const pageA = await signUp(browser, A);
  const pageB = await signUp(browser, B);
  const pageC = await signUp(browser, C);

  // A creates a group from the /learn header link.
  await pageA.getByRole("link", { name: "Groups" }).click();
  await expect(pageA).toHaveURL(/\/groups$/);
  await pageA.getByLabel("Group name").fill("Night owls");
  await pageA.getByRole("button", { name: "Create group" }).click();
  await expect(pageA).toHaveURL(/\/groups\/[0-9a-f-]{36}$/);
  await expect(pageA.getByRole("heading", { name: "Night owls" })).toBeVisible();
  const url = pageA.url();
  const code = (await pageA.getByTestId("invite-code").innerText()).trim();
  expect(code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
  await expect(pageA.getByText(/Today ends .*\(.+\)/)).toBeVisible();

  // B joins with a lowercase, dashed code.
  await pageB.goto("/groups");
  await pageB.getByLabel("Invite code").fill(`${code.slice(0, 4)}-${code.slice(4)}`.toLowerCase());
  await pageB.getByRole("button", { name: "Join group" }).click();
  await expect(pageB).toHaveURL(url);
  await expect(pageB.getByRole("heading", { name: "Night owls" })).toBeVisible();

  // Backdate both memberships so A and B are on today's roster.
  const db = admin();
  const { data: listed } = await db.auth.admin.listUsers({ perPage: 1000 });
  const idsAB = (listed?.users ?? [])
    .filter((u) => u.email === A.email || u.email === B.email)
    .map((u) => u.id);
  expect(idsAB).toHaveLength(2);
  const backdated = await db
    .from("group_members")
    .update({ joined_at: new Date(Date.now() - 3 * 86_400_000).toISOString() })
    .in("user_id", idsAB);
  expect(backdated.error).toBeNull();

  // B finishes a lesson.
  await pageB.goto("/learn");
  await pageB.getByRole("link", { name: "Start", exact: true }).click();
  await expect(pageB.getByText("Question 1 of 3")).toBeVisible();
  for (const [i, q] of lesson1.questions.entries()) {
    await answer(pageB, q);
    await pageB.getByRole("button", { name: "Check" }).click();
    await expect(pageB.getByRole("status")).toContainText("Correct");
    await pageB
      .getByRole("button", { name: i === lesson1.questions.length - 1 ? "Finish" : "Continue" })
      .click();
  }
  await expect(pageB.getByRole("link", { name: "Back to path" })).toBeVisible();

  // A's group page shows B ticked on today's roster and on the leaderboard with XP.
  await pageA.goto(url);
  const roster = pageA.getByRole("region", { name: "Today" });
  await expect(roster.getByRole("listitem").filter({ hasText: B.username })).toContainText("✓");
  await expect(roster.getByRole("listitem").filter({ hasText: A.username })).not.toContainText("✓");
  const board = pageA.getByRole("region", { name: /leaderboard/i });
  const row = board.getByRole("listitem").filter({ hasText: B.username });
  await expect(row).toBeVisible();
  await expect(row).toContainText(/[1-9]\d* XP/);

  // The group is listed for A with its progress.
  await pageA.goto("/groups");
  await expect(pageA.getByRole("link", { name: /Night owls/ })).toContainText("done today");

  // C is not a member.
  await pageC.goto(url);
  await expect(pageC.getByRole("heading", { name: "You're not in this group" })).toBeVisible();
  await expect(pageC.getByText("Night owls")).toHaveCount(0);
  await expect(pageC.getByText(code)).toHaveCount(0);
  await pageC.getByLabel("Invite code").fill("ZZZZZZZZ");
  await pageC.getByRole("button", { name: "Join group" }).click();
  await expect(pageC.getByText("That code doesn't match any group.")).toBeVisible();

  // Owner A removes B (after confirming); B no longer sees the group.
  pageA.on("dialog", (d) => void d.accept());
  await pageA.goto(url);
  await expect(pageA.getByRole("button", { name: `Remove ${A.username}` })).toHaveCount(0);
  await pageA.getByRole("button", { name: `Remove ${B.username}` }).click();
  await expect(pageA.getByRole("button", { name: `Remove ${B.username}` })).toHaveCount(0);
  await pageB.goto(url);
  await expect(pageB.getByRole("heading", { name: "You're not in this group" })).toBeVisible();

  // C joins, then owner A leaves: ownership passes to C (Remove buttons only for owners).
  await pageC.goto("/groups");
  await pageC.getByLabel("Invite code").fill(code);
  await pageC.getByRole("button", { name: "Join group" }).click();
  await expect(pageC).toHaveURL(url);
  await expect(pageC.getByRole("button", { name: /^Remove / })).toHaveCount(0);
  await pageA.getByRole("button", { name: "Leave group" }).click();
  await expect(pageA).toHaveURL(/\/groups\?left=1/);
  await expect(pageA.getByTestId("left-note")).toHaveText("You left the group. You can rejoin with the invite code.");
  // Rejoining shows a one-time welcome back, then A leaves again.
  await pageA.getByLabel("Invite code").fill(code);
  await pageA.getByRole("button", { name: "Join group" }).click();
  await expect(pageA).toHaveURL(url + "?welcome=back");
  await expect(pageA.getByTestId("welcome-back")).toHaveText("Welcome back");
  await pageA.reload();
  await expect(pageA.getByTestId("welcome-back")).toHaveCount(0);
  await pageA.getByRole("button", { name: "Leave group" }).click();
  await expect(pageA).toHaveURL(/\/groups\?left=1/);
  await pageC.goto(url);
  await expect(pageC.getByRole("heading", { name: "Night owls" })).toBeVisible();
  pageC.on("dialog", (d) => void d.accept());
  await pageC.getByRole("button", { name: "Leave group" }).click();
  await expect(pageC).toHaveURL(/\/groups\?left=1/);
});

test("nudge a groupmate; banner shows on /learn until they finish", async ({ browser }) => {
  const page1 = await signUp(browser, N1);
  const page2 = await signUp(browser, N2);

  await page1.goto("/groups");
  await page1.getByLabel("Group name").fill("Nudge club");
  await page1.getByRole("button", { name: "Create group" }).click();
  await expect(page1).toHaveURL(/\/groups\/[0-9a-f-]{36}$/);
  const url = page1.url();
  const code = (await page1.getByTestId("invite-code").innerText()).trim();

  await page2.goto("/groups");
  await page2.getByLabel("Invite code").fill(code);
  await page2.getByRole("button", { name: "Join group" }).click();
  await expect(page2).toHaveURL(url);

  const db = admin();
  const { data: listed } = await db.auth.admin.listUsers({ perPage: 1000 });
  const ids = (listed?.users ?? [])
    .filter((u) => u.email === N1.email || u.email === N2.email)
    .map((u) => u.id);
  const backdated = await db
    .from("group_members")
    .update({ joined_at: new Date(Date.now() - 3 * 86_400_000).toISOString() })
    .in("user_id", ids);
  expect(backdated.error).toBeNull();

  // N2 has no banner yet.
  await page2.goto("/learn");
  await expect(page2.getByTestId("nudge-banner")).toHaveCount(0);

  // N1 has no Nudge button for themselves, and nudges N2.
  await page1.goto(url);
  await expect(page1.getByRole("button", { name: `Nudge ${N1.username}` })).toHaveCount(0);
  await page1.getByRole("button", { name: `Nudge ${N2.username}` }).click();
  await expect(page1.getByRole("button", { name: `Nudged ${N2.username}` })).toBeDisabled();

  // N2 sees the banner and a link to start today's lesson.
  await page2.goto("/learn");
  const banner = page2.getByTestId("nudge-banner");
  await expect(banner).toContainText(`${N1.username} nudged you in Nudge club`);
  await expect(banner.getByRole("link", { name: "Start today's lesson" })).toBeVisible();

  // After finishing a lesson the banner is gone.
  await page2.getByRole("link", { name: "Start", exact: true }).click();
  await expect(page2.getByText("Question 1 of 3")).toBeVisible();
  for (const [i, q] of lesson1.questions.entries()) {
    await answer(page2, q);
    await page2.getByRole("button", { name: "Check" }).click();
    await expect(page2.getByRole("status")).toContainText("Correct");
    await page2
      .getByRole("button", { name: i === lesson1.questions.length - 1 ? "Finish" : "Continue" })
      .click();
  }
  await expect(page2.getByRole("link", { name: "Back to path" })).toBeVisible();
  await page2.goto("/learn");
  await expect(page2.getByRole("heading", { name: /Daily goal done/ })).toBeVisible();
  await expect(page2.getByTestId("nudge-banner")).toHaveCount(0);

  // N1 no longer sees a Nudge button for the finished N2.
  await page1.goto(url);
  await expect(page1.getByRole("button", { name: /^Nudge/ })).toHaveCount(0);
});

test("on a group formed today, the other member shows Not yet with a working Nudge", async ({ browser }) => {
  const page1 = await signUp(browser, S1);
  const page2 = await signUp(browser, S2);

  await page1.goto("/groups");
  await page1.getByLabel("Group name").fill("Fresh crew");
  await page1.getByRole("button", { name: "Create group" }).click();
  await expect(page1).toHaveURL(/\/groups\/[0-9a-f-]{36}$/);
  const url = page1.url();
  const code = (await page1.getByTestId("invite-code").innerText()).trim();
  await page2.goto("/groups");
  await page2.getByLabel("Invite code").fill(code);
  await page2.getByRole("button", { name: "Join group" }).click();
  await expect(page2).toHaveURL(url);

  // Copy code shows a visible confirmation.
  await page1.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page1.getByRole("button", { name: "Copy code" }).click();
  await expect(page1.getByTestId("copy-status")).toHaveText("Copied!");

  // No backdating: nobody is on today's roster, yet S1 sees S2's status and can nudge.
  await page1.goto(url);
  const today = page1.getByRole("region", { name: "Today" });
  await expect(today.getByText(/everyone finishes a lesson/)).toBeVisible();
  await expect(today.getByRole("listitem").filter({ hasText: S2.username })).toContainText("Not yet");
  await expect(page1.getByRole("button", { name: `Nudge ${S1.username}` })).toHaveCount(0);
  await page1.getByRole("button", { name: `Nudge ${S2.username}` }).click();
  await expect(page1.getByRole("button", { name: `Nudged ${S2.username}` })).toBeDisabled();
  await expect(page1.getByTestId("nudge-rule")).toHaveText("You can nudge each member once a day.");
  await expect(today.getByRole("listitem").filter({ hasText: S2.username })).toContainText("Counts from tomorrow");
  await expect(today).toContainText("everyone counts from tomorrow");
  await expect(page1.getByTestId("week-range")).toContainText(/XP this week · \w{3} \d{1,2}( \w{3})? – \w{3} \d{1,2} \w{3}$/);

  await page2.goto("/learn");
  await expect(page2.getByTestId("nudge-banner")).toContainText(`${S1.username} nudged you in Fresh crew`);
  await page2.goto(url);
  await expect(page2.getByTestId("nudged-you")).toContainText(`${S1.username} nudged you today`);
});

test("long names wrap at 375px and last-member leave warns about deletion", async ({ browser }) => {
  const page = await signUp(browser, narrow);
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto("/groups");
  await page.getByLabel("Group name").fill(LONG_NAME);
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page).toHaveURL(/\/groups\/[0-9a-f-]{36}$/);
  const url = page.url();
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= 375);
  await expect(page.getByRole("heading", { name: LONG_NAME })).toBeVisible();
  expect(await fits()).toBe(true);
  await page.goto("/groups");
  await expect(page.getByRole("link", { name: new RegExp(LONG_NAME) })).toBeVisible();
  expect(await fits()).toBe(true);

  await page.goto(url);
  let message = "";
  page.on("dialog", (d) => {
    message = d.message();
    void d.dismiss();
  });
  await page.getByRole("button", { name: "Leave group" }).click();
  await expect.poll(() => message).toMatch(/delete this group and its streak/);
});
