import { Suspense } from "react";
import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { SettingsForm } from "@/components/SettingsForm";
import { timeZoneLocked } from "@/server/profile-service";
import { DeleteAccountForm } from "@/components/DeleteAccountForm";
import { DownloadData } from "@/components/DownloadData";
import { MuteToggle } from "@/components/MuteToggle";
import { ThemeChoice } from "@/components/ThemeControls";
import { AppShell } from "@/components/AppShell";
import { signOut } from "@/app/actions/auth";
import { Icon } from "@/components/Icon";
import { pluralize } from "@/lib/plural";

/** Shown in Settings (the HUD streak chip carries the count for screen readers). */
const FREEZE_HINT =
  "Freezes save your streak if you miss a day. You earn one every 7-day streak (max 2).";

async function Body() {
  const user = await requireUser();
  const db = createAdminSupabase();
  const [{ data, error }, locked] = await Promise.all([
    db.from("profiles").select("username, time_zone, streak_freezes").eq("id", user.id).single(),
    timeZoneLocked(db, user.id, null, new Date()),
  ]);
  if (error || !data) throw new Error(error?.message ?? "profile_missing");
  return (
    <>
      <SettingsForm
        username={(data.username as string | null) ?? ""}
        timeZone={data.time_zone as string}
        timeZoneLocked={locked}
      />
      <section className="section-block" aria-labelledby="freeze-h">
        <h2 id="freeze-h" className="title-with-icon">
          <Icon name="snowflake" size={24} className="icon-freeze" />
          Streak freezes
        </h2>
        <p className="auth-note">
          {FREEZE_HINT} You have {pluralize(Number(data.streak_freezes ?? 0), "freeze")}.
        </p>
      </section>
      <section className="section-block" aria-labelledby="theme-h">
        <h2 id="theme-h" className="title-with-icon">
          <Icon name="palette" size={24} />
          Theme
        </h2>
        <p className="auth-note">Light, dark, or follow your device.</p>
        <ThemeChoice />
      </section>
      <section className="section-block" aria-labelledby="sound-h">
        <h2 id="sound-h" className="title-with-icon">
          <Icon name="speaker" size={24} />
          Sound
        </h2>
        <p className="auth-note">Feedback tones and vibration after each answer.</p>
        <MuteToggle />
      </section>
      <section className="section-block" aria-labelledby="export-h">
        <h2 id="export-h" className="title-with-icon">
          <Icon name="box" size={24} />
          Your data
        </h2>
        <p className="auth-note">Download a copy of your account data as a JSON file.</p>
        <DownloadData />
      </section>
      {data.username ? (
        <DeleteAccountForm />
      ) : (
        <section className="section-block" aria-labelledby="delete-h">
          <h2 id="delete-h">Delete account</h2>
          <p className="auth-note">You can delete your account once you have finished setting it up.</p>
          <Link href="/onboarding" className="auth-btn auth-btn-secondary btn-link">
            Finish onboarding first
          </Link>
        </section>
      )}
      <form action={signOut} className="section-block phone-only">
        <button className="auth-btn auth-btn-secondary" type="submit">
          Sign out
        </button>
      </form>
    </>
  );
}

export default function SettingsPage() {
  return (
    <AppShell active="settings" showMute={false}>
      <h1>Settings</h1>
      <Suspense fallback={<p className="auth-note">Loading…</p>}>
        <Body />
      </Suspense>
      <p>
        <Link href="/learn" className="auth-btn auth-btn-secondary btn-link">
          Back to lessons
        </Link>
      </p>
    </AppShell>
  );
}
