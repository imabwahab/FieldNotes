/**
 * Site-level facts used for SEO: the public origin (for absolute URLs in
 * canonical links, Open Graph and the sitemap) and whether the password gate
 * is on. A gated site is private, so it asks search engines not to index it.
 */

/** The site's public origin, or null when none is known (e.g. local dev). */
export function siteUrl(): URL | null {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() ||
    process.env.VERCEL_URL?.trim() ||
    "";
  if (!raw) return null;
  try {
    return new URL(/^https?:\/\//.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
}

/** True when SITE_PASSWORD puts the whole site behind /login. */
export function isGated(): boolean {
  return Boolean((process.env.SITE_PASSWORD ?? "").trim());
}

/** The in-app URL path of a note or topic, with each segment encoded. */
export function notePath(library: string, folder: string, slug?: string): string {
  const parts = ["notes", library, folder, ...(slug ? [slug] : [])];
  return `/${parts.map(encodeURIComponent).join("/")}`;
}

/** Metadata fields for a canonical link; empty when the origin is unknown. */
export function canonical(path: string): { alternates?: { canonical: string } } {
  return siteUrl() ? { alternates: { canonical: path } } : {};
}
