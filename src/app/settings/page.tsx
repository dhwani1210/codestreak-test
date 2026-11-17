import { Suspense } from "react";
import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { SettingsForm } from "@/components/SettingsForm";
import { timeZoneLocked } from "@/server/profile-service";
import { DeleteAccountForm } from "@/components/DeleteAccountForm";
import { MuteToggle } from "@/components/MuteToggle";

async function Body() {
  const user = await requireUser();
  const { data, error } = await createAdminSupabase()
    .from("profiles")
    .select("username, time_zone")
    .eq("id", user.id)
    .single();
  if (error || !data) throw new Error(error?.message ?? "profile_missing");
  const locked = await timeZoneLocked(createAdminSupabase(), user.id, null, new Date());
  return (
    <>
      <SettingsForm
        username={(data.username as string | null) ?? ""}
        timeZone={data.time_zone as string}
        timeZoneLocked={locked}
      />
      <section className="card" aria-labelledby="sound-h">
        <h2 id="sound-h">Sound</h2>
        <p className="auth-note">Feedback tones and vibration after each answer.</p>
        <MuteToggle />
      </section>
      <section className="card" aria-labelledby="export-h">
        <h2 id="export-h">Your data</h2>
        <p className="auth-note">Download a copy of your account data as a JSON file.</p>
        <a href="/settings/export" download className="auth-btn auth-btn-secondary btn-link">
          Download my data
        </a>
      </section>
      {data.username ? (
        <DeleteAccountForm />
      ) : (
        <section className="card" aria-labelledby="delete-h">
          <h2 id="delete-h">Delete account</h2>
          <p className="auth-note">You can delete your account once you have finished setting it up.</p>
          <Link href="/onboarding" className="auth-btn auth-btn-secondary btn-link">
            Finish onboarding first
          </Link>
        </section>
      )}
    </>
  );
}

export default function SettingsPage() {
  return (
    <main className="page-main">
      <h1>Settings</h1>
      <Suspense fallback={<p className="auth-note">Loading…</p>}>
        <Body />
      </Suspense>
      <p>
        <Link href="/learn" className="auth-btn auth-btn-secondary btn-link">
          Back to lessons
        </Link>
      </p>
    </main>
  );
}
