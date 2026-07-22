import Link from "next/link";
import { ThemeToggle } from "./ThemeToggle";
import { SearchButton } from "./SearchButton";
import { Logo } from "./Logo";

/**
 * The single, quiet piece of chrome shared across every page: the brand lockup
 * (logo + wordmark, always a link home) on the left, search and the theme
 * toggle on the right.
 *
 * `width` matches the header's column to the page it sits above — "wide" for the
 * browse/dashboard, "narrow" for the reading page — so edges line up on both.
 */
export function SiteHeader({ title, width = "narrow" }: { title: string; width?: "wide" | "narrow" }) {
  return (
    <header className="site-header">
      <div className={`site-header__inner ${width === "wide" ? "is-wide" : "is-narrow"}`}>
        <Link href="/" className="site-header__brand" aria-label={`${title} — home`}>
          <Logo className="site-header__logo" size={26} />
          <span className="site-header__title">{title}</span>
        </Link>
        <div className="site-header__actions">
          <SearchButton />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
