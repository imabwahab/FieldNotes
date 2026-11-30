/**
 * GitHub webhook helpers. Pure (node:crypto only), so they're unit-testable.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Check GitHub's X-Hub-Signature-256 header ("sha256=<hex HMAC of the raw
 * body>") against the shared webhook secret, in constant time.
 */
export function verifyWebhookSignature(secret: string, rawBody: string, header: string | null): boolean {
  if (!secret || !header?.startsWith("sha256=")) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(rawBody, "utf8").digest("hex"), "utf8");
  const received = Buffer.from(header.slice("sha256=".length), "utf8");
  return expected.length === received.length && timingSafeEqual(expected, received);
}

type PushPayload = { ref?: string; repository?: { full_name?: string } };

/** Whether a push event touched one of the branches the reader shows. */
export function pushAffectsSources(
  payload: PushPayload,
  sources: { owner: string; repo: string; branch: string }[],
): boolean {
  const repo = payload.repository?.full_name?.toLowerCase();
  const ref = payload.ref;
  if (!repo || !ref) return false;
  return sources.some(
    (s) => `${s.owner}/${s.repo}`.toLowerCase() === repo && ref === `refs/heads/${s.branch}`,
  );
}
