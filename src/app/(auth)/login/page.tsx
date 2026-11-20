import { Suspense } from "react";
import Link from "next/link";
import { AuthForm } from "@/components/AuthForm";
import { GoogleButton } from "@/components/GoogleButton";
import { signIn } from "@/app/actions/auth";
import { AuthBrand } from "@/components/AuthBrand";

const LINK_ERRORS: Record<string, string> = {
  link_invalid:
    "That email link is invalid or has expired. Request a new one and use it straight away.",
};

async function LinkError({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const message = error ? LINK_ERRORS[error] : undefined;
  if (!message) return null;
  return (
    <p role="alert" className="auth-error">
      {message}
    </p>
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <main className="auth-main">
      <AuthBrand />
      <h1>Log in</h1>
      <Suspense fallback={null}>
        <LinkError searchParams={searchParams} />
      </Suspense>
      <AuthForm action={signIn} submitLabel="Log in" />
      <GoogleButton />
      <div className="auth-links">
        <Link href="/reset-password">Forgot password?</Link>
      </div>
      <div className="auth-alt">
        <p className="auth-alt-label">New to CodeStreak?</p>
        <Link href="/signup" className="auth-btn auth-btn-secondary auth-btn-block">
          Create an account
        </Link>
      </div>
    </main>
  );
}
