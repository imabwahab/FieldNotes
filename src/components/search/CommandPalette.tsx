"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LuSearch, LuFileText, LuHash, LuLoaderCircle, LuTextSearch } from "react-icons/lu";
import type { SearchEntry, TextSearchResult } from "@/lib/notes/types";
import { loadSearchIndex } from "@/lib/search/client-index";
import { readProgress } from "@/lib/progress/store";

/** Anything (the header button, a future shortcut) can open the palette with this event. */
export const OPEN_SEARCH_EVENT = "reader:open-search";

/**
 * The ⌘K search palette — the fastest way into every note. Titles, topics and
 * section headings match instantly (from /api/search-index, cached for the
 * session); matches inside note text follow a moment later from /api/search. With an empty query it offers the notes you touched most
 * recently, so "get back to what I was learning" is two keystrokes.
 */

type Result = {
  href: string;
  kind: "note" | "heading" | "recent" | "text";
  primary: string;
  secondary: string;
};

function noteHref(library: string, folder: string, slug: string, hash = ""): string {
  return `/notes/${encodeURIComponent(library)}/${encodeURIComponent(folder)}/${encodeURIComponent(
    slug,
  )}${hash}`;
}

/** All query terms must appear in the haystack (case-insensitive AND search). */
function matches(haystack: string, terms: string[]): boolean {
  return terms.every((t) => haystack.includes(t));
}

function buildResults(entries: SearchEntry[], query: string): Result[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const terms = q.split(/\s+/);

  // Pass 1 — whole notes, matched on title + topic + library + slug.
  const notes: Array<Result & { score: number }> = [];
  for (const e of entries) {
    const title = e.title.toLowerCase();
    const hay = `${title} ${e.folder.toLowerCase()} ${e.libraryLabel.toLowerCase()} ${e.slug.toLowerCase()}`;
    if (!matches(hay, terms)) continue;
    const score = title.startsWith(q) ? 0 : title.includes(q) ? 1 : 2;
    notes.push({
      href: noteHref(e.library, e.folder, e.slug),
      kind: "note",
      primary: e.title,
      secondary: `${e.libraryLabel} · ${e.folder} · ${e.minutes} min`,
      score,
    });
  }
  notes.sort((a, b) => a.score - b.score);

  // Pass 2 — section headings, deep-linking straight to the anchor.
  const headings: Result[] = [];
  for (const e of entries) {
    let perNote = 0;
    for (const h of e.headings) {
      if (perNote >= 2 || headings.length >= 6) break;
      if (!matches(h.text.toLowerCase(), terms)) continue;
      perNote += 1;
      headings.push({
        href: noteHref(e.library, e.folder, e.slug, `#${h.id}`),
        kind: "heading",
        primary: h.text,
        secondary: `${e.title} · ${e.folder}`,
      });
    }
    if (headings.length >= 6) break;
  }

  return [...notes.slice(0, 8), ...headings];
}

function recentResults(): Result[] {
  return Object.values(readProgress())
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 5)
    .map((e) => ({
      href: noteHref(e.library, e.folder, e.slug),
      kind: "recent" as const,
      primary: e.title,
      secondary: `${e.folder} · ${e.done ? "finished" : `${Math.round(e.pct * 100)}%`}`,
    }));
}

export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [sel, setSel] = useState(0);
  const [entries, setEntries] = useState<SearchEntry[] | null>(null);
  const [error, setError] = useState(false);
  const [textHits, setTextHits] = useState<{ q: string; results: TextSearchResult[] } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Global open/close wiring: ⌘K / Ctrl+K, "/" outside inputs, header event.
  useEffect(() => {
    const isEditable = (t: EventTarget | null) =>
      t instanceof HTMLElement &&
      (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);

    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !isEditable(e.target)) {
        e.preventDefault();
        setOpen(true);
      }
    };
    const onOpenEvent = () => setOpen(true);

    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_SEARCH_EVENT, onOpenEvent);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_SEARCH_EVENT, onOpenEvent);
    };
  }, []);

  // On open: load the index (once per session), focus, and lock page scroll.
  useEffect(() => {
    if (!open) return;
    setError(false);
    loadSearchIndex().then(setEntries, () => setError(true));
    inputRef.current?.focus();
    inputRef.current?.select();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  // Full-text matches: debounced, and a stale response never overwrites a newer query.
  useEffect(() => {
    const q = query.trim();
    if (!open || q.length < 2) {
      setTextHits(null);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal })
        .then((res) => (res.ok ? (res.json() as Promise<TextSearchResult[]>) : []))
        .then((results) => setTextHits({ q, results }))
        .catch(() => {
          /* aborted or offline: title matches still work */
        });
    }, 220);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query, open]);

  const results = useMemo(() => {
    if (!query.trim()) return open ? recentResults() : [];
    const quick = buildResults(entries ?? [], query);
    if (textHits?.q !== query.trim()) return quick;
    // Skip notes already listed by title; a heading hit doesn't count, the text match may add more.
    const listed = new Set(quick.filter((r) => r.kind === "note").map((r) => r.href));
    const text: Result[] = textHits.results
      .filter((t) => !listed.has(noteHref(t.library, t.folder, t.slug)))
      .slice(0, 6)
      .map((t) => ({
        href: noteHref(t.library, t.folder, t.slug, t.headingId ? `#${t.headingId}` : ""),
        kind: "text",
        primary: t.title,
        secondary: t.snippet,
      }));
    return [...quick, ...text];
  }, [entries, query, open, textHits]);

  // Keep the selection on the list.
  useEffect(() => setSel(0), [query, open]);
  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-index="${sel}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [sel]);

  if (!open) return null;

  const close = () => setOpen(false);
  const go = (href: string) => {
    close();
    router.push(href);
  };

  const onInputKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSel((s) => Math.min(s + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSel((s) => Math.max(s - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (results[sel]) go(results[sel].href);
    } else if (e.key === "Escape") {
      e.preventDefault();
      close();
    }
  };

  const hasQuery = query.trim().length > 0;

  return (
    <div
      className="palette-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="palette" role="dialog" aria-modal="true" aria-label="Search notes">
        <div className="palette__input-row">
          <LuSearch size={17} aria-hidden className="palette__glass" />
          <input
            ref={inputRef}
            className="palette__input"
            type="text"
            value={query}
            placeholder="Search notes and sections…"
            spellCheck={false}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onInputKey}
          />
          <kbd className="palette__esc">esc</kbd>
        </div>

        <div className="palette__results" ref={listRef}>
          {error ? (
            <p className="palette__status">Couldn&rsquo;t load the search index. Close and try again.</p>
          ) : hasQuery && !entries ? (
            <p className="palette__status">
              <LuLoaderCircle size={15} aria-hidden className="palette__spinner" /> Loading index…
            </p>
          ) : results.length === 0 ? (
            <p className="palette__status">
              {hasQuery ? "No matches." : "Type to search all notes — titles, sections and full text."}
            </p>
          ) : (
            <>
              {!hasQuery ? <p className="palette__group-label">Recent</p> : null}
              {results.map((r, i) => (
                <Fragment key={`${r.href}-${i}`}>
                {r.kind === "text" && results[i - 1]?.kind !== "text" ? (
                  <p className="palette__group-label">In note text</p>
                ) : null}
                <button
                  type="button"
                  data-index={i}
                  className={`palette__result${i === sel ? " is-selected" : ""}`}
                  onMouseEnter={() => setSel(i)}
                  onClick={() => go(r.href)}
                >
                  {r.kind === "heading" ? (
                    <LuHash size={15} aria-hidden className="palette__icon" />
                  ) : r.kind === "text" ? (
                    <LuTextSearch size={15} aria-hidden className="palette__icon" />
                  ) : (
                    <LuFileText size={15} aria-hidden className="palette__icon" />
                  )}
                  <span className="palette__text">
                    <span className="palette__primary">{r.primary}</span>
                    <span className={`palette__secondary${r.kind === "text" ? " palette__snippet" : ""}`}>
                      {r.secondary}
                    </span>
                  </span>
                </button>
                </Fragment>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
