"use client";

import { useEffect, useRef, useState } from "react";
import { LuCheck, LuCopy, LuTriangleAlert } from "react-icons/lu";
import { copyText } from "@/lib/clipboard";
import { notify } from "@/lib/notify";

type State = "idle" | "busy" | "copied" | "error";

const LABEL: Record<State, string> = {
  idle: "Copy as Markdown",
  busy: "Copying…",
  copied: "Copied",
  error: "Couldn’t copy",
};

/**
 * Copies the whole note — the markdown behind the page, not the rendered text.
 *
 * The source is fetched from the note's /raw route on first press instead of
 * being embedded in the page, so a reader who never presses the button never
 * downloads it. Once fetched it's held for the life of the component, so a
 * second press is instant.
 */
export function CopyNoteButton({ href }: { href: string }) {
  const [state, setState] = useState<State>("idle");
  const cached = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  /** Show an outcome, then fall back to the resting label. */
  const settle = (next: State) => {
    if (!alive.current) return;
    setState(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (alive.current) setState("idle");
    }, 1800);
  };

  const onClick = async () => {
    if (state === "busy") return;
    setState("busy");
    try {
      if (cached.current === null) {
        const res = await fetch(href, { headers: { Accept: "text/markdown" } });
        // A signed-out reader gets redirected to the login page, which arrives
        // as a perfectly OK 200 of HTML — so check what came back, not just the
        // status, or we'd cheerfully copy a login form onto the clipboard.
        const type = res.headers.get("content-type") ?? "";
        if (!res.ok || !type.includes("markdown")) throw new Error(`unexpected response: ${res.status}`);
        cached.current = await res.text();
      }
      await copyText(cached.current);
      settle("copied");
    } catch {
      cached.current = null; // don't cache a failure
      settle("error");
      notify.error("Couldn’t copy the note", { description: "Your browser blocked clipboard access, or the note didn’t load." });
    }
  };

  const Icon = state === "copied" ? LuCheck : state === "error" ? LuTriangleAlert : LuCopy;

  return (
    <button
      type="button"
      className={`md-copy${state === "copied" ? " is-copied" : ""}${state === "error" ? " is-error" : ""}`}
      onClick={onClick}
      disabled={state === "busy"}
      aria-label="Copy this note as Markdown"
      title="Copy this note as Markdown"
    >
      <Icon size={14} aria-hidden />
      <span className="md-copy__label" aria-live="polite">
        {LABEL[state]}
      </span>
    </button>
  );
}
