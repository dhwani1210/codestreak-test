import { createClient } from "@supabase/supabase-js";
import { loadEnvFile } from "node:process";
import { expect, test } from "@playwright/test";

loadEnvFile(".env.test.local");

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, opts);

const email = `e2e-reset-${Math.random().toString(36).slice(2, 10)}@example.com`;
const username = `e2e_${Math.random().toString(36).slice(2, 8)}`;
let userId = "";

test.beforeAll(async () => {
  const { data, error } = await admin().auth.admin.createUser({
    email,
    password: `pw-${Math.random().toString(36).slice(2, 12)}-x`,
    email_confirm: true,
  });
  if (error || !data.user) throw error ?? new Error("createUser failed");
  userId = data.user.id;
  const upd = await admin().from("profiles").update({ username, placed_at: new Date().toISOString() }).eq("id", userId);
  if (upd.error) throw upd.error;
});

test.afterAll(async () => {
  if (userId) await admin().auth.admin.deleteUser(userId);
});

test("password reset link works in a different browser", async ({ browser }) => {
  // Generated server-side, as if the email was opened somewhere the reset was not requested.
  const { data, error } = await admin().auth.admin.generateLink({ type: "recovery", email });
  if (error) throw error;
  const tokenHash = data.properties.hashed_token;

  const context = await browser.newContext(); // fresh: no cookies, no PKCE verifier
  const page = await context.newPage();
  await page.goto(`/auth/confirm?token_hash=${tokenHash}&type=recovery`);
  await expect(page).toHaveURL(/\/update-password$/);

  const newPassword = `pw-new-${Math.random().toString(36).slice(2, 12)}`;
  await page.getByLabel("New password").fill(newPassword);
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page).toHaveURL(/\/learn$/);
  await context.close();

  const anon = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    opts,
  );
  const signIn = await anon.auth.signInWithPassword({ email, password: newPassword });
  expect(signIn.error).toBeNull();
});

test("an invalid email link lands on login with a message", async ({ page }) => {
  await page.goto("/auth/confirm?token_hash=not-a-real-hash&type=recovery");
  await expect(page).toHaveURL(/\/login\?error=link_invalid$/);
  await expect(page.getByText("That email link is invalid or has expired")).toBeVisible();
});
