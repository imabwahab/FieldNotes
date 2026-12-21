/**
 * Shared note/folder/search types. Type-only and free of server imports, so
 * client components can import from here without pulling in the GitHub layer.
 */

import type { Accent } from "../accents";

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

/** A minimal reference to a neighbouring note, for the prev/next footer. */
export type NoteLink = { slug: string; title: string };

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
