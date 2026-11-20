import Link from "next/link";
import { AuthForm } from "@/components/AuthForm";
import { GoogleButton } from "@/components/GoogleButton";
import { PrivacyNote } from "@/components/PrivacyNote";
import { signUp } from "@/app/actions/auth";
import { AuthBrand } from "@/components/AuthBrand";

export default function SignupPage() {
  return (
    <main className="auth-main">
      <AuthBrand mood="cheer" />
      <h1>Create your account</h1>
      <AuthForm
        action={signUp}
        submitLabel="Sign up"
        passwordAutoComplete="new-password"
        passwordHelp="At least 8 characters"
      />
      <GoogleButton />
      <PrivacyNote />
      <div className="auth-links">
        <Link href="/login">I already have an account</Link>
      </div>
    </main>
  );
}
