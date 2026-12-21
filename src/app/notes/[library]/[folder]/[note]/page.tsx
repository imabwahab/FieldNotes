import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LuArrowLeft, LuArrowRight } from "react-icons/lu";
import { getConfig, sourceById } from "@/lib/config";
import { getNote, getNoteNeighbors, noteExcerpt, type LoadedNote, type NoteLink } from "@/lib/notes";
import { canonical, notePath } from "@/lib/site";
import { renderMarkdown } from "@/lib/markdown";
import { accentVars } from "@/lib/accents";
import { formatDate } from "@/lib/format";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SetupNotice } from "@/components/layout/SetupNotice";
import { LoadError } from "@/components/layout/LoadError";
import { NoteContent } from "@/components/notes/NoteContent";
import { CopyNoteButton } from "@/components/notes/CopyNoteButton";
import { Toc, TocInline } from "@/components/notes/Toc";
import { NoteProgress, MarkDoneButton } from "@/components/notes/NoteProgress";
import { NoteActions } from "@/components/notes/NoteActions";
import { writesEnabled } from "@/lib/writes/access";

type Params = { library: string; folder: string; note: string };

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

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const cfg = getConfig();
  if (!cfg.ok) return { title: "Setup" };
  const { library, folder, note } = await params;
  try {
    const loaded = await getNote(library, folder, note);
    if (loaded) {
      const { title, folder: topic } = loaded.meta;
      const description = noteExcerpt(loaded.markdown) ?? `${title}: notes on ${topic}.`;
      const path = notePath(loaded.meta.library, topic, loaded.meta.slug);
      return {
        title,
        description,
        ...canonical(path),
        openGraph: {
          type: "article",
          siteName: cfg.config.siteTitle,
          title,
          description,
          url: path,
          section: topic,
          ...(loaded.date ? { publishedTime: loaded.date } : {}),
        },
        twitter: { card: "summary", title, description },
      };
    }
  } catch {
    /* fall through to default */
  }
  return { title: "Note" };
}

export default async function NotePage({ params }: { params: Promise<Params> }) {
  const cfg = getConfig();
  if (!cfg.ok) return <SetupNotice missing={cfg.missing} />;

  const { library, folder, note } = await params;

  // GitHub being unreachable, rate limited, or holding a stale token are all
  // expected states that carry a fixable message, so they're caught and shown
  // in full chrome. notFound() throws too, so it stays outside the try.
  let loaded: LoadedNote | null = null;
  try {
    loaded = await getNote(library, folder, note);
  } catch (e) {
    return <LoadError title={cfg.config.siteTitle} error={e} />;
  }
  if (!loaded) notFound();

  // Relative images/links resolve against the note's own source repo. With
  // credentials configured (i.e. possibly a private repo) they go through the
  // authenticated file proxy; the browser can't fetch private raw URLs itself.
  const source = sourceById(cfg.config, loaded.meta.library);
  const rawBase = !source
    ? undefined
    : cfg.config.app || cfg.config.token
      ? `/api/files/${encodeURIComponent(source.id)}`
      : `https://raw.githubusercontent.com/${source.owner}/${source.repo}/${source.branch}`;
  const baseDir = loaded.meta.path.split("/").slice(0, -1).join("/");

  // Render the body and resolve the prev/next links in parallel. Neighbours
  // fetch only the two adjacent notes' titles — never the whole folder — so
  // opening a note stays fast even in a large topic.
  const [{ html, headings }, { prev, next }] = await Promise.all([
    renderMarkdown(loaded.markdown, {
      rawBase,
      baseDir,
      rootPath: source?.rootPath ?? "",
      library: loaded.meta.library,
    }),
    // Prev/next are decoration. A hiccup fetching two neighbouring titles
    // shouldn't take down the note you're actually trying to read.
    getNoteNeighbors(loaded.meta.library, loaded.meta.folder, loaded.meta.slug).catch(() => ({
      prev: null,
      next: null,
    })),
  ]);

  const folderHref = `/notes/${encodeURIComponent(loaded.meta.library)}/${encodeURIComponent(
    loaded.meta.folder,
  )}`;
  const noteHref = `${folderHref}/${encodeURIComponent(loaded.meta.slug)}`;
  const date = formatDate(loaded.date);
  const canWrite = writesEnabled(cfg.config);
  const noteRef = {
    library: loaded.meta.library,
    folder: loaded.meta.folder,
    slug: loaded.meta.slug,
    title: loaded.meta.title,
    minutes: loaded.meta.minutes,
  };

  // Article structured data, so search results can show the topic and date.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: loaded.meta.title,
    articleSection: loaded.meta.folder,
    timeRequired: `PT${loaded.meta.minutes}M`,
    ...(loaded.date ? { datePublished: loaded.date } : {}),
    description: noteExcerpt(loaded.markdown) ?? undefined,
  };

  return (
    <>
      <script
        type="application/ld+json"
        // "<" is escaped so note text can never close the script tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <SiteHeader title={cfg.config.siteTitle} />
      <main id="content" className="page page--note" style={accentVars(loaded.meta.folder)}>
        <NoteProgress note={noteRef} />
        <div className="note-layout">
          <article className="note">
            <div className="note__back">
              <Link href={folderHref} className="back-link" prefetch={false}>
                <LuArrowLeft size={16} aria-hidden /> {loaded.meta.folder}
              </Link>
              <div className="note__tools">
                {canWrite ? (
                  <NoteActions
                    library={loaded.meta.library}
                    folder={loaded.meta.folder}
                    fileName={loaded.meta.fileName}
                    editHref={`${noteHref}/edit`}
                  />
                ) : null}
                <CopyNoteButton href={`${noteHref}/raw`} />
              </div>
            </div>

            <header className="note__header">
              <div className="note__meta">
                <Link href={folderHref} className="note__topic" prefetch={false}>
                  {loaded.meta.folder}
                </Link>
                {date ? (
                  <>
                    <span className="note__sep" aria-hidden="true">
                      ·
                    </span>
                    <time className="note__date" dateTime={loaded.date ?? undefined}>
                      {date}
                    </time>
                  </>
                ) : null}
                <span className="note__minutes">{loaded.meta.minutes} min read</span>
              </div>
              <h1 className="note__title">{loaded.meta.title}</h1>
            </header>

            <TocInline headings={headings} />
            <NoteContent html={html} />
            <MarkDoneButton note={noteRef} />
            <NoteFooterNav library={loaded.meta.library} folder={loaded.meta.folder} prev={prev} next={next} />
          </article>

          <Toc headings={headings} />
        </div>
      </main>
    </>
  );
}

/** Previous / next note within the topic, in learning order. */
function NoteFooterNav({
  library,
  folder,
  prev,
  next,
}: {
  library: string;
  folder: string;
  prev: NoteLink | null;
  next: NoteLink | null;
}) {
  if (!prev && !next) return null;
  const href = (slug: string) =>
    `/notes/${encodeURIComponent(library)}/${encodeURIComponent(folder)}/${encodeURIComponent(slug)}`;
  return (
    <nav className="note-nav" aria-label="More in this topic">
      {prev ? (
        <Link className="note-nav__card note-nav__card--prev" href={href(prev.slug)} prefetch={false}>
          <span className="note-nav__dir">
            <LuArrowLeft size={14} aria-hidden /> Previous
          </span>
          <span className="note-nav__title">{prev.title}</span>
        </Link>
      ) : (
        <span aria-hidden="true" />
      )}
      {next ? (
        <Link className="note-nav__card note-nav__card--next" href={href(next.slug)} prefetch={false}>
          <span className="note-nav__dir">
            Next <LuArrowRight size={14} aria-hidden />
          </span>
          <span className="note-nav__title">{next.title}</span>
        </Link>
      ) : (
        <span aria-hidden="true" />
      )}
    </nav>
  );
}
