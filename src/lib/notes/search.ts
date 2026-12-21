/**
 * Search over the library: the light title + heading index the ⌘K palette
 * loads up front, and server-side full-text search over every note body.
 */

import { getFileRaw } from "../github/api";
import { matchNote, queryTerms } from "../search/text";
import { deriveMeta, extractHeadings, stripLeadingH1 } from "./parse";
import { compareFolderNames, listRepoNotes, mapLimit, slugFor } from "./repo";
import type { SearchEntry, TextSearchResult } from "./types";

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
