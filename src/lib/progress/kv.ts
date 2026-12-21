/**
 * A tiny, server-only key-value client for Upstash Redis (works with Vercel KV
 * too — it's Upstash under the hood). We talk to the REST API with plain
 * `fetch` and no SDK, the same way `github/api.ts` avoids Octokit, so the surface
 * stays small and there's nothing to install.
 *
 * Credentials live only in these env vars and are read only here, on the
 * server — they never reach the browser (the client talks to /api/progress).
 */

const URL_ENV = "UPSTASH_REDIS_REST_URL";
const TOKEN_ENV = "UPSTASH_REDIS_REST_TOKEN";

function creds(): { url: string; token: string } | null {
  const url = (process.env[URL_ENV] ?? "").trim().replace(/\/+$/, "");
  const token = (process.env[TOKEN_ENV] ?? "").trim();
  if (!url || !token) return null;
  return { url, token };
}

/** Whether a KV backend is configured. When false, sync degrades to no-op. */
export function kvConfigured(): boolean {
  return creds() !== null;
}

/** Run one Redis command via the Upstash REST API; returns its `result`. */
async function command(args: (string | number)[]): Promise<unknown> {
  const c = creds();
  if (!c) throw new Error("KV is not configured");
  const res = await fetch(c.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${c.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
    // Progress is user state, never a cached read.
    cache: "no-store",
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`KV request failed (${res.status})${detail ? ` — ${detail}` : ""}`);
  }
  const data = (await res.json()) as { result?: unknown; error?: string };
  if (data.error) throw new Error(`KV error — ${data.error}`);
  return data.result ?? null;
}

/** Read a string value, or null if the key is unset. */
export async function kvGet(key: string): Promise<string | null> {
  const result = await command(["GET", key]);
  return typeof result === "string" ? result : null;
}

/** Write a string value. */
export async function kvSet(key: string, value: string): Promise<void> {
  await command(["SET", key, value]);
}
