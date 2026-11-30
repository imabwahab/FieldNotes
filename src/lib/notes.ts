/**
 * The note/folder model, mapped one-to-one onto the repo's flat structure:
 *   folder  ->  topic / section
 *   *.md    ->  an individual note
 *   *.md at the repo root -> collected under the "General" topic
 *
 * There is no nesting. Everything here is derived live from the repo; nothing
 * is stored. The repo is the source of truth.
 */

import matter from "gray-matter";
import GithubSlugger from "github-slugger";
import { getConfig, type Source } from "./config";
import { getFileRaw, getLastCommitDate, getTree } from "./github";
import { accentForFolder, type Accent } from "./accents";
import { ROOT_FOLDER } from "./repo-paths";
import { matchNote, queryTerms } from "./search-text";

export { ROOT_FOLDER };

export type NoteMeta = {
  /** Source id this note belongs to (the "library"). */
  library: string;
  /** Human label of the library, for display. */
  libraryLabel: string;
  /** Topic folder name, exactly as it appears in the repo. */
  folder: string;
  /** File name including extension, e.g. "new-http-method.md". */
  fileName: string;
  /** URL segment for the note (file name without ".md"). */
  slug: string;
  /** Full repo-relative path used to fetch the file. */
  path: string;
  /** Display title: frontmatter title → first H1 → prettified file name. */
  title: string;
  /** ISO date string if the note carries one in frontmatter, else null. */
  date: string | null;
  /** Estimated reading time in whole minutes (always ≥ 1). */
  minutes: number;
};

export type Folder = {
  library: string;
  libraryLabel: string;
  name: string;
  accent: Accent;
  notes: NoteMeta[];
};

export type LoadedNote = {
  meta: NoteMeta;
  /** Markdown body with frontmatter removed. */
  markdown: string;
  /** Resolved date (frontmatter, else last-commit fallback), ISO string or null. */
  date: string | null;
  accent: Accent;
};

/** Turn "new-http_method.md" into "New Http Method" as a title of last resort. */
function prettifyFileName(fileName: string): string {
  return fileName
    .replace(/\.md$/i, "")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Find the first level-1 heading in markdown, ignoring anything inside code fences. */
function firstH1(markdown: string): string | null {
  const withoutFences = markdown.replace(/```[\s\S]*?```/g, "").replace(/~~~[\s\S]*?~~~/g, "");
  const match = withoutFences.match(/^#[ \t]+(.+?)[ \t]*#*\s*$/m);
  return match ? match[1].trim() : null;
}

/**
 * Remove the first level-1 heading from the body. The note page renders the
 * title itself (large, with metadata), so leaving the source H1 in place would
 * show the title twice. Fences are respected so a `#` comment inside a code
 * block is never mistaken for a heading.
 */
function stripLeadingH1(markdown: string): string {
  const lines = markdown.split("\n");
  let inFence = false;
  let fenceToken = "";
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const fenceMatch = line.match(/^\s*(```+|~~~+)/);
    if (fenceMatch) {
      if (!inFence) {
        inFence = true;
        fenceToken = fenceMatch[1][0];
      } else if (line.trimStart().startsWith(fenceToken)) {
        inFence = false;
      }
      continue;
    }
    if (inFence) continue;
    if (/^#[ \t]+\S/.test(line)) {
      lines.splice(i, 1);
      // Also swallow a single blank line left behind, for tidy spacing.
      if (lines[i] !== undefined && lines[i].trim() === "") lines.splice(i, 1);
      break;
    }
    // A non-heading, non-blank line before any H1 means there's no leading title.
    if (line.trim() !== "") break;
  }
  return lines.join("\n");
}

/**
 * Estimated reading time in whole minutes. A single word-count over the whole
 * body (prose and code alike) at a calm study pace — precision is not the
 * point, "is this a 3-minute skim or a 40-minute session?" is.
 */
function readingMinutes(body: string): number {
  const words = body.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}

function normalizeDate(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

/** Derive title + date + reading time from a note's raw content. */
function deriveMeta(
  fileName: string,
  raw: string,
): { title: string; date: string | null; minutes: number; body: string } {
  let data: Record<string, unknown> = {};
  let body = raw;
  try {
    const parsed = matter(raw);
    data = parsed.data as Record<string, unknown>;
    body = parsed.content;
  } catch {
    // Malformed frontmatter shouldn't hide a note — fall back to the raw text.
    body = raw;
  }

  const frontmatterTitle = typeof data.title === "string" && data.title.trim() ? data.title.trim() : null;
  const title = frontmatterTitle ?? firstH1(body) ?? prettifyFileName(fileName);
  const date = normalizeDate(data.date ?? data.created ?? data.published);

  return { title, date, minutes: readingMinutes(body), body };
}

type RepoNote = { source: Source; folder: string; fileName: string; path: string };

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
async function listRepoNotes(): Promise<RepoNote[]> {
  const cfg = getConfig();
  if (!cfg.ok) return [];
  const perSource = await Promise.all(
    cfg.config.sources.map(async (source) => notesFromTree(source, await getTree(source))),
  );
  return perSource.flat();
}

function slugFor(fileName: string): string {
  return fileName.replace(/\.md$/i, "");
}

/**
 * Build the full archive: every folder with its notes, titles resolved from
 * content, sorted for calm browsing. Note content is fetched in parallel and
 * cached, so this is fast after the first load.
 */
/**
 * Run async work over items with bounded concurrency, so a repo with many notes
 * doesn't fire hundreds of simultaneous requests and trip GitHub's secondary
 * rate limits.
 */
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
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

export type FolderSummary = {
  /** The library (source id) this folder lives in. */
  library: string;
  name: string;
  accent: Accent;
  count: number;
};

export type Library = {
  id: string;
  label: string;
  folders: FolderSummary[];
  noteCount: number;
};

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

/**
 * Learning order: a natural sort on file names. Numbered sequences
 * (be_01…be_30) read in course order and "00_" index files float to the top of
 * their folder. Dates are still shown, they just don't drive the order.
 */
function sortNotes(a: NoteMeta, b: NoteMeta): number {
  return a.fileName.localeCompare(b.fileName, undefined, { numeric: true, sensitivity: "base" });
}

/** Folder order: "General" (root notes, incl. the master index) first, then A→Z. */
function compareFolderNames(a: string, b: string): number {
  if (a === ROOT_FOLDER && b !== ROOT_FOLDER) return -1;
  if (b === ROOT_FOLDER && a !== ROOT_FOLDER) return 1;
  return a.localeCompare(b, undefined, { sensitivity: "base" });
}

/** A minimal reference to a neighbouring note, for the prev/next footer. */
export type NoteLink = { slug: string; title: string };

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

/* ----------------------------------------------------------------------------
   Search index — everything the ⌘K palette needs, in one lightweight payload.
   -------------------------------------------------------------------------- */

export type SearchHeading = { id: string; text: string };

export type SearchEntry = {
  library: string;
  libraryLabel: string;
  folder: string;
  slug: string;
  title: string;
  minutes: number;
  headings: SearchHeading[];
};

/**
 * Extract h2/h3 headings from markdown, fence-aware, with ids computed by the
 * same slugger rehype-slug uses so palette deep-links land on the rendered
 * anchors. Inline markdown (code ticks, links, emphasis) is stripped the way
 * it disappears from the rendered text.
 */
function extractHeadings(markdown: string): SearchHeading[] {
  const slugger = new GithubSlugger();
  const headings: SearchHeading[] = [];
  let inFence = false;
  let fenceToken = "";

  for (const line of markdown.split("\n")) {
    const fenceMatch = line.match(/^\s*(```+|~~~+)/);
    if (fenceMatch) {
      if (!inFence) {
        inFence = true;
        fenceToken = fenceMatch[1][0];
      } else if (line.trimStart().startsWith(fenceToken)) {
        inFence = false;
      }
      continue;
    }
    if (inFence) continue;

    const match = line.match(/^(#{2,3})[ \t]+(.+?)[ \t]*#*\s*$/);
    if (!match) continue;

    const text = match[2]
      .replace(/`([^`]*)`/g, "$1") // inline code
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1") // links -> their text
      .replace(/[*_~]/g, "") // emphasis / strikethrough markers
      .trim();
    if (!text) continue;

    headings.push({ id: slugger.slug(text), text });
  }
  return headings;
}

/**
 * The full searchable surface: every note's title + section headings. Reuses
 * the same cached content fetches the pages make; deliberately skips the
 * per-note commit-date requests, which search doesn't need.
 */
export async function getSearchIndex(): Promise<SearchEntry[]> {
  const repoNotes = await listRepoNotes();
  const entries = await mapLimit(repoNotes, 16, async (rn): Promise<SearchEntry> => {
    const raw = await getFileRaw(rn.source, rn.path);
    const { title, minutes, body } = deriveMeta(rn.fileName, raw);
    return {
      library: rn.source.id,
      libraryLabel: rn.source.label,
      folder: rn.folder,
      slug: slugFor(rn.fileName),
      title,
      minutes,
      headings: extractHeadings(body),
    };
  });
  entries.sort(
    (a, b) =>
      a.library.localeCompare(b.library) ||
      compareFolderNames(a.folder, b.folder) ||
      a.slug.localeCompare(b.slug, undefined, { numeric: true }),
  );
  return entries;
}

/* ----------------------------------------------------------------------------
   Full-text search — every word of every note, run on the server so the
   browser never downloads the whole library.
   -------------------------------------------------------------------------- */

export type TextSearchResult = {
  library: string;
  folder: string;
  slug: string;
  title: string;
  snippet: string;
  /** Section the best match sits in, for a deep link; null if above the first heading. */
  headingId: string | null;
  hits: number;
};

/**
 * Notes whose body contains every query term, best first. Reads the same
 * cached file contents the pages use, so after the first load this is pure
 * CPU over a few MB of text.
 */
export async function searchNoteText(query: string, limit = 8): Promise<TextSearchResult[]> {
  const terms = queryTerms(query);
  if (terms.length === 0 || terms.join("").length < 2) return [];
  const repoNotes = await listRepoNotes();
  const results = await mapLimit(repoNotes, 16, async (rn): Promise<TextSearchResult | null> => {
    const raw = await getFileRaw(rn.source, rn.path);
    const { title, body } = deriveMeta(rn.fileName, raw);
    const match = matchNote(stripLeadingH1(body), terms);
    if (!match) return null;
    return {
      library: rn.source.id,
      folder: rn.folder,
      slug: slugFor(rn.fileName),
      title,
      snippet: match.snippet,
      headingId: match.headingId,
      hits: match.hits,
    };
  });
  return results
    .filter((r): r is TextSearchResult => r !== null)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, limit);
}
