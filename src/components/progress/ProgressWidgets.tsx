"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LuCheck } from "react-icons/lu";
import { accentVars } from "@/lib/accents";
import type { SearchEntry } from "@/lib/notes/types";
import { loadSearchIndex } from "@/lib/search/client-index";
import {
  readProgress,
  subscribeProgress,
  type NoteProgressEntry,
  type ProgressMap,
} from "@/lib/progress/store";

/**
 * Small client widgets that decorate the server-rendered browse pages with
 * device-local reading progress. Each renders nothing until mounted (progress
 * lives in localStorage, so the server can't know it — this avoids hydration
 * mismatches), then stays in sync via the progress store's change events.
 */

function useProgressMap(): ProgressMap | null {
  const [map, setMap] = useState<ProgressMap | null>(null);
  useEffect(() => {
    const sync = () => setMap(readProgress());
    sync();
    return subscribeProgress(sync);
  }, []);
  return map; // null until mounted
}

/**
 * A note row's read state: a horizontal accent wash that extends as far as
 * you've read (waterline at its edge, same language as the topic cards), plus
 * a ✓ / % indicator at the row's end.
 */
export function NoteReadState({
  library,
  folder,
  slug,
}: {
  library: string;
  folder: string;
  slug: string;
}) {
  const map = useProgressMap();
  const entry = map?.[`${library}/${folder}/${slug}`];
  const pct = entry?.done ? 1 : (entry?.pct ?? 0);

  return (
    <>
      {pct >= 0.03 ? (
        <span
          className={`row-fill${entry?.done ? " is-done" : ""}`}
          aria-hidden="true"
          style={{ width: `${Math.round(pct * 100)}%` }}
        />
      ) : null}
      {entry?.done ? (
        <span className="read-state is-done" title="Finished">
          <LuCheck size={12} aria-hidden />
          <span className="sr-only">Finished</span>
        </span>
      ) : entry && entry.pct >= 0.03 ? (
        <span className="read-state is-partial" title={`Read to ${Math.round(entry.pct * 100)}%`}>
          {Math.round(entry.pct * 100)}%
        </span>
      ) : (
        // Unread (or not mounted yet) — a quiet placeholder keeps rows aligned.
        <span className="read-state" aria-hidden="true" />
      )}
    </>
  );
}

/**
 * A topic card's progress: a thin accent bar along the card's foot, sized to
 * the fraction read, plus a small readout.
 */
export function FolderProgress({
  library,
  name,
  count,
}: {
  library: string;
  name: string;
  count: number;
}) {
  const map = useProgressMap();
  if (!map || count === 0) return null;

  const read = Object.values(map).filter((e) => e.library === library && e.folder === name && e.done).length;
  if (read === 0) return null;

  const pct = Math.min(100, (read / count) * 100);
  return (
    <>
      <span className="card-fill" aria-hidden="true">
        <span className="card-fill__bar" style={{ width: `${pct}%` }} />
      </span>
      <span className="card-readout">
        {read === count ? "All read" : `${read} of ${count} read`}
      </span>
    </>
  );
}

/**
 * The dashboard's stats header: "12 of 88 read · 3 in progress · ~21 h left"
 * plus one overall progress bar. Note counts and reading minutes come from the
 * search index (which already carries per-note minutes); read state comes from
 * the device-local progress store. Hidden until you've actually started —
 * before that, the tagline's plain note count says everything worth saying.
 */
export function LibraryStats() {
  const map = useProgressMap();
  const [index, setIndex] = useState<SearchEntry[] | null>(null);

  useEffect(() => {
    loadSearchIndex().then(setIndex, () => {
      /* stats are a nicety — stay hidden if the index can't load */
    });
  }, []);

  if (!map || !index || index.length === 0) return null;

  let read = 0;
  let inProgress = 0;
  let minutesLeft = 0;
  for (const e of index) {
    const p = map[`${e.library}/${e.folder}/${e.slug}`];
    if (p?.done) {
      read += 1;
    } else if (p && p.pct >= 0.03) {
      inProgress += 1;
      minutesLeft += e.minutes * (1 - p.pct);
    } else {
      minutesLeft += e.minutes;
    }
  }
  if (read === 0 && inProgress === 0) return null;

  const hours = minutesLeft / 60;
  const leftLabel =
    hours >= 1.5
      ? `~${Math.round(hours)} h of reading left`
      : `~${Math.max(1, Math.round(minutesLeft))} min of reading left`;

  return (
    <div className="library-stats">
      <div className="library-stats__track" aria-hidden="true">
        <span
          className="library-stats__fill"
          style={{ width: `${Math.min(100, (read / index.length) * 100)}%` }}
        />
      </div>
      <p className="library-stats__line">
        <strong>{read}</strong> of {index.length} read
        {inProgress > 0 ? (
          <>
            {" · "}
            {inProgress} in progress
          </>
        ) : null}
        {" · "}
        {leftLabel}
      </p>
    </div>
  );
}

/** The landing page's "pick up where you left off" strip. */
export function ContinueLearning() {
  const map = useProgressMap();
  if (!map) return null;

  const recent = Object.values(map)
    .filter((e) => !e.done)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 3);
  if (recent.length === 0) return null;

  return (
    <section className="continue">
      <h2 className="section-label">Continue learning</h2>
      <div className="continue__grid">
        {recent.map((entry) => (
          <ContinueCard key={`${entry.library}/${entry.folder}/${entry.slug}`} entry={entry} />
        ))}
      </div>
    </section>
  );
}

function ContinueCard({ entry }: { entry: NoteProgressEntry }) {
  const pct = Math.round(entry.pct * 100);
  const minutesLeft = Math.max(1, Math.round(entry.minutes * (1 - entry.pct)));
  return (
    <Link
      className="continue-card"
      style={accentVars(entry.folder)}
      href={`/notes/${encodeURIComponent(entry.library)}/${encodeURIComponent(
        entry.folder,
      )}/${encodeURIComponent(entry.slug)}`}
      prefetch={false}
    >
      {/* Same progress bar as the topic cards, along the card's foot. */}
      <span className="card-fill" aria-hidden="true">
        <span className="card-fill__bar" style={{ width: `${Math.max(pct, 3)}%` }} />
      </span>
      <span className="continue-card__topic">{entry.folder}</span>
      <span className="continue-card__title">{entry.title}</span>
      <span className="continue-card__label">
        {pct > 0 ? `${pct}% · ` : ""}~{minutesLeft} min left
      </span>
    </Link>
  );
}
