/**
 * Keeps the device-local progress (localStorage) in sync with the durable KV
 * backend behind /api/progress.
 *
 *   on load   — pull the server map, merge it into local, then push once so any
 *               local-only entries reach the server
 *   on change — a debounced push of the local map (server merges + returns truth)
 *   on unload — a keepalive flush so the last edits aren't lost
 *
 * All of it is best-effort: any network failure is swallowed and the app keeps
 * working on localStorage alone. If the backend reports it isn't configured,
 * syncing quietly switches off for the session.
 */

import {
  hydrateProgress,
  mergeProgressMaps,
  onProgressMutation,
  readProgress,
  type ProgressMap,
} from "@/lib/progress/store";

const ENDPOINT = "/api/progress";
const DEBOUNCE_MS = 1500;

let enabled = true;
let started = false;
let timer: ReturnType<typeof setTimeout> | undefined;

type SyncResponse = { configured?: boolean; progress?: ProgressMap };

/** Fold a server map into local storage without triggering another push. */
function reconcile(remote: ProgressMap | undefined): void {
  if (!remote) return;
  hydrateProgress(mergeProgressMaps(readProgress(), remote));
}

async function pull(): Promise<void> {
  try {
    const res = await fetch(ENDPOINT, { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as SyncResponse;
    if (data.configured === false) {
      enabled = false;
      return;
    }
    reconcile(data.progress);
    push(); // upload any entries the server hasn't seen yet
  } catch {
    /* best-effort */
  }
}

async function push(): Promise<void> {
  if (!enabled) return;
  try {
    const res = await fetch(ENDPOINT, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(readProgress()),
    });
    if (!res.ok) return;
    const data = (await res.json()) as SyncResponse;
    if (data.configured === false) {
      enabled = false;
      return;
    }
    reconcile(data.progress);
  } catch {
    /* best-effort */
  }
}

function schedulePush(): void {
  if (!enabled) return;
  clearTimeout(timer);
  timer = setTimeout(push, DEBOUNCE_MS);
}

/** Fire-and-forget flush that survives the page unloading. */
function flush(): void {
  if (!enabled) return;
  try {
    fetch(ENDPOINT, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(readProgress()),
      keepalive: true,
    });
  } catch {
    /* best-effort */
  }
}

/** Start syncing. Idempotent; returns a cleanup function. */
export function startProgressSync(): () => void {
  if (started || typeof window === "undefined") return () => {};
  started = true;
  const unsub = onProgressMutation(schedulePush);
  window.addEventListener("pagehide", flush);
  pull();
  return () => {
    started = false;
    unsub();
    window.removeEventListener("pagehide", flush);
    clearTimeout(timer);
  };
}
