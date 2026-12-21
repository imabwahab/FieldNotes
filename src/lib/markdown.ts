/**
 * The markdown -> HTML pipeline.
 *
 * This is where the reading experience is manufactured: GitHub-flavoured
 * markdown in, richly highlighted HTML out. Code blocks get real syntax
 * highlighting via Shiki (dual light/dark themes), headings get slugs and quiet
 * "link to this heading" anchors, and relative image paths are rewritten to
 * the repo's file base (the app's authenticated file proxy, or raw GitHub URLs
 * for an anonymous public repo) so images committed alongside a note just work.
 *
 * The unified processor is expensive to build (Shiki loads a WASM engine), so
 * it's created once and reused; per-note data (image base path) is threaded in
 * through the VFile rather than by rebuilding the processor.
 */

import { unified, type Plugin, type Processor } from "unified";
import { ROOT_FOLDER } from "@/lib/repo-paths";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeRaw from "rehype-raw";
import rehypeSlug from "rehype-slug";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import rehypeStringify from "rehype-stringify";
import rehypeShiki from "@shikijs/rehype";
import type { Element, Root } from "hast";
import type { ShikiTransformer } from "shiki";

// Add a class + language label to each highlighted <pre> so the client can dress
// it with a header bar and copy button, and so CSS can frame it.
const preMeta: ShikiTransformer = {
  name: "reader:pre-meta",
  pre(node) {
    const props = node.properties ?? (node.properties = {});

    // Shiki may carry its classes under `class` (string) or `className` (array);
    // collect from both, dedupe, and normalise onto `className` so the serialized
    // <pre> ends up with a single, correct class attribute.
    const classes = new Set<string>();
    const collect = (value: unknown) => {
      if (Array.isArray(value)) value.forEach((v) => classes.add(String(v)));
      else if (typeof value === "string") value.split(/\s+/).filter(Boolean).forEach((v) => classes.add(v));
    };
    collect(props.className);
    collect((props as Record<string, unknown>).class);
    delete (props as Record<string, unknown>).class;
    classes.add("code-block");
    props.className = [...classes];

    const lang = this.options.lang;
    if (lang && lang !== "text" && lang !== "plaintext" && lang !== "plain") {
      props["data-lang"] = lang;
    }
  },
};

/** A section heading collected from the rendered note, for the ToC + scroll-spy. */
export type NoteHeading = { id: string; text: string; level: 2 | 3 };

// Thread per-note context through the VFile rather than rebuilding the
// (expensive) processor per render; headings are collected back out the same way.
declare module "vfile" {
  interface DataMap {
    rawBase?: string;
    baseDir?: string;
    rootPath?: string;
    /** Library id the note belongs to, so cross-note links get the right route. */
    library?: string;
    headings?: NoteHeading[];
  }
}

function isAbsoluteUrl(url: string): boolean {
  return (
    /^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(url) ||
    url.startsWith("/") ||
    url.startsWith("#") ||
    url.startsWith("data:") ||
    url.startsWith("mailto:")
  );
}

/** Decode a possibly percent-encoded path segment; leave it alone if malformed. */
function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/**
 * Resolve a repo-relative path (handling ./ and ../) against a base directory,
 * returning decoded segments so callers can match folder/file names before
 * re-encoding for whichever URL they build.
 */
function resolveRepoSegments(baseDir: string, rel: string): string[] {
  const parts = baseDir ? baseDir.split("/") : [];
  for (const seg of rel.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") parts.pop();
    else parts.push(safeDecode(seg));
  }
  return parts;
}

function toRawUrl(rawBase: string, segments: string[]): string {
  return `${rawBase}/${segments.map(encodeURIComponent).join("/")}`;
}

function walk(node: Root | Element, visit: (el: Element) => void): void {
  const children = (node as Root | Element).children ?? [];
  for (const child of children) {
    if ((child as Element).type === "element") {
      visit(child as Element);
      walk(child as Element, visit);
    }
  }
}

/**
 * Rewrite relative references so notes work as a connected library:
 *   - <img src> -> the file base URL (images just work, private repos included)
 *   - <a href> to a sibling *.md note -> the in-app /notes/… route, so links
 *     between notes (e.g. from a master index) navigate inside the reader
 *   - any other relative <a href> -> the file base URL, so nothing 404s
 */
const rehypeRepoAssets: Plugin<[], Root> = () => (tree, file) => {
  const rawBase = file.data.rawBase;
  const baseDir = file.data.baseDir ?? "";
  const rootPath = file.data.rootPath ?? "";
  const library = file.data.library ?? "";

  /** Map resolved repo segments to an app route, or null if not a listed note. */
  const noteRoute = (segments: string[]): string | null => {
    if (!library) return null; // can't build a route without a library
    let rel = segments;
    if (rootPath) {
      const rootSegs = rootPath.split("/");
      if (rootSegs.some((s, i) => rel[i] !== s)) return null; // escapes the notes root
      rel = rel.slice(rootSegs.length);
    }
    if (rel.length !== 1 && rel.length !== 2) return null; // deeper nesting isn't a note
    const fileName = rel[rel.length - 1];
    if (rel.length === 1 && fileName.toLowerCase() === "readme.md") return null;
    const folder = rel.length === 2 ? rel[0] : ROOT_FOLDER;
    const slug = fileName.replace(/\.md$/i, "");
    return `/notes/${encodeURIComponent(library)}/${encodeURIComponent(folder)}/${encodeURIComponent(slug)}`;
  };

  walk(tree, (el) => {
    if (el.tagName === "img") {
      const src = el.properties?.src;
      if (typeof src !== "string" || isAbsoluteUrl(src) || !rawBase) return;
      el.properties!.src = toRawUrl(rawBase, resolveRepoSegments(baseDir, src));
      el.properties!.loading = "lazy";
      return;
    }

    if (el.tagName === "a") {
      const href = el.properties?.href;
      if (typeof href !== "string" || isAbsoluteUrl(href)) return;
      const cut = href.search(/[?#]/);
      const path = cut === -1 ? href : href.slice(0, cut);
      const suffix = cut === -1 ? "" : href.slice(cut);
      if (!path) return; // pure #hash link within the note — leave as-is

      const segments = resolveRepoSegments(baseDir, path);
      if (/\.md$/i.test(path)) {
        const route = noteRoute(segments);
        if (route) {
          el.properties!.href = `${route}${suffix}`;
          return;
        }
      }
      if (rawBase) el.properties!.href = `${toRawUrl(rawBase, segments)}${suffix}`;
    }
  });
};

/**
 * Collect h2/h3 headings (after rehype-slug has assigned ids, before the
 * anchor "#" marks are appended) so the note page can render a table of
 * contents that deep-links to the real rendered anchors.
 */
const rehypeCollectHeadings: Plugin<[], Root> = () => (tree, file) => {
  const headings: NoteHeading[] = [];
  walk(tree, (el) => {
    if (el.tagName !== "h2" && el.tagName !== "h3") return;
    const id = el.properties?.id;
    if (typeof id !== "string" || !id) return;
    const text = textOf(el).trim();
    if (text) headings.push({ id, text, level: el.tagName === "h2" ? 2 : 3 });
  });
  file.data.headings = headings;
};

function textOf(node: Element): string {
  let out = "";
  for (const child of node.children ?? []) {
    if (child.type === "text") out += child.value;
    else if (child.type === "element") out += textOf(child as Element);
  }
  return out;
}

let processorPromise: Promise<Processor> | null = null;

function getProcessor(): Promise<Processor> {
  if (!processorPromise) {
    processorPromise = Promise.resolve(
      unified()
        .use(remarkParse)
        .use(remarkGfm)
        .use(remarkRehype, { allowDangerousHtml: true })
        .use(rehypeRaw)
        .use(rehypeRepoAssets)
        .use(rehypeSlug)
        .use(rehypeCollectHeadings)
        .use(rehypeAutolinkHeadings, {
          behavior: "append",
          properties: {
            className: ["heading-anchor"],
            ariaLabel: "Link to this section",
            tabIndex: -1,
          },
          content: {
            type: "element",
            tagName: "span",
            properties: { "aria-hidden": "true" },
            children: [{ type: "text", value: "#" }],
          },
        })
        .use(rehypeShiki, {
          // Single theme: the code panel is always dark, so rendering a second
          // (light) theme only bloated the inline styles on code-heavy notes.
          theme: "one-dark-pro",
          // Indented blocks and unknown fence languages (ASCII diagrams, plain
          // text) still get the framed code panel instead of a bare <pre>.
          defaultLanguage: "text",
          fallbackLanguage: "text",
          transformers: [preMeta],
        })
        .use(rehypeStringify, { allowDangerousHtml: true }) as unknown as Processor,
    );
  }
  return processorPromise;
}

export type RenderOptions = {
  /** Base for repo files: "/api/files/<library>" or https://raw.githubusercontent.com/owner/repo/branch */
  rawBase?: string;
  /** Repo-relative directory of the note, used to resolve relative images/links. */
  baseDir?: string;
  /** The source's root path, needed to map repo paths back to app routes. */
  rootPath?: string;
  /** Library id the note belongs to, so cross-note links get the right route. */
  library?: string;
};

export type RenderResult = {
  /** Self-contained HTML for the note body. */
  html: string;
  /** The note's h2/h3 sections, in document order, for the table of contents. */
  headings: NoteHeading[];
};

/** Render markdown to HTML and collect its section headings. */
export async function renderMarkdown(markdown: string, options: RenderOptions = {}): Promise<RenderResult> {
  const processor = await getProcessor();
  const file = await processor.process({
    value: markdown,
    data: {
      rawBase: options.rawBase,
      baseDir: options.baseDir,
      rootPath: options.rootPath,
      library: options.library,
    },
  });
  return { html: String(file), headings: file.data.headings ?? [] };
}
