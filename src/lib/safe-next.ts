/**
 * Returns `next` only if it is a same-site relative path ("/learn", "/a?b=c").
 * Rejects absolute URLs, protocol-relative "//host" and "/\host" (browsers treat "\" as "/"),
 * so auth redirects can never be used as an open redirect.
 */
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\"))
    return null;
  try {
    const base = "http://same.invalid";
    const url = new URL(next, base);
    return url.origin === base ? `${url.pathname}${url.search}${url.hash}` : null;
  } catch {
    return null;
  }
}
