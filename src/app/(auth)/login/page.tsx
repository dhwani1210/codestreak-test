import Link from "next/link";
import { AuthForm } from "@/components/AuthForm";
import { GoogleButton } from "@/components/GoogleButton";
import { signIn } from "@/app/actions/auth";

export default function LoginPage() {
  return (
    <main className="auth-main">
      <h1>Log in</h1>
      <AuthForm action={signIn} submitLabel="Log in" />
      <GoogleButton />
      <div className="auth-links">
        <Link href="/signup">Create an account</Link>
        <Link href="/reset-password">Forgot password?</Link>
      </div>
    </main>
  );
}
