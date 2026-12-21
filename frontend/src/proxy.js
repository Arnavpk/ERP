import { NextResponse } from "next/server";

const SESSION_COOKIE = "oms_session";
const PUBLIC_PATHS = ["/login", "/setup"];

// First line of defence: send visitors without a session cookie to /login. The cookie is verified by
// the backend on every view, action and API call (an expired or revoked one also ends at /login).
export async function proxy(request) {
  const { pathname, search } = request.nextUrl;
  const hasSession = Boolean(request.cookies.get(SESSION_COOKIE)?.value);
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (!hasSession && !isPublic) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const url = new URL("/login", request.url);
    if (pathname !== "/" && pathname !== "/dashboard") url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  // Signed-in users visiting /login are redirected by the page itself after a backend check,
  // so a revoked session (password reset, deactivation) can still reach the login form.
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|ico|webp)$).*)"],
};
