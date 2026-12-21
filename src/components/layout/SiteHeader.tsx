import Link from "next/link";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { SearchButton } from "@/components/search/SearchButton";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { Logo } from "@/components/layout/Logo";

/**
 * The single, quiet piece of chrome shared across every page: the brand lockup
 * (logo + wordmark, always a link home) on the left, search and the theme
 * toggle on the right (plus sign-out when the password gate is active).
 *
 * `width` matches the header's column to the page it sits above — "wide" for the
 * browse/dashboard, "narrow" for the reading page — so edges line up on both.
 */
export function SiteHeader({ title, width = "narrow" }: { title: string; width?: "wide" | "narrow" }) {
  // Only offer sign-out when there's a session to end (SITE_PASSWORD set).
  const gated = Boolean((process.env.SITE_PASSWORD ?? "").trim());
  return (
    <header className="site-header">
      <div className={`site-header__inner ${width === "wide" ? "is-wide" : "is-narrow"}`}>
        <Link href="/" className="site-header__brand" aria-label={`${title} — home`} prefetch={false}>
          <Logo className="site-header__logo" size={26} />
          <span className="site-header__title">{title}</span>
        </Link>
        <div className="site-header__actions">
          <SearchButton />
          <ThemeToggle />
          {gated ? <SignOutButton /> : null}
        </div>
      </div>
    </header>
  );
}
