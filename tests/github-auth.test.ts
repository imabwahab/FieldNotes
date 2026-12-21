import { generateKeyPairSync, verify } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getAuthToken } from "@/lib/github/app-auth";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const pem = privateKey.export({ type: "pkcs1", format: "pem" }).toString();

afterEach(() => vi.unstubAllGlobals());

function stubGitHub(expiresInMs = 3600_000) {
  const calls: { url: string; auth: string }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: { headers: Record<string, string> }) => {
      calls.push({ url, auth: init.headers.Authorization });
      return new Response(
        JSON.stringify({ token: `ghs_${calls.length}`, expires_at: new Date(Date.now() + expiresInMs).toISOString() }),
        { status: 201 },
      );
    }),
  );
  return calls;
}

describe("getAuthToken", () => {
  it("signs a valid RS256 JWT and exchanges it for an installation token", async () => {
    const calls = stubGitHub();
    const app = { appId: "111", installationId: "222", privateKey: pem };
    expect(await getAuthToken({ app, token: "ignored" })).toBe("ghs_1");

    expect(calls[0].url).toBe("https://api.github.com/app/installations/222/access_tokens");
    const [h, p, sig] = calls[0].auth.replace("Bearer ", "").split(".");
    expect(verify("RSA-SHA256", Buffer.from(`${h}.${p}`), publicKey, Buffer.from(sig, "base64url"))).toBe(true);
    const payload = JSON.parse(Buffer.from(p, "base64url").toString());
    expect(payload.iss).toBe("111");
    expect(payload.exp - payload.iat).toBeLessThanOrEqual(600);
  });

  it("reuses a token until it's close to expiring", async () => {
    const calls = stubGitHub();
    const app = { appId: "333", installationId: "444", privateKey: pem };
    await Promise.all([getAuthToken({ app, token: null }), getAuthToken({ app, token: null })]);
    await getAuthToken({ app, token: null });
    expect(calls).toHaveLength(1);
  });

  it("refreshes a token inside the 5-minute margin", async () => {
    const calls = stubGitHub(60_000);
    const app = { appId: "555", installationId: "666", privateKey: pem };
    await getAuthToken({ app, token: null });
    await getAuthToken({ app, token: null });
    expect(calls).toHaveLength(2);
  });

  it("explains a rejected key", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ message: "A JSON web token could not be decoded" }), { status: 401 })));
    const app = { appId: "777", installationId: "888", privateKey: pem };
    await expect(getAuthToken({ app, token: null })).rejects.toThrow(/GITHUB_APP_ID/);
  });

  it("rejects a malformed key with a clear message", async () => {
    const app = { appId: "1", installationId: "2", privateKey: "not a key" };
    await expect(getAuthToken({ app, token: null })).rejects.toThrow(/valid PEM/);
  });

  it("uses the static token, or none, without an app", async () => {
    expect(await getAuthToken({ app: null, token: "pat" })).toBe("pat");
    expect(await getAuthToken({ app: null, token: null })).toBeNull();
  });
});
