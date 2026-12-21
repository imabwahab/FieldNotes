import { NextResponse } from "next/server";
import { SESSION_COOKIE, SESSION_MAX_AGE, constantTimeEqual, createSessionToken } from "@/lib/auth/session";

/** Failed sign-ins wait this long, which makes guessing slow without bothering a human. */
const FAILURE_DELAY_MS = 700;

/**
 * Verify the credentials and, on success, set a signed session cookie. When
 * no SITE_PASSWORD is configured the gate is off, so this is a no-op success.
 * SITE_USERNAME is optional; when set, it must match too. A wrong username and
 * a wrong password get the same answer, so neither is revealed on its own.
 */
export async function POST(req: Request) {
  const password = (process.env.SITE_PASSWORD ?? "").trim();
  if (!password) return NextResponse.json({ ok: true });
  const username = (process.env.SITE_USERNAME ?? "").trim();

  let submitted = "";
  let submittedUser = "";
  try {
    const body = (await req.json()) as { password?: unknown; username?: unknown };
    if (typeof body?.password === "string") submitted = body.password;
    if (typeof body?.username === "string") submittedUser = body.username.trim();
  } catch {
    /* fall through to the failure response */
  }

  // Evaluate both comparisons every time, so timing doesn't say which one failed.
  const userOk = !username || constantTimeEqual(submittedUser.toLowerCase(), username.toLowerCase());
  const passOk = constantTimeEqual(submitted, password);
  if (!userOk || !passOk) {
    await new Promise((r) => setTimeout(r, FAILURE_DELAY_MS));
    return NextResponse.json(
      { ok: false, error: username ? "Incorrect username or password." : "Incorrect password." },
      { status: 401 },
    );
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
