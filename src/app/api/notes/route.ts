import { NextResponse } from "next/server";
import { getConfig, sourceById, type Config, type Source } from "@/lib/config";
import {
  GitHubConflictError,
  GitHubError,
  deleteFile,
  getFileForEdit,
  putFile,
  refreshGitHubCache,
} from "@/lib/github/api";
import { rejectUnlessWriter } from "@/lib/writes/access";
import {
  MAX_NOTE_BYTES,
  folderRoute,
  notePath,
  noteRoute,
  utf8Bytes,
  validateFolderName,
  validateNoteFileName,
} from "@/lib/repo-paths";

/**
 * Write a note straight to the notes repo, one commit per call.
 *
 *   POST    { library, folder, fileName, content, overwrite? }   upload / create
 *   PUT     { library, folder, fileName, content, sha }          save an edit
 *   DELETE  { library, folder, fileName }                        delete
 *
 * All three require a signed-in, same-origin request (see write-auth). Paths
 * are built from validated topic + file names only, never taken verbatim.
 */

export const dynamic = "force-dynamic";

type Target = { config: Config; source: Source; folder: string; fileName: string; path: string };

function fail(error: string, status: number, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ error, ...extra }, { status });
}

/** Authenticate, parse the body and resolve the note's repo path. */
async function resolve(
  req: Request,
): Promise<{ target: Target; body: Record<string, unknown> } | { response: NextResponse }> {
  const cfg = getConfig();
  if (!cfg.ok) return { response: fail("Reader is not configured.", 503) };

  const rejected = await rejectUnlessWriter(req, cfg.config);
  if (rejected) return { response: rejected };

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return { response: fail("Malformed request.", 400) };
  }

  const str = (k: string) => (typeof body[k] === "string" ? (body[k] as string) : "");
  const source = sourceById(cfg.config, str("library"));
  if (!source) return { response: fail("Unknown library.", 400) };

  const folder = str("folder");
  const fileName = str("fileName");
  const invalid = validateFolderName(folder) ?? validateNoteFileName(fileName);
  if (invalid) return { response: fail(invalid, 400) };

  return {
    target: { config: cfg.config, source, folder, fileName, path: notePath(source.rootPath, folder, fileName) },
    body,
  };
}

function contentOf(body: Record<string, unknown>): string | NextResponse {
  if (typeof body.content !== "string") return fail("Note content is missing.", 400);
  if (utf8Bytes(body.content) > MAX_NOTE_BYTES) return fail("Notes are limited to 1 MB.", 413);
  return body.content;
}

function githubFailure(e: unknown): NextResponse {
  if (e instanceof GitHubConflictError) return fail(e.message, 409, { conflict: true });
  if (e instanceof GitHubError) return fail(e.message, e.status >= 500 ? 502 : e.status);
  console.error("Note write failed:", e);
  return fail("Couldn't reach GitHub. Try again.", 502);
}

function noteHref(t: Target): string {
  return noteRoute(t.source.id, t.folder, t.fileName.replace(/\.md$/i, ""));
}

/** Upload a new note, or replace an existing one when `overwrite` is true. */
export async function POST(req: Request) {
  const r = await resolve(req);
  if ("response" in r) return r.response;
  const { target, body } = r;
  const content = contentOf(body);
  if (typeof content !== "string") return content;

  try {
    const existing = await getFileForEdit(target.source, target.path);
    if (existing && body.overwrite !== true) {
      return fail(`${target.fileName} already exists in ${target.folder}.`, 409, { exists: true });
    }
    if (existing && existing.content === content) {
      return NextResponse.json({ ok: true, unchanged: true, href: noteHref(target) });
    }
    await putFile(
      target.source,
      target.path,
      content,
      `${existing ? "Update" : "Add"} ${target.path} via Fieldnotes`,
      existing?.sha,
    );
  } catch (e) {
    return githubFailure(e);
  }
  refreshGitHubCache();
  return NextResponse.json({ ok: true, href: noteHref(target) });
}

/** Save an edit. `sha` is the version the editor loaded; a newer commit wins and we report a conflict. */
export async function PUT(req: Request) {
  const r = await resolve(req);
  if ("response" in r) return r.response;
  const { target, body } = r;
  const content = contentOf(body);
  if (typeof content !== "string") return content;
  if (typeof body.sha !== "string" || !body.sha) return fail("Missing the note's version (sha).", 400);

  let sha: string;
  try {
    ({ sha } = await putFile(target.source, target.path, content, `Edit ${target.path} via Fieldnotes`, body.sha));
  } catch (e) {
    return githubFailure(e);
  }
  refreshGitHubCache();
  return NextResponse.json({ ok: true, sha, href: noteHref(target) });
}

/** Delete a note. */
export async function DELETE(req: Request) {
  const r = await resolve(req);
  if ("response" in r) return r.response;
  const { target } = r;

  try {
    const existing = await getFileForEdit(target.source, target.path);
    if (!existing) return fail("That note no longer exists.", 404);
    await deleteFile(target.source, target.path, existing.sha, `Delete ${target.path} via Fieldnotes`);
  } catch (e) {
    return githubFailure(e);
  }
  refreshGitHubCache();
  return NextResponse.json({ ok: true, href: folderRoute(target.source.id, target.folder) });
}
