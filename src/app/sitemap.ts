import type { MetadataRoute } from "next";
import { getConfig } from "@/lib/config";
import { getLibraries, getNoteRefs } from "@/lib/notes";
import { isGated, notePath, siteUrl } from "@/lib/site";

// Rebuilt at most hourly; it reads only the repo trees, never note contents.
export const revalidate = 3600;

/**
 * Every topic and note, for search engines. Empty when the site is gated (it
 * isn't meant to be found) or when no public origin is configured, since a
 * sitemap needs absolute URLs.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  if (isGated() || !base || !getConfig().ok) return [];
  const url = (path: string) => new URL(path, base).toString();

  try {
    const [libraries, notes] = await Promise.all([getLibraries(), getNoteRefs()]);
    return [
      { url: url("/"), changeFrequency: "daily", priority: 1 },
      ...libraries.flatMap((lib) =>
        lib.folders.map((f) => ({ url: url(notePath(f.library, f.name)), changeFrequency: "weekly" as const, priority: 0.7 })),
      ),
      ...notes.map((n) => ({ url: url(notePath(n.library, n.folder, n.slug)), changeFrequency: "weekly" as const, priority: 0.6 })),
    ];
  } catch {
    return [{ url: url("/") }];
  }
}
