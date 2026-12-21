import Link from "next/link";
import { LuArrowLeft } from "react-icons/lu";
import { GitHubError } from "@/lib/github/api";
import { SiteHeader } from "@/components/layout/SiteHeader";

/**
 * The "couldn't reach GitHub" page, in full chrome.
 *
 * These failures are expected — a rate limit, an expired token, a network
 * blip — and each carries a message that tells you how to fix it, so they're
 * caught on the server and rendered here rather than being left to the client
 * error boundary, which sees only a scrubbed message in production.
 *
 * The archive page keeps its own inline version of this notice, so a partial
 * failure there doesn't cost you the rest of the page.
 */
export function LoadError({ title, error }: { title: string; error: unknown }) {
  const message =
    error instanceof GitHubError ? error.message : "Could not read the repositories.";

  return (
    <>
      <SiteHeader title={title} />
      <main id="content" className="page page--narrow">
        <div className="notice">
          <h1 className="notice__title">Couldn&rsquo;t reach the repositories</h1>
          <p className="notice__lead">{message}</p>
          <p className="notice__foot">
            Check <code>GITHUB_REPOS</code> (or <code>GITHUB_OWNER</code> / <code>GITHUB_REPO</code>){" "}
            and (for private repos) the <code>GITHUB_APP_*</code> credentials or <code>GITHUB_TOKEN</code>.
          </p>
          <p>
            <Link href="/" className="back-link" prefetch={false}>
              <LuArrowLeft size={16} aria-hidden /> Back to the archive
            </Link>
          </p>
        </div>
      </main>
    </>
  );
}
