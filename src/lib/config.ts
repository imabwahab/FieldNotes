/**
 * Central configuration, read once from the environment.
 *
 * The app is a read-only lens over one or more GitHub repos, so all it needs to
 * know is *which* repos and *how* to reach them. Everything here is derived from
 * env vars so the same build can point at any repos without code changes.
 *
 * A single repo is just the one-source case: set GITHUB_OWNER/GITHUB_REPO as
 * before, or list one or more sources in GITHUB_REPOS.
 */

/** One repository the app reads notes from (a "library"). */
export type Source = {
  /** URL slug + progress key, unique across sources (e.g. "notes", "dsa-prep"). */
  id: string;
  /** Human label shown as the library's section heading. */
  label: string;
  owner: string;
  repo: string;
  branch: string;
  /** Optional sub-path within the repo where the topic folders live. */
  rootPath: string;
};

/** GitHub App credentials: the preferred, non-expiring way to authenticate. */
export type GitHubAppCredentials = {
  appId: string;
  installationId: string;
  /** PEM private key, with real newlines. */
  privateKey: string;
};

export type Config = {
  /** One or more repos to read, in declared order (the first is the default). */
  sources: Source[];
  /** When set, used instead of `token`. */
  app: GitHubAppCredentials | null;
  /** Static personal access token; the fallback when no GitHub App is configured. */
  token: string | null;
  siteTitle: string;
  tagline: string | null;
  revalidateSeconds: number;
};

export type ConfigResult =
  | { ok: true; config: Config }
  | { ok: false; missing: string[] };

function clean(value: string | undefined): string {
  return (value ?? "").trim();
}

function stripSlashes(value: string): string {
  return value.replace(/^\/+|\/+$/g, "");
}

/** Turn a label/repo name into a safe, lowercase URL slug. */
function slugifyId(value: string): string {
  return (
    value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "library"
  );
}

type ParsedSource = Omit<Source, "id">;

/**
 * Parse one `GITHUB_REPOS` entry into a source (sans id). Accepts, in any order:
 *   owner/repo                      -> branch "main", label = repo
 *   owner/repo@branch               -> explicit branch
 *   owner/repo@branch=Label         -> explicit branch + label
 *   owner/repo=Label @branch        -> same, tolerant of loose ordering
 * The `@branch` token is pulled out first (so a label may sit on either side),
 * then the label after `=`, leaving `owner/repo`.
 */
function parseSourceEntry(raw: string, globalRootPath: string): ParsedSource | null {
  let s = raw.trim();
  if (!s) return null;

  let branch = "";
  const at = s.match(/@([^\s=]+)/);
  if (at && at.index !== undefined) {
    branch = at[1];
    s = (s.slice(0, at.index) + s.slice(at.index + at[0].length)).trim();
  }

  let label = "";
  const eq = s.indexOf("=");
  if (eq !== -1) {
    label = s.slice(eq + 1).trim();
    s = s.slice(0, eq).trim();
  }

  const parts = s
    .split("/")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length !== 2) return null;

  const [owner, repo] = parts;
  return {
    owner,
    repo,
    branch: branch || "main",
    rootPath: globalRootPath,
    label: label || repo,
  };
}

/** Assign each parsed source a unique id, disambiguating collisions with -2, -3… */
function assignIds(parsed: ParsedSource[]): Source[] {
  const used = new Set<string>();
  return parsed.map((p) => {
    const base = slugifyId(p.label || p.repo);
    let id = base;
    let n = 2;
    while (used.has(id)) id = `${base}-${n++}`;
    used.add(id);
    return { id, ...p };
  });
}

/**
 * Normalize a PEM pasted into an env var. Dashboards and .env files variously
 * keep real newlines, escape them as "\n", or leave stray wrapping quotes.
 */
function normalizePem(value: string): string {
  return value
    .replace(/^["']|["']$/g, "")
    .replace(/\\r\\n|\\n/g, "\n")
    .replace(/\r\n/g, "\n")
    .trim();
}

/**
 * Read the GitHub App credentials. All three are needed; a partial set is a
 * configuration mistake worth reporting rather than silently falling back.
 */
function readAppCredentials(): { app: GitHubAppCredentials | null; missing: string[] } {
  const appId = clean(process.env.GITHUB_APP_ID);
  const installationId = clean(process.env.GITHUB_APP_INSTALLATION_ID);
  const privateKey = normalizePem(clean(process.env.GITHUB_APP_PRIVATE_KEY));

  const present = { GITHUB_APP_ID: appId, GITHUB_APP_INSTALLATION_ID: installationId, GITHUB_APP_PRIVATE_KEY: privateKey };
  const missing = Object.entries(present)
    .filter(([, v]) => !v)
    .map(([k]) => k);

  if (missing.length === 3) return { app: null, missing: [] };
  if (missing.length > 0) return { app: null, missing };
  return { app: { appId, installationId, privateKey }, missing: [] };
}

/**
 * Resolve configuration from the environment. Returns a discriminated result so
 * callers can render a friendly setup screen instead of throwing when the app
 * hasn't been pointed at a repo yet.
 */
export function getConfig(): ConfigResult {
  const globalRootPath = stripSlashes(clean(process.env.GITHUB_ROOT_PATH));
  const reposRaw = clean(process.env.GITHUB_REPOS);

  let parsed: ParsedSource[] = [];
  if (reposRaw) {
    parsed = reposRaw
      .split(",")
      .map((entry) => parseSourceEntry(entry, globalRootPath))
      .filter((s): s is ParsedSource => s !== null);
  } else {
    // Backward-compatible single-repo form.
    const owner = clean(process.env.GITHUB_OWNER);
    const repo = clean(process.env.GITHUB_REPO);
    if (owner && repo) {
      parsed = [
        {
          owner,
          repo,
          branch: clean(process.env.GITHUB_BRANCH) || "main",
          rootPath: globalRootPath,
          label: repo,
        },
      ];
    }
  }

  if (parsed.length === 0) {
    return {
      ok: false,
      missing: reposRaw
        ? ["GITHUB_REPOS (no valid owner/repo entries found)"]
        : ["GITHUB_REPOS or GITHUB_OWNER + GITHUB_REPO"],
    };
  }

  const { app, missing: appMissing } = readAppCredentials();
  if (appMissing.length > 0) {
    return {
      ok: false,
      missing: appMissing.map((k) => `${k} (the GitHub App needs all three GITHUB_APP_* values)`),
    };
  }

  const sources = assignIds(parsed);

  const revalidateRaw = Number.parseInt(clean(process.env.REVALIDATE_SECONDS), 10);
  const revalidateSeconds = Number.isFinite(revalidateRaw) && revalidateRaw >= 0 ? revalidateRaw : 300;

  return {
    ok: true,
    config: {
      sources,
      app,
      token: clean(process.env.GITHUB_TOKEN) || null,
      siteTitle: clean(process.env.NEXT_PUBLIC_SITE_TITLE) || sources[0].repo || "Reader",
      tagline: clean(process.env.NEXT_PUBLIC_SITE_TAGLINE) || null,
      revalidateSeconds,
    },
  };
}

/** The default library id — used to migrate device-local progress and as a fallback. */
export function defaultLibraryId(config: Config): string {
  return config.sources[0]?.id ?? "";
}

/** Find a source by its URL id, or undefined if it isn't configured. */
export function sourceById(config: Config, id: string): Source | undefined {
  return config.sources.find((s) => s.id === id);
}
