import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { pushAffectsSources, verifyWebhookSignature } from "@/lib/github/webhook";

const sign = (secret: string, body: string) => `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;

describe("verifyWebhookSignature", () => {
  const body = JSON.stringify({ ref: "refs/heads/main" });

  it("accepts GitHub's signature for the exact body", () => {
    expect(verifyWebhookSignature("s3cret", body, sign("s3cret", body))).toBe(true);
  });

  it("rejects a wrong secret, a tampered body, or a missing header", () => {
    expect(verifyWebhookSignature("s3cret", body, sign("other", body))).toBe(false);
    expect(verifyWebhookSignature("s3cret", `${body} `, sign("s3cret", body))).toBe(false);
    expect(verifyWebhookSignature("s3cret", body, null)).toBe(false);
    expect(verifyWebhookSignature("s3cret", body, "sha1=abc")).toBe(false);
    expect(verifyWebhookSignature("", body, sign("", body))).toBe(false);
  });
});

describe("pushAffectsSources", () => {
  const sources = [{ owner: "Me", repo: "notes", branch: "main" }];

  it("matches a push to a shown branch, ignoring case in the repo name", () => {
    expect(pushAffectsSources({ ref: "refs/heads/main", repository: { full_name: "me/Notes" } }, sources)).toBe(true);
  });

  it("ignores other branches, other repos and tags", () => {
    expect(pushAffectsSources({ ref: "refs/heads/draft", repository: { full_name: "me/notes" } }, sources)).toBe(false);
    expect(pushAffectsSources({ ref: "refs/heads/main", repository: { full_name: "me/other" } }, sources)).toBe(false);
    expect(pushAffectsSources({ ref: "refs/tags/main", repository: { full_name: "me/notes" } }, sources)).toBe(false);
    expect(pushAffectsSources({}, sources)).toBe(false);
  });
});
