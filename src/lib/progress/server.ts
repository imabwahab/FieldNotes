/**
 * The synced progress document in Upstash, read and written whole. Shared by
 * the progress API and the rename route. Server-only.
 */

import { kvConfigured, kvGet, kvSet } from "@/lib/progress/kv";
import type { ProgressMap } from "@/lib/progress/store";

export { kvConfigured };

/** One document per space; every device on the same deployment shares it. */
function storageKey(): string {
  const namespace = (process.env.PROGRESS_NAMESPACE ?? "").trim() || "default";
  return `reader:progress:${namespace}`;
}

function parse(raw: string | null): ProgressMap {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as ProgressMap) : {};
  } catch {
    return {};
  }
}

export async function readServerProgress(): Promise<ProgressMap> {
  return parse(await kvGet(storageKey()));
}

export async function writeServerProgress(map: ProgressMap): Promise<void> {
  await kvSet(storageKey(), JSON.stringify(map));
}
