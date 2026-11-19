import { Bugsy } from "@/components/Bugsy";

/** App name and mascot shown above the signed-out forms, so people know which app they're signing into. */
export function AuthBrand({ mood = "happy" }: { mood?: "happy" | "cheer" }) {
  return (
    <div className="auth-brand">
      <Bugsy size={56} mood={mood} />
      <p className="auth-brand-name">CodeStreak</p>
      <p className="auth-brand-tagline">Catch bugs in AI-written code, 5 minutes a day.</p>
    </div>
  );
}
