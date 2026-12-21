import Link from "next/link";
import { LuArrowLeft } from "react-icons/lu";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { getConfig } from "@/lib/config";

export default function NotFound() {
  const cfg = getConfig();
  const title = cfg.ok ? cfg.config.siteTitle : "Reader";
  return (
    <>
      <SiteHeader title={title} />
      <main className="page page--narrow">
        <div className="notice">
          <h1 className="notice__title">Not found</h1>
          <p className="notice__lead">This note isn&rsquo;t on the shelf — it may have been moved or renamed.</p>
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
