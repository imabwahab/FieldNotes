"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import type { ReactNode } from "react";

/**
 * Wraps next-themes so the light/dark choice is a real, persisted preference
 * (respecting the OS setting by default) and toggles a `.dark`/`.light` class on
 * <html> — which both the CSS design tokens and Shiki's dual theme key off.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      {children}
    </NextThemesProvider>
  );
}
