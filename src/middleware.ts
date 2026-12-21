import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth/session";

/**
 * Optional site password gate.
 *
 * Set SITE_PASSWORD to require a login: unauthenticated visitors are redirected
 * to a branded /login page (and API calls get a 401), while a valid signed
 * session cookie passes straight through. When SITE_PASSWORD is unset the gate
 * is OFF, so local dev and unconfigured deploys are never locked out — set it
 * only where you want the lock (e.g. a public Vercel URL).
 */
export async function middleware(req: NextRequest): Promise<NextResponse> {
  const password = (process.env.SITE_PASSWORD ?? "").trim();
  if (!password) return NextResponse.next(); // gate disabled

  const { pathname, search } = req.nextUrl;
  // The login page and its endpoints must be reachable while signed out. The
  // GitHub webhook has no cookie; it authenticates by signature instead.
  if (
    pathname === "/login" ||
    // Crawlers get the real robots.txt, which keeps a gated site out of search.
    pathname === "/robots.txt" ||
    pathname === "/api/login" ||
    pathname === "/api/logout" ||
    pathname === "/api/github/webhook"
  ) {
    return NextResponse.next();
  }

  const token = req.cookies.get(SESSION_COOKIE)?.value ?? "";
  if (token && (await verifySessionToken(token, password))) {
    return NextResponse.next();
  }

  // API calls can't follow a redirect meaningfully — answer with 401.
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Guard everything except Next's static assets and the app icon.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
