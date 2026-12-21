"use client";

import { useEffect, useRef, useState } from "react";
import { LuCheck, LuCircleCheckBig, LuCornerRightDown, LuX } from "react-icons/lu";
import { getEntry, saveEntry, setDone, subscribeProgress } from "@/lib/progress/store";

export type NoteRef = { library: string; folder: string; slug: string; title: string; minutes: number };

/**
 * The study side of the note page, all device-local:
 *   - records the visit and tracks how far down the page you've been
 *   - paints the thin accent progress bar fixed under the site header
 *   - offers a "resume where you left off" chip on a partially-read note
 * Scroll math runs on rAF and writes to the DOM directly; localStorage is only
 * touched every couple of seconds (and on leave), so reading stays smooth.
 */
export function NoteProgress({ note }: { note: NoteRef }) {
  const barRef = useRef<HTMLDivElement>(null);
  const [resumePct, setResumePct] = useState<number | null>(null);

  useEffect(() => {
    const prev = getEntry(note.library, note.folder, note.slug);
    if (prev && !prev.done && prev.pct > 0.05 && prev.pct < 0.95) setResumePct(prev.pct);
    saveEntry(note); // record the visit (keeps any earlier progress)

    let maxPct = prev?.pct ?? 0;
    let savedPct = maxPct;
    let lastSave = Date.now();
    // Auto-finish fires at most once per visit, and never on an already-done
    // note — so explicitly un-marking a note doesn't instantly re-mark it.
    let autoFired = prev?.done ?? false;
    let ticking = false;

    const docPct = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      if (scrollable <= 0) return 1;
      return Math.min(1, Math.max(0, window.scrollY / scrollable));
    };

    const persistPct = () => {
      savedPct = maxPct;
      lastSave = Date.now();
      saveEntry({ ...note, pct: maxPct }); // `done` untouched — merged from the store
    };

    const update = () => {
      ticking = false;
      const pct = docPct();
      if (barRef.current) barRef.current.style.transform = `scaleX(${pct})`;
      if (pct > maxPct) maxPct = pct;
      if (!autoFired && maxPct >= 0.98) {
        autoFired = true;
        savedPct = maxPct;
        lastSave = Date.now();
        saveEntry({ ...note, pct: 1, done: true }); // reached the end — finished
      } else if (maxPct - savedPct >= 0.02 && Date.now() - lastSave > 2000) {
        persistPct();
      }
    };
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    };
    const onLeave = () => {
      if (maxPct > savedPct) persistPct();
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    window.addEventListener("pagehide", onLeave);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("pagehide", onLeave);
      onLeave();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note.library, note.folder, note.slug]);

  const resume = () => {
    if (resumePct === null) return;
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    window.scrollTo({ top: resumePct * scrollable, behavior: "smooth" });
    setResumePct(null);
  };

  return (
    <>
      <div className="read-progress" aria-hidden="true">
        <div ref={barRef} className="read-progress__bar" />
      </div>
      {resumePct !== null ? (
        <div className="resume-chip">
          <button type="button" className="resume-chip__go" onClick={resume}>
            <LuCornerRightDown size={14} aria-hidden />
            Resume where you left off · {Math.round(resumePct * 100)}%
          </button>
          <button
            type="button"
            className="resume-chip__dismiss"
            aria-label="Dismiss"
            onClick={() => setResumePct(null)}
          >
            <LuX size={14} aria-hidden />
          </button>
        </div>
      ) : null}
    </>
  );
}

/** The explicit finish toggle at the end of a note. */
export function MarkDoneButton({ note }: { note: NoteRef }) {
  const [mounted, setMounted] = useState(false);
  const [done, setDoneLocal] = useState(false);

  useEffect(() => {
    setMounted(true);
    const sync = () => setDoneLocal(getEntry(note.library, note.folder, note.slug)?.done ?? false);
    sync();
    return subscribeProgress(sync);
  }, [note.library, note.folder, note.slug]);

  if (!mounted) return <div className="note-finish" aria-hidden="true" />;

  return (
    <div className="note-finish">
      <button
        type="button"
        className={`finish-btn${done ? " is-done" : ""}`}
        onClick={() => setDone(note, !done)}
      >
        {done ? <LuCircleCheckBig size={16} aria-hidden /> : <LuCheck size={16} aria-hidden />}
        {done ? "Finished — tap to mark unread" : "Mark as finished"}
      </button>
    </div>
  );
}
