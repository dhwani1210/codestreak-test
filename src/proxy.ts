import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(list) {
          for (const { name, value } of list) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of list)
            response.cookies.set(name, value, options);
        },
      },
    },
  );

  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  const path = request.nextUrl.pathname;

  const redirectTo = (to: string) => {
    const res = NextResponse.redirect(new URL(to, request.url));
    for (const c of response.cookies.getAll()) res.cookies.set(c);
    return res;
  };

  const isProtected =
    path === "/learn" ||
    path.startsWith("/learn/") ||
    path.startsWith("/lesson/") ||
    path === "/settings" ||
    path === "/onboarding" ||
    path === "/placement";
  const isAuthPage = path === "/login" || path === "/signup";

  // New visitors start at sign-up; returning ones find "I already have an account" there.
  if (path === "/") return redirectTo(userId ? "/learn" : "/signup");
  if (!userId) return isProtected ? redirectTo("/login") : response;

  if (isProtected || isAuthPage) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("username, placed_at")
      .eq("id", userId)
      .maybeSingle();
    const hasUsername = !!profile?.username;
    if (!hasUsername && path !== "/onboarding")
      return redirectTo("/onboarding");
    if (hasUsername && (path === "/onboarding" || isAuthPage))
      return redirectTo("/learn");
    // Everyone is placed (by quiz or skip) before they see the path or a lesson.
    if (hasUsername && !profile?.placed_at && (path.startsWith("/learn") || path.startsWith("/lesson/")))
      return redirectTo("/placement");
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|icons/|.*\\.(?:svg|png|jpg|ico)$).*)",
  ],
};
