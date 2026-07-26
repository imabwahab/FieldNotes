import { getConfig } from "@/lib/config";
import { getNote } from "@/lib/notes";

/**
 * The note as plain markdown.
 *
 * Backs the "Copy as Markdown" button, which fetches this on click rather than
 * the page shipping a second copy of every note inside its HTML. A long guide
 * is tens of kilobytes; every reader would pay that whether or not they ever
 * pressed the button.
 *
 * It doubles as a shareable raw URL — append /raw to any note's address to
 * curl it, pipe it, or hand it to an LLM.
 *
 * `getNote` strips the frontmatter and the leading H1 (the page renders the
 * title in its own header), so the H1 is put back here: what you copy should
 * stand on its own as a document.
 */

type Params = { library: string; folder: string; note: string };

function text(body: string, status: number): Response {
  return new Response(body, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

export async function GET(_request: Request, { params }: { params: Promise<Params> }): Promise<Response> {
  const cfg = getConfig();
  if (!cfg.ok) return text(`Reader is not configured: missing ${cfg.missing.join(", ")}.\n`, 503);

  const { library, folder, note } = await params;
  const loaded = await getNote(library, folder, note);
  if (!loaded) return text("Note not found.\n", 404);

  const markdown = `# ${loaded.meta.title}\n\n${loaded.markdown.replace(/^\s+/, "").trimEnd()}\n`;

  // A note filename may hold non-ASCII; that can't ride in a bare `filename=`,
  // so send an ASCII-safe name alongside the RFC 5987 encoded one.
  const asciiName = loaded.meta.fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "");
  const encodedName = encodeURIComponent(loaded.meta.fileName);

  return new Response(markdown, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `inline; filename="${asciiName}"; filename*=UTF-8''${encodedName}`,
    },
  });
}
