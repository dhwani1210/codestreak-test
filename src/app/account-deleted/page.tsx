import Link from "next/link";

export default function AccountDeletedPage() {
  return (
    <main className="page-main">
      <h1>Your account has been deleted.</h1>
      <p className="auth-note">Thanks for learning with CodeStreak.</p>
      <p>
        <Link href="/signup" className="auth-btn auth-btn-secondary btn-link">
          Create a new account
        </Link>
      </p>
    </main>
  );
}
