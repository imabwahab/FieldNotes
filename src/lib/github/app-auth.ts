/**
 * How the app authenticates to GitHub.
 *
 * Preferred: a GitHub App. Its private key never expires; we use it to sign a
 * short-lived JWT, swap that for an installation access token (valid one hour),
 * and keep the token in memory until shortly before it expires. Nothing needs
 * rotating by hand.
 *
 * Fallback: a static GITHUB_TOKEN (personal access token), or no token at all
 * for public repos.
 *
 * Server-only: this signs with node:crypto and must never reach the client.
 */

import { createPrivateKey, createSign, type KeyObject } from "node:crypto";
import type { GitHubAppCredentials } from "@/lib/config";

const API = "https://api.github.com";

/** Refresh the installation token this long before GitHub says it expires. */
const REFRESH_MARGIN_MS = 5 * 60 * 1000;

type CachedToken = { token: string; expiresAt: number };

// Per server instance. Keyed by app + installation so a config change can't
// hand out a token minted for different credentials.
const tokenCache = new Map<string, CachedToken>();
const inFlight = new Map<string, Promise<CachedToken>>();
let parsedKey: { pem: string; key: KeyObject } | null = null;

export class GitHubAuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "GitHubAuthError";
    this.status = status;
  }
}

function base64url(input: string | Buffer): string {
  return Buffer.from(input).toString("base64url");
}

function privateKey(pem: string): KeyObject {
  if (parsedKey?.pem === pem) return parsedKey.key;
  try {
    // Accepts both the PKCS#1 key GitHub generates ("BEGIN RSA PRIVATE KEY")
    // and PKCS#8 ("BEGIN PRIVATE KEY").
    const key = createPrivateKey(pem);
    parsedKey = { pem, key };
    return key;
  } catch {
    throw new GitHubAuthError(
      "GITHUB_APP_PRIVATE_KEY isn't a valid PEM private key. Paste the whole .pem file, " +
        "including the BEGIN and END lines.",
      500,
    );
  }
}

/** A JWT that identifies the app itself. GitHub caps its lifetime at 10 minutes. */
function appJwt(app: GitHubAppCredentials): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  // iat is backdated a minute to tolerate clock drift between us and GitHub.
  const payload = base64url(JSON.stringify({ iat: now - 60, exp: now + 9 * 60, iss: app.appId }));
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${payload}`);
  return `${header}.${payload}.${base64url(signer.sign(privateKey(app.privateKey)))}`;
}

async function mintInstallationToken(app: GitHubAppCredentials): Promise<CachedToken> {
  const res = await fetch(`${API}/app/installations/${app.installationId}/access_tokens`, {
    method: "POST",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${appJwt(app)}`,
      "X-GitHub-Api-Version": "2022-11-28",
    },
    cache: "no-store",
  });

  if (!res.ok) {
    let detail = "";
    try {
      const body = (await res.json()) as { message?: string };
      detail = body?.message ? ` — ${body.message}` : "";
    } catch {
      /* ignore non-JSON bodies */
    }
    const hint =
      res.status === 401
        ? " Check GITHUB_APP_ID and that GITHUB_APP_PRIVATE_KEY belongs to that app."
        : res.status === 404
          ? " Check GITHUB_APP_INSTALLATION_ID and that the app is still installed."
          : "";
    throw new GitHubAuthError(
      `Couldn't get a GitHub App token (${res.status})${detail}.${hint}`,
      res.status,
    );
  }

  const data = (await res.json()) as { token: string; expires_at: string };
  return { token: data.token, expiresAt: Date.parse(data.expires_at) };
}

/** A valid installation token, minted on first use and refreshed before it expires. */
async function installationToken(app: GitHubAppCredentials): Promise<string> {
  const key = `${app.appId}:${app.installationId}`;
  const cached = tokenCache.get(key);
  if (cached && cached.expiresAt - Date.now() > REFRESH_MARGIN_MS) return cached.token;

  // Concurrent requests during a refresh share one mint instead of each minting.
  let pending = inFlight.get(key);
  if (!pending) {
    pending = mintInstallationToken(app).finally(() => inFlight.delete(key));
    inFlight.set(key, pending);
  }
  const fresh = await pending;
  tokenCache.set(key, fresh);
  return fresh.token;
}

/** The bearer token for a GitHub API request, or null to call anonymously. */
export async function getAuthToken(auth: {
  app: GitHubAppCredentials | null;
  token: string | null;
}): Promise<string | null> {
  if (auth.app) return installationToken(auth.app);
  return auth.token;
}
