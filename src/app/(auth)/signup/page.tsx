import Link from "next/link";
import { AuthForm } from "@/components/AuthForm";
import { GoogleButton } from "@/components/GoogleButton";
import { PrivacyNote } from "@/components/PrivacyNote";
import { signUp } from "@/app/actions/auth";
import { Bugsy } from "@/components/Bugsy";

export default function SignupPage() {
  return (
    <main className="auth-main">
      <Bugsy size={72} mood="cheer" className="auth-bugsy" />
      <h1>Create your account</h1>
      <AuthForm
        action={signUp}
        submitLabel="Sign up"
        passwordAutoComplete="new-password"
      />
      <GoogleButton />
      <PrivacyNote />
      <div className="auth-links">
        <Link href="/login">I already have an account</Link>
      </div>
    </main>
  );
}
