import { NextResponse, type NextRequest } from "next/server";

/**
 * Optional HTTP Basic Auth gate for the whole site — pages and API alike.
 *
 * Set SITE_PASSWORD (and optionally SITE_USER) to lock the deployment behind a
 * browser login prompt: the simplest way to keep a public Vercel URL private
 * for a single user. When SITE_PASSWORD is unset the gate is OFF, so local dev
 * and unconfigured deploys are never locked out — set it only in Vercel.
 *
 * Runs on the Edge runtime, so it reads env at request time (no rebuild needed
 * to rotate the password — just change it in Vercel and redeploy).
 */

function unauthorized(): NextResponse {
  return new NextResponse("Authentication required.", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Fieldnotes", charset="UTF-8"' },
  });
}

/** Length-aware constant-time-ish string compare. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function middleware(req: NextRequest): NextResponse {
  const password = (process.env.SITE_PASSWORD ?? "").trim();
  if (!password) return NextResponse.next(); // gate disabled

  const header = req.headers.get("authorization") ?? "";
  const [scheme, encoded] = header.split(" ");
  if (scheme === "Basic" && encoded) {
    let decoded = "";
    try {
      decoded = atob(encoded);
    } catch {
      decoded = "";
    }
    const idx = decoded.indexOf(":");
    const user = idx === -1 ? "" : decoded.slice(0, idx);
    const pass = idx === -1 ? "" : decoded.slice(idx + 1);
    // A username is optional: enforced only if SITE_USER is set.
    const expectedUser = (process.env.SITE_USER ?? "").trim();
    const userOk = expectedUser ? safeEqual(user, expectedUser) : true;
    if (userOk && safeEqual(pass, password)) return NextResponse.next();
  }

  return unauthorized();
}

export const config = {
  // Guard everything except Next's static assets and the app icon.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
