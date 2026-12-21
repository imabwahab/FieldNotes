/**
 * Loaders the pages call: the per-library topic listing, one folder's notes,
 * one note ready to render, and its previous/next neighbours.
 */

import { getFileRaw, getLastCommitDate } from "../github/api";
import { accentForFolder } from "../accents";
import { deriveMeta, stripLeadingH1 } from "./parse";
import {
  compareFolderNames,
  decodeParam,
  listRepoNotes,
  mapLimit,
  slugFor,
  sortNotes,
  type RepoNote,
} from "./repo";
import { getConfig } from "../config";
import type { Folder, Library, LoadedNote, NoteLink, NoteMeta } from "./types";

/**
 * Fetch a note's content and resolve its title + date. Used for folder listings
 * (many notes at once), so it deliberately uses only the frontmatter date — the
 * git-commit fallback is one extra API call per note and would turn a folder
 * view into dozens of round-trips. The single note page still fills it in.
 */
async function buildNoteMeta(rn: RepoNote): Promise<NoteMeta> {
  const raw = await getFileRaw(rn.source, rn.path);
  const { title, date, minutes } = deriveMeta(rn.fileName, raw);
  return {
    library: rn.source.id,
    libraryLabel: rn.source.label,
    folder: rn.folder,
    fileName: rn.fileName,
    slug: slugFor(rn.fileName),
    path: rn.path,
    title,
    date,
    minutes,
  };
}

/**
 * Fast per-library folder listing for the landing page: each configured source
 * with its topic folders and note counts, from the repo trees alone — no
 * per-note content fetching. The notes themselves load only when a folder opens.
 * Empty libraries (missing/empty repos) are dropped.
 */
export async function getLibraries(): Promise<Library[]> {
  const cfg = getConfig();
  if (!cfg.ok) return [];
  const repoNotes = await listRepoNotes();

  return cfg.config.sources
    .map((source): Library => {
      const counts = new Map<string, number>();
      let noteCount = 0;
      for (const rn of repoNotes) {
        if (rn.source.id !== source.id) continue;
        counts.set(rn.folder, (counts.get(rn.folder) ?? 0) + 1);
        noteCount += 1;
      }
      const folders = [...counts.entries()]
        .map(([name, count]) => ({ library: source.id, name, accent: accentForFolder(name), count }))
        .sort((a, b) => compareFolderNames(a.name, b.name));
      return { id: source.id, label: source.label, folders, noteCount };
    })
    .filter((lib) => lib.folders.length > 0);
}

/** Load one folder (within a library) with all of its notes, ready to list. */
export async function getFolder(library: string, folderName: string): Promise<Folder | null> {
  const lib = decodeParam(library);
  const name = decodeParam(folderName);
  const repoNotes = (await listRepoNotes()).filter((rn) => rn.source.id === lib && rn.folder === name);
  if (repoNotes.length === 0) return null;
  const notes = await mapLimit(repoNotes, 16, buildNoteMeta);
  notes.sort(sortNotes);
  return {
    library: lib,
    libraryLabel: repoNotes[0].source.label,
    name,
    accent: accentForFolder(name),
    notes,
  };
}

/** Sibling notes in a folder, in learning order — from the tree, no content fetch. */
async function orderedSiblings(library: string, folder: string): Promise<RepoNote[]> {
  const lib = decodeParam(library);
  const name = decodeParam(folder);
  const siblings = (await listRepoNotes()).filter((rn) => rn.source.id === lib && rn.folder === name);
  siblings.sort((a, b) => a.fileName.localeCompare(b.fileName, undefined, { numeric: true, sensitivity: "base" }));
  return siblings;
}

/**
 * Previous/next note in learning order, fetching ONLY the two adjacent notes'
 * content (for their titles) — never the whole folder. This is what keeps
 * opening a note cheap even inside a 30-note topic.
 */
export async function getNoteNeighbors(
  library: string,
  folder: string,
  slug: string,
): Promise<{ prev: NoteLink | null; next: NoteLink | null }> {
  const siblings = await orderedSiblings(library, folder);
  const noteSlug = decodeParam(slug);
  const i = siblings.findIndex((rn) => slugFor(rn.fileName) === noteSlug);
  if (i === -1) return { prev: null, next: null };

  const link = async (rn: RepoNote | undefined): Promise<NoteLink | null> => {
    if (!rn) return null;
    const { title } = deriveMeta(rn.fileName, await getFileRaw(rn.source, rn.path));
    return { slug: slugFor(rn.fileName), title };
  };
  const [prev, next] = await Promise.all([
    link(i > 0 ? siblings[i - 1] : undefined),
    link(i < siblings.length - 1 ? siblings[i + 1] : undefined),
  ]);
  return { prev, next };
}

/** Load a single note by library + folder + slug, ready to render. Null if absent. */
export async function getNote(library: string, folder: string, slug: string): Promise<LoadedNote | null> {
  const lib = decodeParam(library);
  const folderName = decodeParam(folder);
  const noteSlug = decodeParam(slug);
  const repoNotes = await listRepoNotes();
  const match = repoNotes.find(
    (rn) => rn.source.id === lib && rn.folder === folderName && slugFor(rn.fileName) === noteSlug,
  );
  if (!match) return null;

  const raw = await getFileRaw(match.source, match.path);
  const { title, date, minutes, body } = deriveMeta(match.fileName, raw);

  // Fall back to the file's last-commit date only when the note has no date of
  // its own — one cheap extra request, made only on the note page.
  const resolvedDate = date ?? (await getLastCommitDate(match.source, match.path));

  return {
    meta: {
      library: match.source.id,
      libraryLabel: match.source.label,
      folder: match.folder,
      fileName: match.fileName,
      slug: slugFor(match.fileName),
      path: match.path,
      title,
      date,
      minutes,
    },
    markdown: stripLeadingH1(body),
    date: resolvedDate,
    accent: accentForFolder(match.folder),
  };
}

/** Every note's address, from the repo trees alone — no content fetch. For the sitemap. */
export async function getNoteRefs(): Promise<{ library: string; folder: string; slug: string }[]> {
  return (await listRepoNotes()).map((rn) => ({
    library: rn.source.id,
    folder: rn.folder,
    slug: slugFor(rn.fileName),
  }));
}
