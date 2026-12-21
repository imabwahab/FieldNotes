import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LuArrowLeft } from "react-icons/lu";
import { getConfig } from "@/lib/config";
import { getFolder, getLibraries, decodeParam, ROOT_FOLDER, type Folder } from "@/lib/notes";
import { writesEnabled } from "@/lib/writes/access";
import { canonical, notePath } from "@/lib/site";
import { UploadNotes, type UploadLibrary } from "@/components/notes/UploadNotes";
import { RenameTopic } from "@/components/notes/RenameTopic";
import { accentVars } from "@/lib/accents";
import { formatDate, studyTime } from "@/lib/format";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SetupNotice } from "@/components/layout/SetupNotice";
import { LoadError } from "@/components/layout/LoadError";
import { NoteReadState } from "@/components/progress/ProgressWidgets";

type Params = { library: string; folder: string };

/**
 * No pages are built ahead of time, but returning a list (even an empty one)
 * makes this route cacheable: the first visit renders it, later visits get the
 * cached HTML until the GitHub data's revalidate window passes or a push
 * webhook clears it. Rendering markdown and highlighting code on every request
 * is what made pages slow.
 */
export async function generateStaticParams(): Promise<Params[]> {
  return [];
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { library, folder } = await params;
  const name = decodeParam(folder);
  const description = `Notes on ${name}, in learning order.`;
  const path = notePath(decodeParam(library), name);
  const cfg = getConfig();
  return {
    title: name,
    description,
    ...canonical(path),
    openGraph: {
      type: "website",
      siteName: cfg.ok ? cfg.config.siteTitle : undefined,
      title: name,
      description,
      url: path,
    },
  };
}

export default async function FolderPage({ params }: { params: Promise<Params> }) {
  const cfg = getConfig();
  if (!cfg.ok) return <SetupNotice missing={cfg.missing} />;

  const { library, folder } = await params;

  // As on the note page: a reachable-but-unhappy GitHub has something useful to
  // say, so say it. notFound() throws as well, hence it sits outside the try.
  let data: Folder | null = null;
  try {
    data = await getFolder(library, folder);
  } catch (e) {
    return <LoadError title={cfg.config.siteTitle} error={e} />;
  }
  if (!data) notFound();

  // Topic list for the upload dialog. Same cached tree the page just used.
  let uploadLibraries: UploadLibrary[] | null = null;
  if (writesEnabled(cfg.config)) {
    uploadLibraries = (await getLibraries().catch(() => [])).map((l) => ({
      id: l.id,
      label: l.label,
      folders: l.folders.map((f) => f.name),
    }));
  }

  // The library eyebrow only earns its place when there's more than one.
  const showLibrary = cfg.config.sources.length > 1;
  const totalMinutes = data.notes.reduce((sum, note) => sum + note.minutes, 0);

  return (
    <>
      <SiteHeader title={cfg.config.siteTitle} width="wide" />
      <main id="content" className="page page--folder" style={accentVars(data.name)}>
        <div className="note__back">
          <Link href="/" className="back-link" prefetch={false}>
            <LuArrowLeft size={16} aria-hidden /> All topics
          </Link>
          {uploadLibraries ? (
            <div className="note__tools">
              {data.name !== ROOT_FOLDER ? <RenameTopic library={data.library} folder={data.name} /> : null}
              <UploadNotes libraries={uploadLibraries} defaultLibrary={data.library} defaultFolder={data.name} />
            </div>
          ) : null}
        </div>

        <header className="folder-head">
          <span className="folder-head__mark" aria-hidden="true">
            {data.name.trim().charAt(0).toUpperCase()}
          </span>
          <span className="folder-head__dot" aria-hidden="true" />
          <div className="folder-head__titles">
            {showLibrary ? <span className="folder-head__library">{data.libraryLabel}</span> : null}
            <h1 className="folder-head__title">{data.name}</h1>
            <span className="folder-head__count">
              {data.notes.length} {data.notes.length === 1 ? "note" : "notes"} · {studyTime(totalMinutes)}
            </span>
          </div>
        </header>

        <ul className="note-list">
          {data.notes.map((note, i) => {
            const date = formatDate(note.date);
            return (
              <li key={note.slug} className="note-list__item">
                <Link
                  className="note-link"
                  href={`/notes/${encodeURIComponent(data.library)}/${encodeURIComponent(
                    data.name,
                  )}/${encodeURIComponent(note.slug)}`}
                  prefetch={false}
                >
                  <span className="note-link__index" aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="note-link__title">{note.title}</span>
                  <span className="note-link__date">
                    {note.minutes} min{date ? ` · ${date}` : ""}
                  </span>
                  <NoteReadState library={data.library} folder={data.name} slug={note.slug} />
                </Link>
              </li>
            );
          })}
        </ul>
      </main>
    </>
  );
}
