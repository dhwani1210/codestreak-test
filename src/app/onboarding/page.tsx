import { Suspense } from "react";
import { OnboardingForm } from "@/components/OnboardingForm";
import { requireUser } from "@/lib/supabase/server";
import { Bugsy } from "@/components/Bugsy";

async function Guard() {
  await requireUser();
  return <OnboardingForm />;
}

export default function OnboardingPage() {
  return (
    <main className="auth-main">
      <Bugsy size={72} mood="cheer" className="auth-bugsy" />
      <h1>Pick a username</h1>
      <p className="auth-note">
        Group members will see this name next to your progress.
      </p>
      <Suspense fallback={null}>
        <Guard />
      </Suspense>
    </main>
  );
}
