import { NextResponse } from "next/server";
import { searchNoteText } from "@/lib/notes";
import { GitHubError } from "@/lib/github/api";

/**
 * Full-text search over every note: GET /api/search?q=terms. The ⌘K palette
 * calls this (debounced) alongside its instant title/heading matches.
 */

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").slice(0, 200);
  try {
    return NextResponse.json(await searchNoteText(q));
  } catch (e) {
    const message = e instanceof GitHubError ? e.message : "Search failed.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
