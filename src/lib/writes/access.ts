/**
 * Who may write to the notes repo from the browser.
 *
 * Reading can be left open (no SITE_PASSWORD), but writing never is: uploads,
 * edits and deletes commit to GitHub, so they require all of
 *   - SITE_PASSWORD set, and a valid signed session cookie (checked here as
 *     well as in the middleware, so a middleware change can't open writes up);
 *   - credentials that can write (the GitHub App, or a token);
 *   - a same-origin request, so another site can't drive a logged-in browser.
 */

import { NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth/session";
import type { Config } from "@/lib/config";

function sitePassword(): string {
  return (process.env.SITE_PASSWORD ?? "").trim();
}

/** Whether the upload/edit/delete UI should be offered at all. */
export function writesEnabled(config: Config): boolean {
  return Boolean(sitePassword() && (config.app || config.token));
}

function readCookie(req: Request, name: string): string {
  const header = req.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq !== -1 && part.slice(0, eq).trim() === name) return decodeURIComponent(part.slice(eq + 1).trim());
  }
  return "";
}

function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }
  const hosts = [req.headers.get("x-forwarded-host"), req.headers.get("host")]
    .flatMap((h) => (h ?? "").split(","))
    .map((h) => h.trim())
    .filter(Boolean);
  return hosts.includes(originHost);
}

/**
 * Returns an error response if this request may not write, or null if it may.
 * Every write route calls this first.
 */
export async function rejectUnlessWriter(req: Request, config: Config): Promise<NextResponse | null> {
  if (!writesEnabled(config)) {
    return NextResponse.json(
      { error: "Writing is disabled. It needs SITE_PASSWORD and the GitHub App (or GITHUB_TOKEN)." },
      { status: 403 },
    );
  }
  const token = readCookie(req, SESSION_COOKIE);
  if (!token || !(await verifySessionToken(token, sitePassword()))) {
    return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401 });
  }
  if (!sameOrigin(req)) {
    return NextResponse.json({ error: "Cross-site request refused." }, { status: 403 });
  }
  return null;
}
