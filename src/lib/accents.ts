/**
 * Per-folder accent colours.
 *
 * Each topic folder gets a single, quiet accent so a note visually "belongs" to
 * its section. The palette is intentionally restrained (muted, not saturated),
 * and every colour ships a light-mode and dark-mode variant so it reads as
 * designed in both themes. Assignment is deterministic (hashed folder name) so
 * a folder keeps the same colour across visits.
 */

export type Accent = {
  /** Used in light mode. */
  light: string;
  /** Used in dark mode. */
  dark: string;
};

// Product-grade accents: saturated but disciplined, tuned for crisp white
// surfaces in light mode and near-black surfaces in dark mode.
const PALETTE: Accent[] = [
  { light: "#6366f1", dark: "#818cf8" }, // indigo
  { light: "#0284c7", dark: "#38bdf8" }, // sky
  { light: "#7c3aed", dark: "#a78bfa" }, // violet
  { light: "#059669", dark: "#34d399" }, // emerald
  { light: "#b45309", dark: "#fbbf24" }, // amber
  { light: "#be123c", dark: "#fb7185" }, // rose
  { light: "#0f766e", dark: "#2dd4bf" }, // teal
  { light: "#64748b", dark: "#94a3b8" }, // slate
];

function hash(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) {
    h = (h << 5) - h + str.charCodeAt(i);
    h |= 0; // keep as 32-bit int
  }
  return Math.abs(h);
}

export function accentForFolder(folder: string): Accent {
  return PALETTE[hash(folder) % PALETTE.length];
}

/**
 * CSS custom properties an element can carry so stylesheets can reference the
 * folder accent via `var(--accent)` (theme-aware, see globals.css).
 */
export function accentVars(folder: string): React.CSSProperties {
  const accent = accentForFolder(folder);
  return {
    ["--accent-l" as string]: accent.light,
    ["--accent-d" as string]: accent.dark,
  } as React.CSSProperties;
}
