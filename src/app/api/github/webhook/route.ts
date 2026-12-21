import { NextResponse } from "next/server";
import { getConfig } from "@/lib/config";
import { refreshGitHubCache } from "@/lib/github/api";
import { pushAffectsSources, verifyWebhookSignature } from "@/lib/github/webhook";

/**
 * GitHub calls this on every push to a repo the GitHub App is installed on.
 * A push to a branch the reader shows drops the cache, so new or changed notes
 * appear on the next page load instead of after the revalidate window.
 *
 * The middleware lets this route past the password gate (GitHub has no
 * session cookie); the HMAC signature over the body, keyed by
 * GITHUB_WEBHOOK_SECRET, is what authenticates it instead. With no secret
 * configured the route refuses everything.
 */

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const secret = (process.env.GITHUB_WEBHOOK_SECRET ?? "").trim();
  if (!secret) return NextResponse.json({ error: "Webhook not configured." }, { status: 404 });

  const body = await req.text();
  if (!verifyWebhookSignature(secret, body, req.headers.get("x-hub-signature-256"))) {
    return NextResponse.json({ error: "Invalid signature." }, { status: 401 });
  }

  const event = req.headers.get("x-github-event");
  if (event === "ping") return NextResponse.json({ ok: true, pong: true });
  if (event !== "push") return NextResponse.json({ ok: true, ignored: event });

  const cfg = getConfig();
  if (!cfg.ok) return NextResponse.json({ ok: true, ignored: "not configured" });

  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: "Malformed payload." }, { status: 400 });
  }

  if (!pushAffectsSources(payload as Parameters<typeof pushAffectsSources>[0], cfg.config.sources)) {
    return NextResponse.json({ ok: true, refreshed: false });
  }
  refreshGitHubCache();
  return NextResponse.json({ ok: true, refreshed: true });
}
