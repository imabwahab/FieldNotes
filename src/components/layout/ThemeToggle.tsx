"use client";

import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { LuSun, LuMoon } from "react-icons/lu";

/** A quiet sun/moon toggle. Renders inert until mounted to avoid a hydration flash. */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const isDark = resolvedTheme === "dark";

  return (
    <button
      type="button"
      className="theme-toggle"
      // The label depends on the resolved theme, which only the client knows —
      // keep it generic until mounted so server and client HTML agree.
      aria-label={!mounted ? "Toggle theme" : isDark ? "Switch to light theme" : "Switch to dark theme"}
      onClick={() => setTheme(isDark ? "light" : "dark")}
    >
      {mounted ? (
        isDark ? (
          <LuSun size={18} aria-hidden />
        ) : (
          <LuMoon size={18} aria-hidden />
        )
      ) : (
        <span className="theme-toggle__placeholder" />
      )}
    </button>
  );
}
