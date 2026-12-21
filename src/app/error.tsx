"use client";

import { useEffect } from "react";
import Link from "next/link";
import { LuArrowLeft, LuRefreshCw } from "react-icons/lu";
import { Logo } from "@/components/layout/Logo";

/**
 * The last-resort boundary: anything a page throws that isn't a 404 lands here
 * instead of on Next's unstyled error screen.
 *
 * The failures worth explaining — GitHub unreachable, rate limited, bad token —
 * are caught on the server and rendered by <LoadError/>, which can name the
 * actual cause. This boundary handles the unexpected, so it stays deliberately
 * vague: React scrubs error messages from client boundaries in production and
 * leaves only `digest`, which is shown here so a report can be matched against
 * the server log.
 *
 * Error boundaries must be client components, so this can't render <SiteHeader/>
 * (it reads server-only env). It carries a minimal brand lockup instead.
 */
export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Unhandled error while rendering this page:", error);
  }, [error]);

  return (
    <main id="content" className="page page--narrow">
      <div className="notice">
        <Link href="/" className="error-brand" aria-label="Home" prefetch={false}>
          <Logo size={30} />
        </Link>
        <h1 className="notice__title">Something went wrong</h1>
        <p className="notice__lead">
          This page couldn&rsquo;t be rendered. Trying again often clears it &mdash; your notes are
          safe in the repo either way.
        </p>
        {error.digest ? (
          <p className="notice__foot">
            Reference: <code>{error.digest}</code>
          </p>
        ) : null}
        <div className="error-actions">
          <button type="button" className="finish-btn" onClick={reset}>
            <LuRefreshCw size={16} aria-hidden /> Try again
          </button>
          <Link href="/" className="back-link" prefetch={false}>
            <LuArrowLeft size={16} aria-hidden /> Back to the archive
          </Link>
        </div>
      </div>
    </main>
  );
}
