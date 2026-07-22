import { NextResponse } from "next/server";
import { SESSION_COOKIE, SESSION_MAX_AGE, constantTimeEqual, createSessionToken } from "@/lib/auth";

/**
 * Verify the site password and, on success, set a signed session cookie. When
 * no SITE_PASSWORD is configured the gate is off, so this is a no-op success.
 */
export async function POST(req: Request) {
  const password = (process.env.SITE_PASSWORD ?? "").trim();
  if (!password) return NextResponse.json({ ok: true });

  let submitted = "";
  try {
    const body = (await req.json()) as { password?: unknown };
    if (typeof body?.password === "string") submitted = body.password;
  } catch {
    /* fall through to the failure response */
  }

  if (!constantTimeEqual(submitted, password)) {
    return NextResponse.json({ ok: false, error: "Incorrect password." }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await createSessionToken(password), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return res;
}
