import Link from "next/link";
import { LuArrowRight } from "react-icons/lu";
import { getConfig } from "@/lib/config";
import { getLibraries, type FolderSummary, type Library } from "@/lib/notes";
import { GitHubError } from "@/lib/github";
import { accentVars } from "@/lib/accents";
import { SiteHeader } from "@/components/SiteHeader";
import { SetupNotice } from "@/components/SetupNotice";
import { ContinueLearning, FolderProgress, LibraryStats } from "@/components/progress-widgets";
import { UploadNotes } from "@/components/UploadNotes";
import { writesEnabled } from "@/lib/write-auth";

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
                  <FoldersGrid folders={library.folders} />
                </section>
              ))
            ) : (
              <section className="topics">
                <h2 className="section-label">Topics</h2>
                <FoldersGrid folders={libraries[0].folders} />
              </section>
            )}
          </>
        )}
      </main>
    </>
  );
}

function FoldersGrid({ folders }: { folders: FolderSummary[] }) {
  return (
    <div className="folders-grid">
      {folders.map((folder) => (
        <FolderCard key={`${folder.library}/${folder.name}`} folder={folder} />
      ))}
    </div>
  );
}

function FolderCard({ folder }: { folder: FolderSummary }) {
  const initial = folder.name.trim().charAt(0).toUpperCase();
  return (
    <Link
      className="folder-card"
      style={accentVars(folder.name)}
      href={`/notes/${encodeURIComponent(folder.library)}/${encodeURIComponent(folder.name)}`}
      // Skip prefetch so opening a topic goes through the branded loading screen
      // instead of being swapped in instantly.
      prefetch={false}
    >
      {/* Giant ghost monogram, cropped by the card's corner. */}
      <span className="folder-card__mark" aria-hidden="true">
        {initial}
      </span>
      <LuArrowRight className="folder-card__arrow" size={16} aria-hidden />
      <span className="folder-card__name">{folder.name}</span>
      <span className="folder-card__count">
        {folder.count} {folder.count === 1 ? "note" : "notes"}
      </span>
      {/* Renders the rising accent "fill" + the read-count readout. */}
      <FolderProgress library={folder.library} name={folder.name} count={folder.count} />
    </Link>
  );
}
