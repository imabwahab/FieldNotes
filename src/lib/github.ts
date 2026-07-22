/**
 * A thin, read-only GitHub API client.
 *
 * We deliberately use plain `fetch` (no Octokit) so the whole data layer stays
 * small and the Next.js fetch cache does the heavy lifting: every request is
 * tagged with a `revalidate` window so navigation is instant while new commits
 * still surface within a minute or so.
 *
 * Nothing here ever writes. The repo is the single source of truth.
 */

import { getConfig, type Config, type Source } from "./config";

const API = "https://api.github.com";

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

async function ghFetch(url: string, accept: string): Promise<Response> {
  const config = requireConfig();
  const res = await fetch(url, {
    headers: headers(config.token, accept),
    next: { revalidate: config.revalidateSeconds },
  });

  if (!res.ok) {
    // Surface the two failure modes that actually matter for a personal tool:
    // rate limiting (fix: add a token) and auth/not-found (fix: check token/repo).
    if (res.status === 403 && res.headers.get("x-ratelimit-remaining") === "0") {
      throw new GitHubError(
        "GitHub API rate limit reached. Add a GITHUB_TOKEN to raise the limit.",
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

  return res;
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

  const res = await ghFetch(url, "application/vnd.github+json");
  const data = (await res.json()) as { tree?: TreeEntry[]; truncated?: boolean };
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

  const res = await ghFetch(url, "application/vnd.github.raw");
  return res.text();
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
    const res = await ghFetch(url, "application/vnd.github+json");
    const data = (await res.json()) as Array<{
      commit?: { committer?: { date?: string }; author?: { date?: string } };
    }>;
    const commit = data?.[0]?.commit;
    return commit?.author?.date ?? commit?.committer?.date ?? null;
  } catch {
    return null;
  }
}
