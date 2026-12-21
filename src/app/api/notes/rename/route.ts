import { NextResponse } from "next/server";
import { getConfig, sourceById } from "@/lib/config";
import {
  GitHubConflictError,
  GitHubError,
  GitHubExistsError,
  movePath,
  refreshGitHubCache,
} from "@/lib/github/api";
import { rejectUnlessWriter } from "@/lib/writes/access";
import {
  ROOT_FOLDER,
  folderRoute,
  notePath,
  noteRoute,
  validateFolderName,
  validateNoteFileName,
} from "@/lib/repo-paths";
import { kvConfigured, readServerProgress, writeServerProgress } from "@/lib/progress/server";
import { renameInProgress, type ProgressRename } from "@/lib/progress/rename";

/**
 * Rename a topic (folder) or a note (file), as ONE commit.
 *
 *   POST { library, kind: "folder", folder, newFolder }
 *   POST { library, kind: "note", folder, fileName, newFileName }
 *
 * A topic moves with everything in it (notes, images). Synced reading progress
 * follows the rename; the browser moves its own copy from the `progress` field
 * of the response. Same write rules as /api/notes: signed in, same origin.
 */

export const dynamic = "force-dynamic";

function fail(error: string, status: number, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ error, ...extra }, { status });
}

const slugOf = (fileName: string) => fileName.replace(/\.md$/i, "");

export async function POST(req: Request) {
  const cfg = getConfig();
  if (!cfg.ok) return fail("Reader is not configured.", 503);
  const rejected = await rejectUnlessWriter(req, cfg.config);
  if (rejected) return rejected;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return fail("Malformed request.", 400);
  }
  const str = (k: string) => (typeof body[k] === "string" ? (body[k] as string) : "");

  const source = sourceById(cfg.config, str("library"));
  if (!source) return fail("Unknown library.", 400);
  const folder = str("folder");
  const folderError = validateFolderName(folder);
  if (folderError) return fail(folderError, 400);

  let from: string;
  let to: string;
  let href: string;
  let progress: ProgressRename;
  let message: string;

  if (body.kind === "folder") {
    const newFolder = str("newFolder");
    if (folder === ROOT_FOLDER) {
      return fail(`“${ROOT_FOLDER}” holds the notes at the top of the repo, so it can't be renamed.`, 400);
    }
    const invalid = validateFolderName(newFolder);
    if (invalid) return fail(invalid, 400);
    if (newFolder.toLowerCase() === ROOT_FOLDER.toLowerCase()) {
      return fail(`“${ROOT_FOLDER}” is reserved for the notes at the top of the repo.`, 400);
    }
    if (newFolder === folder) return fail("That's already the topic's name.", 400);
    from = notePath(source.rootPath, folder, "");
    to = notePath(source.rootPath, newFolder, "");
    href = folderRoute(source.id, newFolder);
    progress = { library: source.id, fromFolder: folder, toFolder: newFolder };
    message = `Rename topic ${folder} to ${newFolder} via Fieldnotes`;
  } else if (body.kind === "note") {
    const fileName = str("fileName");
    const newFileName = str("newFileName");
    const invalid = validateNoteFileName(fileName) ?? validateNoteFileName(newFileName);
    if (invalid) return fail(invalid, 400);
    if (newFileName === fileName) return fail("That's already the note's file name.", 400);
    from = notePath(source.rootPath, folder, fileName);
    to = notePath(source.rootPath, folder, newFileName);
    href = noteRoute(source.id, folder, slugOf(newFileName));
    progress = {
      library: source.id,
      fromFolder: folder,
      toFolder: folder,
      fromSlug: slugOf(fileName),
      toSlug: slugOf(newFileName),
    };
    message = `Rename ${from} to ${to} via Fieldnotes`;
  } else {
    return fail("Say whether to rename a folder or a note.", 400);
  }

  try {
    await movePath(source, from, to, message);
  } catch (e) {
    if (e instanceof GitHubExistsError) {
      return fail(
        body.kind === "folder" ? "A topic with that name already exists." : "A note with that file name already exists.",
        409,
        { exists: true },
      );
    }
    if (e instanceof GitHubConflictError) return fail(e.message, 409, { conflict: true });
    if (e instanceof GitHubError) return fail(e.message, e.status >= 500 ? 502 : e.status);
    console.error("Rename failed:", e);
    return fail("Couldn't reach GitHub. Try again.", 502);
  }
  refreshGitHubCache();

  // Best effort: the rename itself already succeeded.
  if (kvConfigured()) {
    try {
      await writeServerProgress(renameInProgress(await readServerProgress(), progress));
    } catch (e) {
      console.error("Couldn't move synced progress after a rename:", e);
    }
  }

  return NextResponse.json({ ok: true, href, progress });
}
