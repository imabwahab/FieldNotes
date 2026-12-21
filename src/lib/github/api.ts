/**
 * A thin GitHub API client.
 *
 * We deliberately use plain `fetch` (no Octokit) so the whole data layer stays
 * small. Reads are cached for a `revalidate` window so navigation is instant
 * while new commits still surface within a few minutes (or at once, when the
 * push webhook is set up).
 *
 * The cache is `unstable_cache` keyed by URL rather than the fetch cache:
 * Next's fetch cache folds request headers into its key, and with a GitHub App
 * the Authorization header changes every hour (and differs per server
 * instance), which would make every instance miss the shared cache.
 *
 * The write helpers at the bottom commit straight to the repo, which stays the
 * single source of truth. Callers must check the writer first (see write-auth).
 */

import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { getConfig, type Config, type Source } from "@/lib/config";
import { GitHubAuthError, getAuthToken } from "@/lib/github/app-auth";
import { planMove, type RepoTreeEntry } from "@/lib/github/move-plan";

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

/**
 * An authenticated, uncached request to the GitHub API. Returns the response
 * when it's OK, or one of `allow` (e.g. 404 when probing for a file);
 * otherwise throws a GitHubError carrying GitHub's own explanation.
 */
async function ghRequest(
  config: Config,
  url: string,
  init: { method?: string; accept?: string; body?: unknown; allow?: number[] } = {},
): Promise<Response> {
  let token: string | null;
  try {
    token = await getAuthToken(config);
  } catch (e) {
    // Rethrow as a GitHubError so pages show the cause instead of a generic error.
    if (e instanceof GitHubAuthError) throw new GitHubError(e.message, e.status);
    throw e;
  }
  const h = headers(token, init.accept ?? "application/vnd.github+json") as Record<string, string>;
  if (init.body !== undefined) h["Content-Type"] = "application/json";
  const res = await fetch(url, {
    method: init.method ?? "GET",
    headers: h,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    // Reads are cached one level up, in ghGet; writes must never be.
    cache: "no-store",
  });

  if (!res.ok && !init.allow?.includes(res.status)) {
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

  return res;
}

/** Fetch a GitHub URL and return its body text, or throw a GitHubError. */
async function fetchText(config: Config, url: string, accept: string): Promise<string> {
  return (await ghRequest(config, url, { accept })).text();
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

/* ----------------------------------------------------------------------------
   Uncached reads and writes. Writes need Contents: Read and write on the
   GitHub App (or a token with that scope).
   -------------------------------------------------------------------------- */

function contentsUrl(source: Source, path: string): string {
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  return `${API}/repos/${source.owner}/${source.repo}/contents/${encodedPath}`;
}

/**
 * Any file in the repo as a raw response (images, PDFs…), for the file proxy.
 * Returns null when the file doesn't exist. Not cached here: the proxy sets
 * HTTP cache headers so the browser holds on to it instead.
 */
export async function getRepoFileResponse(source: Source, path: string): Promise<Response | null> {
  const res = await ghRequest(requireConfig(), `${contentsUrl(source, path)}?ref=${encodeURIComponent(source.branch)}`, {
    accept: "application/vnd.github.raw",
    allow: [404],
  });
  return res.status === 404 ? null : res;
}

/** A file's current text and blob sha, fresh from GitHub. Null if it doesn't exist. */
export async function getFileForEdit(
  source: Source,
  path: string,
): Promise<{ content: string; sha: string } | null> {
  const config = requireConfig();
  const url = `${contentsUrl(source, path)}?ref=${encodeURIComponent(source.branch)}`;
  const res = await ghRequest(config, url, { allow: [404] });
  if (res.status === 404) return null;
  const data = (await res.json()) as { type?: string; sha: string; encoding?: string; content?: string };
  if (data.type && data.type !== "file") return null;
  // GitHub inlines content as base64 up to 1 MB; past that, fetch it raw.
  const content =
    data.encoding === "base64" && typeof data.content === "string"
      ? Buffer.from(data.content, "base64").toString("utf8")
      : await (await ghRequest(config, url, { accept: "application/vnd.github.raw" })).text();
  return { content, sha: data.sha };
}

export class GitHubConflictError extends GitHubError {
  constructor(message: string) {
    super(message, 409);
    this.name = "GitHubConflictError";
  }
}

function writeErrorFor(e: unknown): never {
  // 409: the sha we sent is stale. 422 "sha wasn't supplied": the file exists.
  if (e instanceof GitHubError && (e.status === 409 || (e.status === 422 && /sha/i.test(e.message)))) {
    throw new GitHubConflictError("The note changed on GitHub since it was loaded.");
  }
  if (e instanceof GitHubError && (e.status === 403 || e.status === 404)) {
    throw new GitHubError(
      `${e.message}. Check that the GitHub App has Contents: Read and write and is installed on this repo.`,
      e.status,
    );
  }
  throw e;
}

/**
 * Create or update a file with one commit. Pass the file's current `sha` to
 * update it; GitHub rejects the write (GitHubConflictError) if the file has
 * changed since, so nobody's edit is silently lost.
 */
export async function putFile(
  source: Source,
  path: string,
  content: string,
  message: string,
  sha?: string,
): Promise<{ sha: string }> {
  try {
    const res = await ghRequest(requireConfig(), contentsUrl(source, path), {
      method: "PUT",
      body: {
        message,
        content: Buffer.from(content, "utf8").toString("base64"),
        branch: source.branch,
        ...(sha ? { sha } : {}),
      },
    });
    const data = (await res.json()) as { content?: { sha?: string } };
    return { sha: data.content?.sha ?? "" };
  } catch (e) {
    writeErrorFor(e);
  }
}

/** Delete a file with one commit. `sha` must be the file's current blob sha. */
export async function deleteFile(source: Source, path: string, sha: string, message: string): Promise<void> {
  try {
    await ghRequest(requireConfig(), contentsUrl(source, path), {
      method: "DELETE",
      body: { message, sha, branch: source.branch },
    });
  } catch (e) {
    writeErrorFor(e);
  }
}

export class GitHubExistsError extends GitHubError {
  constructor(message: string) {
    super(message, 409);
    this.name = "GitHubExistsError";
  }
}

/**
 * Rename (move) a file or a whole folder in ONE commit, using the Git Data
 * API: read the branch head, build a tree with every path moved, commit it,
 * then fast-forward the branch. The Contents API can only touch one file per
 * commit, which would leave a half-renamed folder if anything failed midway.
 * Blob shas are reused, so nothing is re-uploaded and git sees a rename.
 *
 * If someone else pushes between our read and the ref update, the update is
 * rejected (not a fast-forward) and we retry once on the new head.
 */
export async function movePath(source: Source, from: string, to: string, message: string): Promise<{ moved: number }> {
  const config = requireConfig();
  const repo = `${API}/repos/${source.owner}/${source.repo}`;
  const ref = `heads/${source.branch.split("/").map(encodeURIComponent).join("/")}`;

  for (let attempt = 0; ; attempt += 1) {
    try {
      const head = (await (await ghRequest(config, `${repo}/git/ref/${ref}`)).json()) as { object: { sha: string } };
      const commit = (await (await ghRequest(config, `${repo}/git/commits/${head.object.sha}`)).json()) as {
        tree: { sha: string };
      };
      const tree = (await (await ghRequest(config, `${repo}/git/trees/${commit.tree.sha}?recursive=1`)).json()) as {
        tree: RepoTreeEntry[];
        truncated?: boolean;
      };
      if (tree.truncated) {
        throw new GitHubError("This repo is too large to rename in one step through the GitHub API.", 413);
      }

      const plan = planMove(tree.tree, from, to);
      if (!plan.ok) {
        if (plan.reason === "missing") throw new GitHubError(`${from} no longer exists.`, 404);
        if (plan.reason === "exists") throw new GitHubExistsError(`${to} already exists.`);
        return { moved: 0 };
      }

      const newTree = (await (
        await ghRequest(config, `${repo}/git/trees`, {
          method: "POST",
          body: { base_tree: commit.tree.sha, tree: plan.changes },
        })
      ).json()) as { sha: string };
      const newCommit = (await (
        await ghRequest(config, `${repo}/git/commits`, {
          method: "POST",
          body: { message, tree: newTree.sha, parents: [head.object.sha] },
        })
      ).json()) as { sha: string };
      await ghRequest(config, `${repo}/git/refs/${ref}`, {
        method: "PATCH",
        body: { sha: newCommit.sha, force: false },
      });
      return { moved: plan.moved };
    } catch (e) {
      if (e instanceof GitHubError && e.status === 422) {
        // The ref update wasn't a fast-forward: the branch moved under us.
        if (attempt === 0) continue;
        throw new GitHubConflictError("The repo changed while renaming. Try again.");
      }
      if (e instanceof GitHubExistsError || e instanceof GitHubConflictError) throw e;
      if (e instanceof GitHubError && e.status === 413) throw e;
      if (e instanceof GitHubError && e.status === 404 && e.message.endsWith("no longer exists.")) throw e;
      writeErrorFor(e);
    }
  }
}

/**
 * Drop every cached GitHub read and re-render every page, so a commit (from
 * this app or a push) shows up on the next request instead of after the
 * revalidate window.
 */
export function refreshGitHubCache(): void {
  revalidateTag(GITHUB_CACHE_TAG);
  revalidatePath("/", "layout");
}
