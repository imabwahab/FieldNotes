import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import localFont from "next/font/local";
import { ThemeProvider } from "@/components/layout/ThemeProvider";
import { CommandPalette } from "@/components/search/CommandPalette";
import { ProgressSync } from "@/components/progress/ProgressSync";
import { Toaster } from "@/components/layout/Toaster";
import { getConfig, defaultLibraryId } from "@/lib/config";
import { isGated, siteUrl } from "@/lib/site";
import "./globals.css";

// Primary typeface: Inter (variable), used for body, headings and chrome alike
// — the crisp, product-grade sans the "modern product" look is built on.
const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

// Code: a crisp, characterful monospace — self-hosted rather than pulled from
// Google Fonts. Google ships JetBrains Mono subsetted to `latin`, whose
// unicode-range stops at U+206F (plus a few strays). That drops box drawing
// (U+2500–257F), block elements and most arrows — so every ─ │ ├ └ → in an
// ASCII diagram fell out of the webfont mid-line and got painted by whatever
// system monospace came next, at a different advance width. Result: diagrams
// drawn with + - | stayed square, diagrams drawn with box characters sheared.
// The upstream variable build carries the full set, so both render on-grid.
const mono = localFont({
  src: "../fonts/JetBrainsMono-Variable.woff2",
  weight: "100 800",
  style: "normal",
  display: "swap",
  variable: "--font-jetbrains",
  // Metric-matching against Arial is meaningless for a monospace; let the real
  // monospace stack cover the swap instead.
  adjustFontFallback: false,
  fallback: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
});

export function generateMetadata(): Metadata {
  const cfg = getConfig();
  const title = cfg.ok ? cfg.config.siteTitle : "Reader";
  const description =
    (cfg.ok ? cfg.config.tagline : null) ?? `${title}: a reading-first library of markdown notes.`;
  const base = siteUrl();
  return {
    ...(base ? { metadataBase: base } : {}),
    title: { default: title, template: `%s · ${title}` },
    description,
    applicationName: title,
    openGraph: { type: "website", siteName: title, title, description, locale: "en_US" },
    twitter: { card: "summary", title, description },
    // Behind the password gate the site is private: keep it out of search.
    robots: isGated() ? { index: false, follow: false } : { index: true, follow: true },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafafa" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0b0e" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const cfg = getConfig();
  // Published so the client-only progress store can migrate pre-library data
  // into the default library (see src/lib/progress/store.ts).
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
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
