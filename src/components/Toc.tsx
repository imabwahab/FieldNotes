"use client";

import { useEffect, useState } from "react";
import type { NoteHeading } from "@/lib/markdown";

/**
 * Table of contents for a note, in two forms:
 *   - <Toc>       — a sticky side rail with scroll-spy, shown on wide screens
 *   - <TocInline> — a collapsible "On this page" block above the content,
 *                   shown on narrow screens (no spy; it's a jump list)
 * Both link to the ids rehype-slug assigned to the rendered headings.
 */

/** Pixel offset that counts as "past" a heading — matches the sticky header + breathing room. */
const SPY_OFFSET = 96;

function useActiveHeading(headings: NoteHeading[]): string | null {
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const els = headings
      .map((h) => document.getElementById(h.id))
      .filter((el): el is HTMLElement => el !== null);
    if (els.length === 0) return;

    let ticking = false;
    const update = () => {
      ticking = false;
      // The current section is the last heading that has scrolled past the top.
      let current: string | null = null;
      for (const el of els) {
        if (el.getBoundingClientRect().top <= SPY_OFFSET) current = el.id;
        else break;
      }
      setActive(current);
    };
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [headings]);

  return active;
}

function TocList({ headings, active }: { headings: NoteHeading[]; active: string | null }) {
  return (
    <ol className="toc__list">
      {headings.map((h) => (
        <li key={h.id} className={`toc__item toc__item--h${h.level}`}>
          <a className={`toc__link${active === h.id ? " is-active" : ""}`} href={`#${h.id}`}>
            {h.text}
          </a>
        </li>
      ))}
    </ol>
  );
}

export function Toc({ headings }: { headings: NoteHeading[] }) {
  const active = useActiveHeading(headings);
  if (headings.length < 2) return null;
  return (
    <nav className="toc-rail" aria-label="On this page">
      <p className="toc__label">On this page</p>
      <TocList headings={headings} active={active} />
    </nav>
  );
}

export function TocInline({ headings }: { headings: NoteHeading[] }) {
  if (headings.length < 2) return null;
  return (
    <details className="toc-inline">
      <summary className="toc-inline__summary">On this page</summary>
      <TocList headings={headings} active={null} />
    </details>
  );
}
