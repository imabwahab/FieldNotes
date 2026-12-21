import { getConfig, sourceById } from "@/lib/config";
import { GitHubError, getRepoFileResponse } from "@/lib/github/api";
import { isSafeRepoPath } from "@/lib/repo-paths";

/**
 * Serves files committed to a notes repo (images, PDFs…) through the app's own
 * GitHub credentials.
 *
 * Notes reference images by relative path. For a private repo the browser
 * can't load those from raw.githubusercontent.com (it has no credentials), so
 * the markdown renderer points them here instead. The route sits behind the
 * password gate like every other page.
 *
 * Files are the user's own, but they're served from this origin, so anything
 * that could run script (SVG, HTML) is sandboxed by a strict CSP and every
 * response is nosniff.
 */

const TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  svg: "image/svg+xml",
  ico: "image/x-icon",
  bmp: "image/bmp",
  pdf: "application/pdf",
  txt: "text/plain; charset=utf-8",
  md: "text/plain; charset=utf-8",
  csv: "text/plain; charset=utf-8",
  json: "text/plain; charset=utf-8",
  mp4: "video/mp4",
  webm: "video/webm",
  mp3: "audio/mpeg",
};

type Params = { library: string; path: string[] };

function plain(body: string, status: number): Response {
  return new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

export async function GET(_req: Request, { params }: { params: Promise<Params> }): Promise<Response> {
  const cfg = getConfig();
  if (!cfg.ok) return plain("Not configured.\n", 503);

  const { library, path } = await params;
  const source = sourceById(cfg.config, decodeURIComponent(library));
  // Next hands catch-all segments over still percent-encoded.
  const segments = path.map((s) => {
    try {
      return decodeURIComponent(s);
    } catch {
      return "";
    }
  });
  if (!source || !isSafeRepoPath(segments)) return plain("Not found.\n", 404);

  let upstream: Response | null;
  try {
    upstream = await getRepoFileResponse(source, segments.join("/"));
  } catch (e) {
    const status = e instanceof GitHubError ? e.status : 502;
    return plain("Couldn't load this file from GitHub.\n", status >= 500 ? 502 : status);
  }
  if (!upstream) return plain("Not found.\n", 404);

  const fileName = segments[segments.length - 1];
  const ext = fileName.includes(".") ? fileName.split(".").pop()!.toLowerCase() : "";
  const type = TYPES[ext];
  const asciiName = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "");

  const headers = new Headers({
    "Content-Type": type ?? "application/octet-stream",
    // Unknown types download instead of rendering in the page's origin.
    "Content-Disposition": `${type ? "inline" : "attachment"}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    "X-Content-Type-Options": "nosniff",
    // Private: it came through the password gate, so no shared caches. A short
    // max-age keeps images snappy while a re-committed image still shows up soon.
    "Cache-Control": "private, max-age=300",
  });
  // Chrome won't open its PDF viewer in a sandboxed document; a PDF can't run
  // script in this origin anyway. Everything else (SVG especially) is sandboxed.
  if (ext !== "pdf") {
    headers.set(
      "Content-Security-Policy",
      "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; media-src 'self'; sandbox",
    );
  }
  const length = upstream.headers.get("content-length");
  if (length) headers.set("Content-Length", length);

  return new Response(upstream.body, { status: 200, headers });
}
