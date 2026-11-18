import { Suspense } from "react";
import Link from "next/link";
import { AuthForm } from "@/components/AuthForm";
import { GoogleButton } from "@/components/GoogleButton";
import { signIn } from "@/app/actions/auth";
import { Bugsy } from "@/components/Bugsy";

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
      <Bugsy size={72} className="auth-bugsy" />
      <h1>Log in</h1>
      <Suspense fallback={null}>
        <LinkError searchParams={searchParams} />
      </Suspense>
      <AuthForm action={signIn} submitLabel="Log in" />
      <GoogleButton />
      <div className="auth-links">
        <Link href="/signup">Create an account</Link>
        <Link href="/reset-password">Forgot password?</Link>
      </div>
    </main>
  );
}
