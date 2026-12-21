/**
 * Reading progress, kept entirely on this device in localStorage.
 *
 * The app itself stays read-only — the repo is never written to, there are no
 * accounts and no database. What *is* worth remembering is personal: how far
 * you got in each note, and what you finished. One key holds a map of
 * "library/folder/slug" -> entry; every write dispatches a custom event so all
 * the widgets on a page (folder cards, read ticks, continue-learning strip)
 * stay in sync, and the native "storage" event keeps other tabs honest too.
 *
 * Client-side only: every function is a no-op / empty read on the server.
 */

export type NoteProgressEntry = {
  /** Source id the note belongs to (the "library"). */
  library: string;
  folder: string;
  slug: string;
  /** Denormalised so the landing page can render links without refetching. */
  title: string;
  minutes: number;
  /** Furthest scroll position reached, 0..1. */
  pct: number;
  done: boolean;
  /** Epoch ms of the last visit/update. */
  updatedAt: number;
};

export type ProgressMap = Record<string, NoteProgressEntry>;

const KEY = "reader:v2:progress";
const LEGACY_KEY = "reader:v1:progress";
const CHANGE_EVENT = "reader:progress-changed";

export function noteKey(library: string, folder: string, slug: string): string {
  return `${library}/${folder}/${slug}`;
}

/**
 * Merge two entries for the same note. Progress is forward-only, so `pct` takes
 * the furthest either device reached; `done` follows the most recent explicit
 * action (so un-marking on a newer device wins). Pure — safe on the server too.
 */
function mergeEntry(a: NoteProgressEntry, b: NoteProgressEntry): NoteProgressEntry {
  const newer = a.updatedAt >= b.updatedAt ? a : b;
  return {
    ...newer,
    pct: Math.max(a.pct, b.pct),
    done: newer.done,
    updatedAt: Math.max(a.updatedAt, b.updatedAt),
  };
}

/** Union-merge two progress maps note-by-note. Used to reconcile local ⇄ remote. */
export function mergeProgressMaps(a: ProgressMap, b: ProgressMap): ProgressMap {
  const out: ProgressMap = { ...a };
  for (const [key, entry] of Object.entries(b)) {
    const existing = out[key];
    out[key] = existing ? mergeEntry(existing, entry) : entry;
  }
  return out;
}

/**
 * The default library id, published by the root layout onto <html> so this
 * client-only module can migrate pre-library progress into the right library.
 */
function defaultLibrary(): string {
  if (typeof document === "undefined") return "";
  return document.documentElement.dataset.defaultLibrary ?? "";
}

/**
 * One-time migration of v1 progress (keyed "folder/slug", no library) into v2
 * (keyed "library/folder/slug"), assigning everything to the default library.
 * Runs only while v2 is absent; the original v1 blob is left untouched as a
 * backup. Returns the migrated map, or null if there was nothing to migrate.
 */
function migrateLegacy(): ProgressMap | null {
  try {
    const raw = window.localStorage.getItem(LEGACY_KEY);
    if (!raw) return null;
    const old = JSON.parse(raw) as Record<string, Partial<NoteProgressEntry>>;
    const library = defaultLibrary() || "library";
    const migrated: ProgressMap = {};
    for (const entry of Object.values(old)) {
      if (!entry || typeof entry !== "object" || !entry.folder || !entry.slug) continue;
      migrated[noteKey(library, entry.folder, entry.slug)] = {
        library,
        folder: entry.folder,
        slug: entry.slug,
        title: entry.title ?? entry.slug,
        minutes: entry.minutes ?? 1,
        pct: entry.pct ?? 0,
        done: entry.done ?? false,
        updatedAt: entry.updatedAt ?? Date.now(),
      };
    }
    window.localStorage.setItem(KEY, JSON.stringify(migrated));
    return migrated;
  } catch {
    return null;
  }
}

export function readProgress(): ProgressMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      return parsed && typeof parsed === "object" ? (parsed as ProgressMap) : {};
    }
    // No v2 yet — attempt a one-time migration from the pre-library format.
    return migrateLegacy() ?? {};
  } catch {
    return {};
  }
}

export function getEntry(library: string, folder: string, slug: string): NoteProgressEntry | null {
  return readProgress()[noteKey(library, folder, slug)] ?? null;
}

/** Notified after a LOCAL mutation (not remote hydration), so sync can push. */
let mutationListener: (() => void) | null = null;

/** Register a callback fired after each local save; returns an unsubscribe. */
export function onProgressMutation(cb: () => void): () => void {
  mutationListener = cb;
  return () => {
    if (mutationListener === cb) mutationListener = null;
  };
}

function persist(map: ProgressMap): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(map));
  } catch {
    /* storage full or unavailable — progress is a nicety, never an error */
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** A local mutation: persist, notify widgets, and let the sync layer push. */
function write(map: ProgressMap): void {
  persist(map);
  mutationListener?.();
}

/**
 * Apply a map fetched from the server: persist and notify widgets, but DON'T
 * signal a mutation — remote hydration must not trigger another push (no loops).
 */
export function hydrateProgress(map: ProgressMap): void {
  if (typeof window === "undefined") return;
  persist(map);
}

/** The identity of a note, as the widgets know it. */
type NoteId = Pick<NoteProgressEntry, "library" | "folder" | "slug" | "title" | "minutes">;

/** Merge an update for one note into the stored map. */
export function saveEntry(
  update: NoteId & Partial<Pick<NoteProgressEntry, "pct" | "done">>,
): NoteProgressEntry {
  const map = readProgress();
  const key = noteKey(update.library, update.folder, update.slug);
  const prev = map[key];
  const entry: NoteProgressEntry = {
    library: update.library,
    folder: update.folder,
    slug: update.slug,
    title: update.title,
    minutes: update.minutes,
    // Progress only ever moves forward; rereading the intro never "loses" it.
    pct: Math.max(prev?.pct ?? 0, update.pct ?? 0),
    done: update.done ?? prev?.done ?? false,
    updatedAt: Date.now(),
  };
  map[key] = entry;
  write(map);
  return entry;
}

/** Flip a note between finished / not finished (the explicit toggle). */
export function setDone(note: NoteId, done: boolean): NoteProgressEntry {
  const map = readProgress();
  const key = noteKey(note.library, note.folder, note.slug);
  const prev = map[key];
  const entry: NoteProgressEntry = {
    ...note,
    pct: done ? 1 : (prev?.pct ?? 0),
    done,
    updatedAt: Date.now(),
  };
  map[key] = entry;
  write(map);
  return entry;
}

/**
 * Subscribe to progress changes (this tab via the custom event, other tabs via
 * the storage event). Returns an unsubscribe function; call from useEffect.
 */
export function subscribeProgress(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === KEY) listener();
  };
  window.addEventListener(CHANGE_EVENT, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, listener);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * Move this device's progress after a rename (see progress/rename.ts). Counts
 * as a local mutation, so sync pushes the new keys.
 */
export function moveProgress(apply: (map: ProgressMap) => ProgressMap): void {
  if (typeof window === "undefined") return;
  write(apply(readProgress()));
}
