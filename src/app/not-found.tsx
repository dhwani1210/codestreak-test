import type { Metadata } from "next";
import Link from "next/link";
import { Bugsy } from "@/components/Bugsy";

export const metadata: Metadata = {
  title: "Page not found · CodeStreak",
};

/**
 * Branded 404 for unmatched URLs and notFound() calls. Static and server-only (Next sends the root
 * not-found with every route). /learn works signed out too: the proxy sends visitors to log in.
 */
export default function NotFound() {
  return (
    <main className="auth-main not-found">
      <Bugsy size={88} className="auth-bugsy" />
      <p className="auth-brand-name">CodeStreak</p>
      <h1>Page not found</h1>
      <p className="not-found-text">This page doesn&apos;t exist.</p>
      <Link href="/learn" className="auth-btn auth-btn-block">
        Go to your lessons
      </Link>
    </main>
  );
}
