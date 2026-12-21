import { getConfig } from "@/lib/config";
import { getLibraries, type Library } from "@/lib/notes";
import { GitHubError } from "@/lib/github/api";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SetupNotice } from "@/components/layout/SetupNotice";
import { ContinueLearning, LibraryStats } from "@/components/progress/ProgressWidgets";
import { UploadNotes } from "@/components/notes/UploadNotes";
import { TopicGrid } from "@/components/notes/TopicGrid";
import { writesEnabled } from "@/lib/writes/access";

export default async function ArchivePage() {
  const cfg = getConfig();
  if (!cfg.ok) return <SetupNotice missing={cfg.missing} />;

  let libraries: Library[] = [];
  let error: string | null = null;
  try {
    libraries = await getLibraries();
  } catch (e) {
    error = e instanceof GitHubError ? e.message : "Could not read the repositories.";
  }

  const noteCount = libraries.reduce((n, l) => n + l.noteCount, 0);
  const topicCount = libraries.reduce((n, l) => n + l.folders.length, 0);
  const multiLibrary = libraries.length > 1;

  return (
    <>
      <SiteHeader title={cfg.config.siteTitle} width="wide" />
      <main id="content" className="page page--archive">
        <div className="archive-intro">
          <h1 className="archive-intro__title">{cfg.config.siteTitle}</h1>
          <p className="archive-intro__tagline">
            {cfg.config.tagline ??
              (noteCount > 0
                ? `${noteCount} note${noteCount === 1 ? "" : "s"} across ${topicCount} ${
                    topicCount === 1 ? "topic" : "topics"
                  }${multiLibrary ? ` in ${libraries.length} libraries` : ""}.`
                : "Your reading shelf.")}
          </p>
          <LibraryStats />
          {writesEnabled(cfg.config) && !error ? (
            <div className="archive-intro__actions">
              <UploadNotes
                // From the configured repos, so an empty repo can still get its first note.
                libraries={cfg.config.sources.map((s) => ({
                  id: s.id,
                  label: s.label,
                  folders: libraries.find((l) => l.id === s.id)?.folders.map((f) => f.name) ?? [],
                }))}
                defaultLibrary={cfg.config.sources[0].id}
              />
            </div>
          ) : null}
        </div>

        {error ? (
          <div className="notice notice--inline">
            <h2 className="notice__title">Couldn&rsquo;t reach the repositories</h2>
            <p>{error}</p>
            <p className="notice__foot">
              Check <code>GITHUB_REPOS</code> (or <code>GITHUB_OWNER</code> / <code>GITHUB_REPO</code>){" "}
              and (for private repos) the <code>GITHUB_APP_*</code> credentials or <code>GITHUB_TOKEN</code>.
            </p>
          </div>
        ) : libraries.length === 0 ? (
          <div className="notice notice--inline">
            <h2 className="notice__title">No notes yet</h2>
            <p>
              Nothing matched the flat <code>folder/note.md</code> shape in the configured{" "}
              {cfg.config.sources.length === 1 ? "repository" : "repositories"}. Commit a markdown file
              inside a folder and it&rsquo;ll appear here.
            </p>
          </div>
        ) : (
          <>
            <ContinueLearning />
            {multiLibrary ? (
              libraries.map((library) => (
                <section key={library.id} className="topics">
                  <h2 className="section-label">{library.label}</h2>
                  <TopicGrid folders={library.folders} />
                </section>
              ))
            ) : (
              <section className="topics">
                <h2 className="section-label">Topics</h2>
                <TopicGrid folders={libraries[0].folders} />
              </section>
            )}
          </>
        )}
      </main>
    </>
  );
}

