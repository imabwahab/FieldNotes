import { SiteHeader } from "@/components/layout/SiteHeader";

/**
 * Shown when the app hasn't been pointed at a repo yet. Rather than crashing on
 * a missing env var, we explain exactly what to set. Friendly first-run.
 */
export function SetupNotice({ missing }: { missing: string[] }) {
  return (
    <>
      <SiteHeader title="Reader" />
      <main className="page page--narrow">
        <div className="notice">
          <h1 className="notice__title">Point this at your notes</h1>
          <p className="notice__lead">
            This app is a read-only lens over a GitHub repository of markdown notes. It just needs to
            know which repo to read.
          </p>
          <p>
            Create a <code>.env.local</code> file in the project root
            {missing.length > 0 ? (
              <>
                {" "}
                and set{" "}
                {missing.map((m, i) => (
                  <span key={m}>
                    {i > 0 ? ", " : ""}
                    <code>{m}</code>
                  </span>
                ))}
                :
              </>
            ) : (
              ":"
            )}
          </p>
          <pre className="notice__code">
            <code>{`GITHUB_OWNER=your-username
GITHUB_REPO=my-notes
GITHUB_BRANCH=main
# Required for private repos, recommended for public ones.
# A GitHub App (never needs rotating):
GITHUB_APP_ID=1234567
GITHUB_APP_INSTALLATION_ID=12345678
GITHUB_APP_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----..."
# ...or a personal access token:
# GITHUB_TOKEN=github_pat_...

# Or point at several repos at once (each becomes its own library):
# GITHUB_REPOS="me/notes@main=Notes, me/dsa-prep@main=DSA Prep"`}</code>
          </pre>
          <p className="notice__foot">
            Then restart the dev server. See <code>.env.example</code> for every option. Your repos
            stay the source of truth — anything you upload or edit here is a commit to them.
          </p>
        </div>
      </main>
    </>
  );
}
