"use client";

import { Toaster as SonnerToaster } from "sonner";
import { useTheme } from "next-themes";
import type { CSSProperties } from "react";

/**
 * The app's single toast outlet (Sonner). It follows the light/dark theme and
 * borrows the design tokens, so toasts look like the rest of the app.
 */
export function Toaster() {
  const { resolvedTheme } = useTheme();
  return (
    <SonnerToaster
      theme={resolvedTheme === "dark" ? "dark" : "light"}
      position="bottom-right"
      closeButton
      toastOptions={{ className: "toast" }}
      style={
        {
          "--normal-bg": "var(--surface)",
          "--normal-border": "var(--border)",
          "--normal-text": "var(--text)",
          "--border-radius": "12px",
          fontFamily: "var(--font-sans)",
        } as CSSProperties
      }
    />
  );
}
