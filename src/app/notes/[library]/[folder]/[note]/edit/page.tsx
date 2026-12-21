import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getConfig, sourceById } from "@/lib/config";
import { decodeParam, getNote } from "@/lib/notes";
import { getFileForEdit } from "@/lib/github/api";
import { accentVars } from "@/lib/accents";
import { noteRoute } from "@/lib/repo-paths";
import { writesEnabled } from "@/lib/writes/access";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SetupNotice } from "@/components/layout/SetupNotice";
import { LoadError } from "@/components/layout/LoadError";
import { NoteEditor } from "@/components/notes/NoteEditor";

type Params = { library: string; folder: string; note: string };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { note } = await params;
  return { title: `Edit ${decodeParam(note)}`, robots: { index: false } };
}

/**
 * The editor for one note. The file is read fresh from GitHub (not from the
 * page cache) along with its sha, so the save can detect a newer commit.
 */
export default async function EditNotePage({ params }: { params: Promise<Params> }) {
  const cfg = getConfig();
  if (!cfg.ok) return <SetupNotice missing={cfg.missing} />;
  if (!writesEnabled(cfg.config)) notFound();

  const { library, folder, note } = await params;

  let file: { content: string; sha: string } | null = null;
  let meta: { library: string; folder: string; fileName: string; slug: string } | null = null;
  try {
    const loaded = await getNote(library, folder, note);
    const source = loaded ? sourceById(cfg.config, loaded.meta.library) : undefined;
    if (loaded && source) {
      meta = loaded.meta;
      file = await getFileForEdit(source, loaded.meta.path);
    }
  } catch (e) {
    return <LoadError title={cfg.config.siteTitle} error={e} />;
  }
  if (!meta || !file) notFound();

  return (
    <>
      <SiteHeader title={cfg.config.siteTitle} />
      <main id="content" className="page page--note" style={accentVars(meta.folder)}>
        <NoteEditor
          library={meta.library}
          folder={meta.folder}
          fileName={meta.fileName}
          initialContent={file.content}
          initialSha={file.sha}
          noteHref={noteRoute(meta.library, meta.folder, meta.slug)}
        />
      </main>
    </>
  );
}
