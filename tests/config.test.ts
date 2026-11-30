import { afterEach, describe, expect, it } from "vitest";
import { getConfig } from "@/lib/config";

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
});

function withEnv(env: Record<string, string>) {
  for (const k of Object.keys(process.env)) if (k.startsWith("GITHUB_")) delete process.env[k];
  Object.assign(process.env, env);
  return getConfig();
}

describe("getConfig sources", () => {
  it("reads the single-repo form with a default branch", () => {
    const r = withEnv({ GITHUB_OWNER: "me", GITHUB_REPO: "notes" });
    expect(r.ok && r.config.sources).toEqual([
      { id: "notes", label: "notes", owner: "me", repo: "notes", branch: "main", rootPath: "" },
    ]);
  });

  it("parses GITHUB_REPOS with branches, labels and colliding ids", () => {
    const r = withEnv({ GITHUB_REPOS: "me/notes@dev=Notes, you/notes=Notes, bad-entry", GITHUB_ROOT_PATH: "/docs/" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.config.sources.map((s) => [s.id, s.owner, s.branch, s.rootPath])).toEqual([
      ["notes", "me", "dev", "docs"],
      ["notes-2", "you", "main", "docs"],
    ]);
  });

  it("reports what's missing when no repo is configured", () => {
    const r = withEnv({});
    expect(r.ok).toBe(false);
  });
});

describe("getConfig GitHub App credentials", () => {
  const base = { GITHUB_OWNER: "me", GITHUB_REPO: "notes" };
  const pem = "-----BEGIN RSA PRIVATE KEY-----\nabc\n-----END RSA PRIVATE KEY-----";

  it("prefers the app and normalises an escaped, quoted key", () => {
    const r = withEnv({
      ...base,
      GITHUB_APP_ID: "1",
      GITHUB_APP_INSTALLATION_ID: "2",
      GITHUB_APP_PRIVATE_KEY: `"${pem.replace(/\n/g, "\n")}"`,
      GITHUB_TOKEN: "pat",
    });
    expect(r.ok && r.config.app).toEqual({ appId: "1", installationId: "2", privateKey: pem });
  });

  it("names the missing values when only some are set", () => {
    const r = withEnv({ ...base, GITHUB_APP_ID: "1" });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.missing.join(" ")).toMatch(/GITHUB_APP_INSTALLATION_ID.*GITHUB_APP_PRIVATE_KEY/);
  });

  it("falls back to GITHUB_TOKEN without an app", () => {
    const r = withEnv({ ...base, GITHUB_TOKEN: "pat" });
    expect(r.ok && [r.config.app, r.config.token]).toEqual([null, "pat"]);
  });
});
