/**
 * Client-side loader for /api/search-index, shared by the ⌘K palette and the
 * dashboard stats. Fetched once per session and cached; a failed fetch clears
 * the cache so the next open can retry.
 */

import type { SearchEntry } from "@/lib/notes/types";

let indexPromise: Promise<SearchEntry[]> | null = null;

export function loadSearchIndex(): Promise<SearchEntry[]> {
  if (!indexPromise) {
    indexPromise = fetch("/api/search-index").then(async (res) => {
      if (!res.ok) throw new Error(`Search index failed (${res.status})`);
      return (await res.json()) as SearchEntry[];
    });
    indexPromise.catch(() => {
      indexPromise = null;
    });
  }
  return indexPromise;
}
