import { AuthForm } from "@/components/AuthForm";
import { updatePassword } from "@/app/actions/auth";
import { Bugsy } from "@/components/Bugsy";

export default function UpdatePasswordPage() {
  return (
    <main className="auth-main">
      <Bugsy size={72} className="auth-bugsy" />
      <h1>Choose a new password</h1>
      <AuthForm
        action={updatePassword}
        submitLabel="Update password"
        showEmail={false}
        passwordAutoComplete="new-password"
        passwordLabel="New password"
      />
    </main>
  );
}
