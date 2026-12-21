/**
 * Re-key reading progress after a topic or note is renamed, so finished ticks
 * and "continue learning" follow the note to its new address. Pure: used on
 * the server (the synced copy) and in the browser (localStorage).
 */

import { mergeProgressMaps, noteKey, type ProgressMap } from "@/lib/progress/store";

export type ProgressRename = {
  library: string;
  fromFolder: string;
  toFolder: string;
  /** Set both to rename one note; leave both out to move a whole topic. */
  fromSlug?: string;
  toSlug?: string;
};

export function renameInProgress(map: ProgressMap, r: ProgressRename): ProgressMap {
  const kept: ProgressMap = {};
  const moved: ProgressMap = {};
  for (const [key, entry] of Object.entries(map)) {
    const matches =
      entry.library === r.library &&
      entry.folder === r.fromFolder &&
      (r.fromSlug === undefined || entry.slug === r.fromSlug);
    if (!matches) {
      kept[key] = entry;
      continue;
    }
    const slug = r.fromSlug !== undefined && r.toSlug !== undefined ? r.toSlug : entry.slug;
    moved[noteKey(r.library, r.toFolder, slug)] = { ...entry, folder: r.toFolder, slug };
  }
  // If the new address already had progress, keep the furthest of the two.
  return mergeProgressMaps(kept, moved);
}
