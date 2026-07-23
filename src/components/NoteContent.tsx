"use client";

import { useEffect, useRef } from "react";

/**
 * Renders the pre-highlighted note HTML and progressively enhances it: every
 * code block gets a header bar with a language label and a copy button.
 *
 * The enhancement is plain DOM with a single delegated click listener — no React
 * root per code block. A long, code-heavy guide can have dozens of blocks, and
 * mounting a React root for each was measurable main-thread work on every load.
 */

// Lucide "copy" / "check", inlined so the buttons need no React.
const COPY_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>';
const CHECK_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';

function copyMarkup(copied: boolean): string {
  return `${copied ? CHECK_ICON : COPY_ICON}<span>${copied ? "Copied" : "Copy"}</span>`;
}

export function NoteContent({ html }: { html: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = ref.current;
    if (!container) return;

    const built: Array<{ figure: HTMLElement; pre: HTMLElement }> = [];
    const timers = new Map<HTMLElement, ReturnType<typeof setTimeout>>();

    container.querySelectorAll<HTMLPreElement>("pre.code-block").forEach((pre) => {
      if (pre.dataset.enhanced === "true") return;
      pre.dataset.enhanced = "true";

      const figure = document.createElement("figure");
      figure.className = "code-figure";
      pre.parentNode?.insertBefore(figure, pre);

      const header = document.createElement("figcaption");
      header.className = "code-header";

      const label = document.createElement("span");
      label.className = "code-lang";
      label.textContent = pre.dataset.lang ?? "";

      const button = document.createElement("button");
      button.type = "button";
      button.className = "copy-btn";
      button.setAttribute("aria-label", "Copy code to clipboard");
      button.innerHTML = copyMarkup(false);

      header.append(label, button);
      figure.append(header, pre);
      built.push({ figure, pre });
    });

    // One listener for the whole article, rather than one per button.
    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const btn = target?.closest<HTMLButtonElement>(".copy-btn");
      if (!btn || !container.contains(btn)) return;
      const pre = btn.closest(".code-figure")?.querySelector("pre");
      const text = pre?.querySelector("code")?.textContent ?? pre?.textContent ?? "";
      copyText(text).then(
        () => {
          btn.classList.add("is-copied");
          btn.innerHTML = copyMarkup(true);
          clearTimeout(timers.get(btn));
          timers.set(
            btn,
            setTimeout(() => {
              btn.classList.remove("is-copied");
              btn.innerHTML = copyMarkup(false);
            }, 1800),
          );
        },
        () => {
          /* clipboard unavailable — leave the button as-is */
        },
      );
    };
    container.addEventListener("click", onClick);

    return () => {
      container.removeEventListener("click", onClick);
      timers.forEach((t) => clearTimeout(t));
      // Revert the DOM so a re-run (Strict Mode double-invoke, or a new note)
      // rebuilds cleanly rather than leaving an already-"enhanced" block.
      built.forEach(({ figure, pre }) => {
        delete pre.dataset.enhanced;
        figure.parentNode?.insertBefore(pre, figure);
        figure.remove();
      });
    };
  }, [html]);

  return <div ref={ref} className="prose" dangerouslySetInnerHTML={{ __html: html }} />;
}

async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  // Fallback for non-secure contexts.
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  document.execCommand("copy");
  document.body.removeChild(ta);
}
