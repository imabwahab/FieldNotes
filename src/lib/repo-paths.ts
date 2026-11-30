/**
 * Pure path rules shared by the reader, the file proxy and the write routes.
 *
 * Every repo path the app writes to (or serves from) is built here from a
 * validated topic and file name, so a request can never reach outside the
 * notes root, into a dot-directory, or into nested folders the reader ignores.
 *
 * No I/O and no Next.js imports, so it's safe to unit-test and to import from
 * anywhere.
 */

/** Topic that root-level notes (no folder) are grouped under. */
export const ROOT_FOLDER = "General";

/** The largest note the app will write. GitHub allows far more; notes don't need it. */
export const MAX_NOTE_BYTES = 1024 * 1024;

// Characters Windows, macOS or git tooling choke on, plus path separators.
const FORBIDDEN = /[\\/:*?"<>|\u0000-\u001f\u007f]/;

function checkSegment(value: string, what: string): string | null {
  if (!value) return `${what} is required.`;
  if (value !== value.trim()) return `${what} can't start or end with a space.`;
  if (value.length > 120) return `${what} is too long (120 characters max).`;
  if (value.startsWith(".")) return `${what} can't start with a dot.`;
  if (FORBIDDEN.test(value)) return `${what} can't contain / \\ : * ? " < > | or control characters.`;
  return null;
}

/** Validate a topic (folder) name. Returns an error message, or null if valid. */
export function validateFolderName(folder: string): string | null {
  return checkSegment(folder, "Topic name");
}

/** Validate a note file name. Returns an error message, or null if valid. */
export function validateNoteFileName(fileName: string): string | null {
  const err = checkSegment(fileName, "File name");
  if (err) return err;
  if (!/\.md$/i.test(fileName) || fileName.length <= 3) return "File name must end in .md.";
  if (fileName.toLowerCase() === "readme.md") return "README.md is reserved for the repo itself.";
  return null;
}

/**
 * The repo-relative path of a note. Notes in the "General" topic live at the
 * notes root; everything else sits one folder deep, mirroring how the reader
 * lists them.
 */
export function notePath(rootPath: string, folder: string, fileName: string): string {
  const parts = [rootPath, folder === ROOT_FOLDER ? "" : folder, fileName].filter(Boolean);
  return parts.join("/");
}

/**
 * Whether repo path segments are safe to request from GitHub: no empty, "."
 * or ".." segments (so nothing climbs out), and no dot-directories like .git
 * or .github.
 */
export function isSafeRepoPath(segments: string[]): boolean {
  return (
    segments.length > 0 &&
    segments.every(
      (s) => s.length > 0 && !s.startsWith(".") && !/[\\\u0000-\u001f\u007f]/.test(s),
    )
  );
}

/** Byte length of a string as UTF-8. */
export function utf8Bytes(value: string): number {
  return new TextEncoder().encode(value).length;
}

/** In-app route for a note. */
export function noteRoute(library: string, folder: string, slug: string): string {
  return `/notes/${encodeURIComponent(library)}/${encodeURIComponent(folder)}/${encodeURIComponent(slug)}`;
}

/** In-app route for a topic. */
export function folderRoute(library: string, folder: string): string {
  return `/notes/${encodeURIComponent(library)}/${encodeURIComponent(folder)}`;
}
