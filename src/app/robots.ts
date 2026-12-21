import type { MetadataRoute } from "next";
import { isGated, siteUrl } from "@/lib/site";

/**
 * A gated (password-protected) site is private, so it asks every crawler to
 * stay out. An open one is indexable, apart from the API, the login page and
 * the editor.
 */
export default function robots(): MetadataRoute.Robots {
  if (isGated()) return { rules: { userAgent: "*", disallow: "/" } };
  const base = siteUrl();
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/login", "/*/edit$", "/*/raw$"] },
    ...(base ? { sitemap: new URL("/sitemap.xml", base).toString() } : {}),
  };
}
