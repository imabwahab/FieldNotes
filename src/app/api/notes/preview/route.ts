import { NextResponse } from "next/server";
import matter from "gray-matter";
import { getConfig, sourceById } from "@/lib/config";
import { renderMarkdown } from "@/lib/markdown";
import { rejectUnlessWriter } from "@/lib/writes/access";
import { MAX_NOTE_BYTES, notePath, utf8Bytes } from "@/lib/repo-paths";

/**
 * Render unsaved markdown for the editor's Preview tab, through the same
 * pipeline as the reading page (highlighting, note links, repo images).
 *
 * POST { library, folder, fileName, content } -> { html }
 */

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const cfg = getConfig();
  if (!cfg.ok) return NextResponse.json({ error: "Reader is not configured." }, { status: 503 });
  const rejected = await rejectUnlessWriter(req, cfg.config);
  if (rejected) return rejected;

  let body: { library?: unknown; folder?: unknown; fileName?: unknown; content?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Malformed request." }, { status: 400 });
  }
  if (typeof body.content !== "string" || utf8Bytes(body.content) > MAX_NOTE_BYTES) {
    return NextResponse.json({ error: "Nothing to preview." }, { status: 400 });
  }

  const source = typeof body.library === "string" ? sourceById(cfg.config, body.library) : undefined;
  const folder = typeof body.folder === "string" ? body.folder : "";
  const fileName = typeof body.fileName === "string" ? body.fileName : "";
  const baseDir = source && folder ? notePath(source.rootPath, folder, fileName).split("/").slice(0, -1).join("/") : "";

  let markdown = body.content;
  try {
    markdown = matter(body.content).content;
  } catch {
    /* malformed frontmatter: preview the raw text */
  }

  const { html } = await renderMarkdown(markdown, {
    rawBase: source ? `/api/files/${encodeURIComponent(source.id)}` : undefined,
    baseDir,
    rootPath: source?.rootPath ?? "",
    library: source?.id,
  });
  return NextResponse.json({ html });
}
