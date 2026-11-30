/**
 * A thin, read-only GitHub API client.
 *
 * We deliberately use plain `fetch` (no Octokit) so the whole data layer stays
 * small. Responses are cached for a `revalidate` window so navigation is
 * instant while new commits still surface within a few minutes.
 *
 * The cache is `unstable_cache` keyed by URL rather than the fetch cache:
 * Next's fetch cache folds request headers into its key, and with a GitHub App
 * the Authorization header changes every hour (and differs per server
 * instance), which would make every instance miss the shared cache.
 *
 * Nothing here ever writes. The repo is the single source of truth.
 */

import { unstable_cache } from "next/cache";
import { getConfig, type Config, type Source } from "./config";
import { GitHubAuthError, getAuthToken } from "./github-auth";

const API = "https://api.github.com";

/** Cache tag on every GitHub response, so a write can refresh them all at once. */
export const GITHUB_CACHE_TAG = "github";

export class GitHubError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "GitHubError";
    this.status = status;
  }
}

function headers(token: string | null, accept: string): HeadersInit {
  const h: Record<string, string> = {
    Accept: accept,
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

/** Resolve config or throw — used inside data functions that assume setup is done. */
function requireConfig(): Config {
  const result = getConfig();
  if (!result.ok) {
    throw new GitHubError(
      `Not configured. Missing: ${result.missing.join(", ")}`,
      500,
    );
  }
  return result.config;
}

/** Fetch a GitHub URL and return its body text, or throw a GitHubError. */
async function fetchText(config: Config, url: string, accept: string): Promise<string> {
  let token: string | null;
  try {
    token = await getAuthToken(config);
  } catch (e) {
    // Rethrow as a GitHubError so pages show the cause instead of a generic error.
    if (e instanceof GitHubAuthError) throw new GitHubError(e.message, e.status);
    throw e;
  }
  const res = await fetch(url, {
    headers: headers(token, accept),
    // Caching happens one level up, in ghGet.
    cache: "no-store",
  });

  if (!res.ok) {
    // Surface the two failure modes that actually matter for a personal tool:
    // rate limiting (fix: authenticate) and auth/not-found (fix: check access/repo).
    if (res.status === 403 && res.headers.get("x-ratelimit-remaining") === "0") {
      throw new GitHubError(
        config.app || config.token
          ? "GitHub API rate limit reached. It resets within the hour."
          : "GitHub API rate limit reached. Configure the GitHub App (or a GITHUB_TOKEN) to raise the limit.",
        403,
      );
    }
    let detail = "";
    try {
      const body = (await res.json()) as { message?: string };
      detail = body?.message ? ` — ${body.message}` : "";
    } catch {
      /* ignore non-JSON bodies */
    }
    throw new GitHubError(`GitHub request failed (${res.status})${detail}`, res.status);
  }

  return res.text();
}

/**
 * GET a GitHub URL as text, cached for the configured revalidate window. The
 * key is the URL + media type only, never the token. Failures throw and are
 * not cached, so a fixed config recovers on the next request.
 */
async function ghGet(url: string, accept: string): Promise<string> {
  const config = requireConfig();
  if (config.revalidateSeconds === 0) return fetchText(config, url, accept);

  return unstable_cache(() => fetchText(config, url, accept), ["github", url, accept], {
    revalidate: config.revalidateSeconds,
    tags: [GITHUB_CACHE_TAG],
  })();
}

export type TreeEntry = {
  path: string;
  type: "blob" | "tree";
  sha: string;
};

/**
 * Fetch the full recursive tree of one source repo (or its sub-path root).
 * One request gets us every path in the repo, which we then filter down to the
 * flat `folder/note.md` shape the app expects.
 */
export async function getTree(source: Source): Promise<TreeEntry[]> {
  const url = `${API}/repos/${source.owner}/${source.repo}/git/trees/${encodeURIComponent(
    source.branch,
  )}?recursive=1`;

  const data = JSON.parse(await ghGet(url, "application/vnd.github+json")) as {
    tree?: TreeEntry[];
    truncated?: boolean;
  };
  return data.tree ?? [];
}

/**
 * Fetch the raw text content of a single file at `path` (repo-relative) in one
 * source. Uses the `raw` media type so it works transparently for private repos
 * with a token — no separate raw.githubusercontent auth dance required.
 */
export async function getFileRaw(source: Source, path: string): Promise<string> {
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  const url = `${API}/repos/${source.owner}/${source.repo}/contents/${encodedPath}?ref=${encodeURIComponent(
    source.branch,
  )}`;

  return ghGet(url, "application/vnd.github.raw");
}

/**
 * Best-effort last-commit date for a file, used as a fallback when a note has no
 * date in its frontmatter. One extra request, only made when actually rendering
 * a note, so it stays cheap.
 */
export async function getLastCommitDate(source: Source, path: string): Promise<string | null> {
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  const url = `${API}/repos/${source.owner}/${source.repo}/commits?path=${encodedPath}&sha=${encodeURIComponent(
    source.branch,
  )}&per_page=1`;

  try {
    const data = JSON.parse(await ghGet(url, "application/vnd.github+json")) as Array<{
      commit?: { committer?: { date?: string }; author?: { date?: string } };
    }>;
    const commit = data?.[0]?.commit;
    return commit?.author?.date ?? commit?.committer?.date ?? null;
  } catch {
    return null;
  }
}
