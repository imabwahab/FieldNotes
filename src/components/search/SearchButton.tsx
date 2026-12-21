"use client";

import { useEffect, useState } from "react";
import { LuSearch } from "react-icons/lu";
import { OPEN_SEARCH_EVENT } from "@/components/search/CommandPalette";

/** Header trigger for the search palette, with a platform-correct key hint. */
export function SearchButton() {
  // The hint depends on the visitor's OS, so it only renders after mount.
  const [keyHint, setKeyHint] = useState<string | null>(null);
  useEffect(() => {
    const isApple = /mac|iphone|ipad|ipod/i.test(navigator.platform ?? "");
    setKeyHint(isApple ? "⌘K" : "Ctrl K");
  }, []);

  return (
    <button
      type="button"
      className="search-btn"
      onClick={() => window.dispatchEvent(new Event(OPEN_SEARCH_EVENT))}
    >
      <LuSearch size={15} aria-hidden />
      <span className="search-btn__label">Search</span>
      {keyHint ? <kbd className="search-btn__kbd">{keyHint}</kbd> : null}
    </button>
  );
}
