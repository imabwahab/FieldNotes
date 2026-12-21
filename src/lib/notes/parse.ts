/**
 * Pure text helpers that turn a note's raw markdown into what the app shows:
 * title, date, reading time, the body without its leading H1, and the h2/h3
 * outline used by search. No I/O.
 */

import matter from "gray-matter";
import GithubSlugger from "github-slugger";
import type { SearchHeading } from "./types";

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
export function stripLeadingH1(markdown: string): string {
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
export function deriveMeta(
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

/**
 * Extract h2/h3 headings from markdown, fence-aware, with ids computed by the
 * same slugger rehype-slug uses so palette deep-links land on the rendered
 * anchors. Inline markdown (code ticks, links, emphasis) is stripped the way
 * it disappears from the rendered text.
 */
export function extractHeadings(markdown: string): SearchHeading[] {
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
 * A plain-text summary of a note for its meta description: the first prose
 * paragraph (blockquote leads count), markdown syntax stripped, cut at a word
 * boundary near `max` characters. Null when the note opens with no prose.
 */
export function noteExcerpt(markdown: string, max = 160): string | null {
  let inFence = false;
  let paragraph: string[] = [];
  for (const line of markdown.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      if (paragraph.length) break;
      continue;
    }
    if (inFence) continue;
    const text = line.replace(/^\s*>\s?/, "").trim();
    const isProse =
      text !== "" &&
      !/^(#{1,6}\s|\||<|[-*+]\s|\d+[.)]\s|---|\*\*\*|!\[)/.test(text);
    if (isProse) paragraph.push(text);
    else if (paragraph.length) break;
  }
  if (paragraph.length === 0) return null;

  const plain = paragraph
    .join(" ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/(\*\*|__|\*|_|~~)(.+?)\1/g, "$2")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= max) return plain || null;
  const cut = plain.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 80 ? cut.lastIndexOf(" ") : max).replace(/[\s,;:.—-]+$/, "")}…`;
}
