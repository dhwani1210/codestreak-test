import { AuthForm } from "@/components/AuthForm";
import { updatePassword } from "@/app/actions/auth";
import { AuthBrand } from "@/components/AuthBrand";

export default function UpdatePasswordPage() {
  return (
    <main className="auth-main">
      <AuthBrand />
      <h1>Choose a new password</h1>
      <AuthForm
        action={updatePassword}
        submitLabel="Update password"
        showEmail={false}
        passwordAutoComplete="new-password"
        passwordLabel="New password"
        passwordHelp="At least 8 characters"
      />
    </main>
  );
}
