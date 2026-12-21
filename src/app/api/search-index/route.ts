import { NextResponse } from "next/server";
import { getConfig } from "@/lib/config";
import { getSearchIndex } from "@/lib/notes";
import { GitHubError } from "@/lib/github/api";

/**
 * The ⌘K palette's index: every note's title + section headings, as one JSON
 * payload. Fetched lazily the first time the palette opens. The underlying
 * file fetches share the pages' Next fetch cache; the route result itself is
 * cached and re-checked every 5 minutes.
 */
export const revalidate = 300;

export async function GET() {
  try {
    return NextResponse.json(await getSearchIndex());
  } catch (e) {
    const message = e instanceof GitHubError ? e.message : "Could not build the search index.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
