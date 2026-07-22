import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { ThemeProvider } from "@/components/ThemeProvider";
import { CommandPalette } from "@/components/CommandPalette";
import { ProgressSync } from "@/components/ProgressSync";
import { getConfig, defaultLibraryId } from "@/lib/config";
import "./globals.css";

// Primary typeface: Inter (variable), used for body, headings and chrome alike
// — the crisp, product-grade sans the "modern product" look is built on.
const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

// Code: a crisp, characterful monospace.
const mono = JetBrains_Mono({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-jetbrains",
});

export function generateMetadata(): Metadata {
  const cfg = getConfig();
  const title = cfg.ok ? cfg.config.siteTitle : "Reader";
  return {
    title: { default: title, template: `%s · ${title}` },
    description: "A calm, crafted reader for my markdown notes.",
  };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const cfg = getConfig();
  // Published so the client-only progress store can migrate pre-library data
  // into the default library (see src/lib/progress.ts).
  const defaultLibrary = cfg.ok ? defaultLibraryId(cfg.config) : "";

  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-default-library={defaultLibrary}
      className={`${inter.variable} ${mono.variable}`}
    >
      <body>
        <ThemeProvider>
          <a href="#content" className="skip-link">
            Skip to content
          </a>
          {children}
          <CommandPalette />
          <ProgressSync />
        </ThemeProvider>
      </body>
    </html>
  );
}
