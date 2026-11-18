import Link from "next/link";
import { AuthForm } from "@/components/AuthForm";
import { requestPasswordReset } from "@/app/actions/auth";
import { Bugsy } from "@/components/Bugsy";

export default function ResetPasswordPage() {
  return (
    <main className="auth-main">
      <Bugsy size={72} className="auth-bugsy" />
      <h1>Reset your password</h1>
      <AuthForm
        action={requestPasswordReset}
        submitLabel="Send reset link"
        showPassword={false}
      />
      <div className="auth-links">
        <Link href="/login">Back to log in</Link>
      </div>
    </main>
  );
}
