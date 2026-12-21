/**
 * Full-text matching for one note. Pure (no I/O), so it's unit-testable.
 *
 * A note matches when every query term appears somewhere in its text. The
 * snippet comes from the line holding the most terms, and the result links to
 * the section that line sits in, using the same slugs rehype-slug gives the
 * rendered headings so the deep link lands.
 */

import GithubSlugger from "github-slugger";

export type TextMatch = {
  /** Total occurrences of the query terms, for ranking. */
  hits: number;
  /** ~160 characters around the best match, markdown stripped. */
  snippet: string;
  /** Id of the heading the match sits under, or null if above the first heading. */
  headingId: string | null;
};

/** Strip inline markdown down to readable text. */
function plainInline(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1") // images -> alt
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1") // links -> text
    .replace(/`([^`]*)`/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/(\*\*|__|\*|_|~~)/g, "")
    .replace(/^\s*(?:[-*+]|\d+\.)\s+/, "") // list markers
    .replace(/^\s*>\s?/, "") // blockquote
    .replace(/^\s*\|/, "")
    .replace(/\s*\|\s*/g, " · ")
    .replace(/\s+/g, " ")
    .trim();
}

function countOccurrences(haystack: string, needle: string): number {
  let n = 0;
  for (let i = haystack.indexOf(needle); i !== -1; i = haystack.indexOf(needle, i + needle.length)) n += 1;
  return n;
}

/** Split a query into lowercase terms. */
export function queryTerms(query: string): string[] {
  return query
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

function snippetAround(line: string, terms: string[], width = 160): string {
  const lower = line.toLowerCase();
  const first = Math.min(...terms.map((t) => lower.indexOf(t)).filter((i) => i !== -1));
  if (line.length <= width || !Number.isFinite(first)) return line.length <= width ? line : `${line.slice(0, width)}…`;
  const start = Math.max(0, Math.min(first - 50, line.length - width));
  return `${start > 0 ? "…" : ""}${line.slice(start, start + width).trim()}${start + width < line.length ? "…" : ""}`;
}

/**
 * Search a note body (the markdown as rendered: frontmatter and leading H1
 * already removed). Returns null unless every term occurs in the body.
 */
export function matchNote(body: string, terms: string[]): TextMatch | null {
  if (terms.length === 0) return null;
  const lowerBody = body.toLowerCase();
  if (!terms.every((t) => lowerBody.includes(t))) return null;

  const slugger = new GithubSlugger();
  let heading: string | null = null;
  let inFence = false;
  let fenceToken = "";
  let best: { score: number; line: string; heading: string | null } | null = null;
  let hits = 0;

  for (const raw of body.split("\n")) {
    const fence = raw.match(/^\s*(```+|~~~+)/);
    if (fence) {
      if (!inFence) {
        inFence = true;
        fenceToken = fence[1][0];
      } else if (raw.trimStart().startsWith(fenceToken)) {
        inFence = false;
      }
      continue;
    }

    // Every heading level takes a slug, in order, as rehype-slug does.
    const h = inFence ? null : raw.match(/^(#{1,6})[ \t]+(.+?)[ \t]*#*\s*$/);
    const text = h ? plainInline(h[2]) : plainInline(raw);
    if (h && text) heading = slugger.slug(text);
    if (!text) continue;

    const lower = text.toLowerCase();
    const counts = terms.map((t) => countOccurrences(lower, t));
    const lineHits = counts.reduce((a, b) => a + b, 0);
    if (lineHits === 0) continue;
    hits += lineHits;

    // Prefer lines holding more distinct terms, then more hits; prose over code.
    const score = counts.filter(Boolean).length * 100 + lineHits - (inFence ? 50 : 0);
    if (!best || score > best.score) best = { score, line: text, heading };
  }

  if (!best) return null;
  return { hits, snippet: snippetAround(best.line, terms), headingId: best.heading };
}
