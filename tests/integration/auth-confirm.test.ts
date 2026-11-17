import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createTestUser, deleteTestUser } from "./helpers";

// /auth/confirm verifies email links by token hash. These tests prove a token hash from a
// recovery link signs the user in on a brand-new client (no PKCE code-verifier cookie).
function freshClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

describe("email link verification by token hash", () => {
  let user: Awaited<ReturnType<typeof createTestUser>>;

  beforeAll(async () => {
    user = await createTestUser();
  });

  afterAll(async () => {
    if (user) await deleteTestUser(user.id);
  });

  async function recoveryHash(): Promise<string> {
    const { data, error } = await admin().auth.admin.generateLink({
      type: "recovery",
      email: user.email,
    });
    if (error) throw error;
    return data.properties.hashed_token;
  }

  it("a recovery token hash verifies on a fresh client and allows a password change", async () => {
    const client = freshClient();
    const { data, error } = await client.auth.verifyOtp({
      type: "recovery",
      token_hash: await recoveryHash(),
    });
    expect(error).toBeNull();
    expect(data.user?.id).toBe(user.id);
    expect(data.session).not.toBeNull();

    const newPassword = `pw-new-${Date.now()}`;
    const upd = await client.auth.updateUser({ password: newPassword });
    expect(upd.error).toBeNull();

    const signIn = await freshClient().auth.signInWithPassword({
      email: user.email,
      password: newPassword,
    });
    expect(signIn.error).toBeNull();
  });

  it("a token hash can be used only once", async () => {
    const hash = await recoveryHash();
    const first = await freshClient().auth.verifyOtp({ type: "recovery", token_hash: hash });
    expect(first.error).toBeNull();
    const second = await freshClient().auth.verifyOtp({ type: "recovery", token_hash: hash });
    expect(second.error).not.toBeNull();
  });

  it("rejects a made-up token hash", async () => {
    const { data, error } = await freshClient().auth.verifyOtp({
      type: "recovery",
      token_hash: "0".repeat(56),
    });
    expect(error).not.toBeNull();
    expect(data.session).toBeNull();
  });
});
