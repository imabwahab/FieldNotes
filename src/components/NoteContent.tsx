"use client";

import { useEffect, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { LuCopy, LuCheck } from "react-icons/lu";

/**
 * Renders the pre-highlighted note HTML and progressively enhances it: every
 * code block gets a header bar with a language label and a copy button. Because
 * the code HTML is produced server-side (Shiki) and injected, the copy button
 * is a real React component mounted into each block via `createRoot` — so it
 * can use react-icons like the rest of the app.
 */
export function NoteContent({ html }: { html: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = ref.current;
    if (!container) return;

    const roots: Root[] = [];
    const built: Array<{ figure: HTMLElement; pre: HTMLElement }> = [];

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
      header.appendChild(label);

      const mount = document.createElement("span");
      mount.className = "copy-btn-mount";
      header.appendChild(mount);

      figure.appendChild(header);
      figure.appendChild(pre);

      const root = createRoot(mount);
      root.render(<CopyButton target={pre} />);
      roots.push(root);
      built.push({ figure, pre });
    });

    return () => {
      // Defer unmount so we never unmount during React's render phase.
      roots.forEach((root) => setTimeout(() => root.unmount()));
      // Revert the DOM so a re-run (Strict Mode double-invoke, or a new note)
      // rebuilds cleanly rather than leaving an empty, already-"enhanced" block.
      built.forEach(({ figure, pre }) => {
        delete pre.dataset.enhanced;
        figure.parentNode?.insertBefore(pre, figure);
        figure.remove();
      });
    };
  }, [html]);

  return <div ref={ref} className="prose" dangerouslySetInnerHTML={{ __html: html }} />;
}

function CopyButton({ target }: { target: HTMLElement }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const onClick = async () => {
    const text = target.querySelector("code")?.textContent ?? target.textContent ?? "";
    try {
      await copyText(text);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard unavailable — leave the button as-is */
    }
  };

  return (
    <button
      type="button"
      className={`copy-btn${copied ? " is-copied" : ""}`}
      aria-label="Copy code to clipboard"
      onClick={onClick}
    >
      {copied ? <LuCheck size={15} aria-hidden /> : <LuCopy size={15} aria-hidden />}
      <span>{copied ? "Copied" : "Copy"}</span>
    </button>
  );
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
