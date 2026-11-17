import { notFound } from "next/navigation";
import { Demo } from "./Demo";

// Dev-only fixture for the 375px e2e check (the real content has no 120-char line).
export default function CodeBlockFixture() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className="page-main">
      <h1>CodeBlock fixture</h1>
      <Demo />
    </main>
  );
}
