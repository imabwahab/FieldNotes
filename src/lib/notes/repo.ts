/**
 * The repo side of the note model, mapped one-to-one onto each repo's flat
 * structure:
 *   folder  ->  topic / section
 *   *.md    ->  an individual note
 *   *.md at the repo root -> collected under the "General" topic
 *
 * There is no nesting. Everything here is derived live from the repo; nothing
 * is stored. The repo is the source of truth.
 */

import { getConfig, type Source } from "../config";
import { getTree } from "../github/api";
import { ROOT_FOLDER } from "../repo-paths";
import type { NoteMeta } from "./types";

export type RepoNote = { source: Source; folder: string; fileName: string; path: string };

/** Filter one source's recursive tree down to its notes. */
function notesFromTree(source: Source, tree: { type: string; path: string }[]): RepoNote[] {
  const rootPath = source.rootPath;
  const notes: RepoNote[] = [];
  for (const entry of tree) {
    if (entry.type !== "blob" || !entry.path.toLowerCase().endsWith(".md")) continue;

    let rel = entry.path;
    if (rootPath) {
      if (!rel.startsWith(`${rootPath}/`)) continue;
      rel = rel.slice(rootPath.length + 1);
    }

    const segments = rel.split("/");
    if (segments.length > 2) continue; // no deep nesting

    const fileName = segments[segments.length - 1];
    const folder = segments.length === 2 ? segments[0] : ROOT_FOLDER;
    if (folder.startsWith(".") || fileName.startsWith(".")) continue; // skip dotfiles
    // The root README is repo plumbing, not a note.
    if (segments.length === 1 && fileName.toLowerCase() === "readme.md") continue;

    notes.push({ source, folder, fileName, path: entry.path });
  }
  return notes;
}

/**
 * Every note across every configured source, tagged with its library. Two path
 * shapes are accepted per repo:
 *   folder/note.md  ->  a note inside a topic folder
 *   note.md         ->  a root-level note, grouped under the "General" topic
 * Deeper nesting is ignored, as is each repo's own README. Trees are fetched in
 * parallel and share the Next fetch cache with the pages.
 */
export async function listRepoNotes(): Promise<RepoNote[]> {
  const cfg = getConfig();
  if (!cfg.ok) return [];
  const perSource = await Promise.all(
    cfg.config.sources.map(async (source) => notesFromTree(source, await getTree(source))),
  );
  return perSource.flat();
}

export function slugFor(fileName: string): string {
  return fileName.replace(/\.md$/i, "");
}

/**
 * Run async work over items with bounded concurrency, so a repo with many notes
 * doesn't fire hundreds of simultaneous requests and trip GitHub's secondary
 * rate limits.
 */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const worker = async () => {
    while (cursor < items.length) {
      const i = cursor++;
      results[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/**
 * Safely URL-decode a route param. Next.js hands dynamic segments to us still
 * percent-encoded, so a folder like "AWS core services" arrives as
 * "AWS%20core%20services" and must be decoded before matching the real name.
 * A name without escapes decodes to itself, so this is safe to always apply.
 */
export function decodeParam(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Learning order: a natural sort on file names. Numbered sequences
 * (be_01…be_30) read in course order and "00_" index files float to the top of
 * their folder. Dates are still shown, they just don't drive the order.
 */
export function sortNotes(a: NoteMeta, b: NoteMeta): number {
  return a.fileName.localeCompare(b.fileName, undefined, { numeric: true, sensitivity: "base" });
}

/** Folder order: "General" (root notes, incl. the master index) first, then A→Z. */
export function compareFolderNames(a: string, b: string): number {
  if (a === ROOT_FOLDER && b !== ROOT_FOLDER) return -1;
  if (b === ROOT_FOLDER && a !== ROOT_FOLDER) return 1;
  return a.localeCompare(b, undefined, { sensitivity: "base" });
}
