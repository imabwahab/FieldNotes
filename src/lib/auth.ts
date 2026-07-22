/**
 * Cookie-session helpers for the optional site password gate.
 *
 * The session cookie is a signed, stateless token: `${expiry}.${HMAC}`, where
 * the HMAC is keyed by SITE_PASSWORD. It can't be forged without the password,
 * and rotating the password invalidates every existing session. Everything here
 * uses Web Crypto / btoa / TextEncoder, so it runs in Edge middleware *and* in
 * Node route handlers unchanged — no dependency, nothing to install.
 */

export const SESSION_COOKIE = "reader_session";
/** Session lifetime in seconds (30 days). */
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30;

function toB64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function hmacB64(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return toB64Url(new Uint8Array(sig));
}

/** Length-aware constant-time-ish string compare. */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Mint a session token that expires SESSION_MAX_AGE from now. */
export async function createSessionToken(secret: string): Promise<string> {
  const payload = String(Date.now() + SESSION_MAX_AGE * 1000);
  return `${payload}.${await hmacB64(secret, payload)}`;
}

/** Verify a session token's signature and expiry against the secret. */
export async function verifySessionToken(token: string, secret: string): Promise<boolean> {
  const dot = token.indexOf(".");
  if (dot <= 0) return false;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const exp = Number(payload);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  return constantTimeEqual(sig, await hmacB64(secret, payload));
}
