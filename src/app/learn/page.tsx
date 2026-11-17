import { Suspense } from "react";
import { requireUser } from "@/lib/supabase/server";
import { signOut } from "@/app/actions/auth";

async function Body() {
  await requireUser();
  return (
    <form action={signOut}>
      <button className="auth-btn auth-btn-secondary" type="submit">
        Sign out
      </button>
    </form>
  );
}

// Placeholder: Task 9 replaces the body.
export default function LearnPage() {
  return (
    <main className="auth-main">
      <h1>Your lessons</h1>
      <Suspense fallback={null}>
        <Body />
      </Suspense>
    </main>
  );
}
