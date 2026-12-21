"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LuArrowLeft, LuEye, LuLoaderCircle, LuPencil, LuSave } from "react-icons/lu";
import { NoteContent } from "@/components/notes/NoteContent";
import { writeJson } from "@/lib/writes/client";
import { confirmAction, notify } from "@/lib/notify";

type Props = {
  library: string;
  folder: string;
  fileName: string;
  /** The file exactly as it is in the repo, frontmatter and H1 included. */
  initialContent: string;
  /** Blob sha of that version; saving against a newer one is a conflict. */
  initialSha: string;
  noteHref: string;
};

type Status =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "conflict" };

/**
 * A plain markdown editor for one note. Write / Preview tabs (the preview runs
 * through the real rendering pipeline), Ctrl/⌘+S to save, and a guard against
 * leaving with unsaved changes. Saving is one commit; if the note changed on
 * GitHub since it was opened, the save is refused rather than overwriting it.
 */
export function NoteEditor({ library, folder, fileName, initialContent, initialSha, noteHref }: Props) {
  const router = useRouter();
  const [content, setContent] = useState(initialContent);
  const [saved, setSaved] = useState(initialContent);
  const [sha, setSha] = useState(initialSha);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [preview, setPreview] = useState<{ html: string; for: string } | null>(null);
  const [previewError, setPreviewError] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const dirty = content !== saved;
  const leaving = useRef(false);

  // Warn before closing the tab or reloading with unsaved work.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!dirty || leaving.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const save = useCallback(
    async (andClose: boolean) => {
      if (status.kind === "saving") return;
      if (!dirty) {
        if (andClose) router.push(noteHref);
        return;
      }
      setStatus({ kind: "saving" });
      const r = await writeJson<{ sha: string }>("/api/notes", "PUT", { library, folder, fileName, content, sha });
      if (r.ok) {
        setSha(r.data.sha);
        setSaved(content);
        setStatus({ kind: "idle" });
        notify.success("Saved", { description: `Committed ${fileName} to your notes repo.` });
        if (andClose) {
          leaving.current = true;
          router.push(noteHref);
          router.refresh();
        }
        return;
      }
      if (r.data.conflict) {
        // Explained inline under the toolbar, where the reload link lives.
        setStatus({ kind: "conflict" });
        notify.error("Save blocked: this note changed on GitHub");
      } else {
        setStatus({ kind: "idle" });
        notify.error("Couldn’t save the note", { description: r.data.error ?? "Save failed." });
      }
    },
    [content, dirty, fileName, folder, library, noteHref, router, sha, status.kind],
  );

  // Ctrl/⌘+S saves without leaving.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void save(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save]);

  // Render the preview when its tab opens (and only if the text changed since).
  useEffect(() => {
    if (tab !== "preview" || preview?.for === content) return;
    let cancelled = false;
    setPreviewError(false);
    writeJson<{ html: string }>("/api/notes/preview", "POST", { library, folder, fileName, content }).then((r) => {
      if (cancelled) return;
      if (r.ok) setPreview({ html: r.data.html, for: content });
      else setPreviewError(true);
    });
    return () => {
      cancelled = true;
    };
  }, [tab, content, preview?.for, library, folder, fileName]);

  const cancel = async () => {
    if (
      dirty &&
      !(await confirmAction({
        title: "Discard your unsaved changes?",
        description: "Your edits to this note haven’t been saved.",
        confirmLabel: "Discard",
        cancelLabel: "Keep editing",
      }))
    ) {
      return;
    }
    leaving.current = true;
    router.push(noteHref);
  };

  return (
    <div className="editor">
      <div className="note__back">
        <button type="button" className="back-link back-link--button" onClick={() => void cancel()}>
          <LuArrowLeft size={16} aria-hidden /> Back to note
        </button>
        <span className="editor__file" title={`${folder}/${fileName}`}>
          {folder} / <strong>{fileName}</strong>
          {dirty ? <span className="editor__dirty"> · unsaved</span> : null}
        </span>
      </div>

      <div className="editor__bar">
        <div className="editor__tabs" role="tablist" aria-label="Editor mode">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "write"}
            className={`editor__tab${tab === "write" ? " is-active" : ""}`}
            onClick={() => setTab("write")}
          >
            <LuPencil size={14} aria-hidden /> Write
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "preview"}
            className={`editor__tab${tab === "preview" ? " is-active" : ""}`}
            onClick={() => setTab("preview")}
          >
            <LuEye size={14} aria-hidden /> Preview
          </button>
        </div>
        <div className="editor__actions">
          <button type="button" className="finish-btn" onClick={() => void save(false)} disabled={status.kind === "saving" || !dirty}>
            {status.kind === "saving" ? <LuLoaderCircle size={15} className="auth__spin" aria-hidden /> : <LuSave size={15} aria-hidden />}
            Save
          </button>
          <button type="button" className="btn-primary" onClick={() => void save(true)} disabled={status.kind === "saving"}>
            Save &amp; close
          </button>
        </div>
      </div>

      {status.kind === "conflict" ? (
        <p className="form-error" role="alert">
          This note changed on GitHub after you opened it, so saving would overwrite that change. Copy your text, then{" "}
          <a href={`${noteHref}/edit`} onClick={() => (leaving.current = true)}>
            reload the editor
          </a>{" "}
          and reapply it.
        </p>
      ) : null}

      {tab === "write" ? (
        <textarea
          className="editor__text"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          spellCheck
          aria-label={`Markdown source of ${fileName}`}
          autoFocus
        />
      ) : (
        <div className="editor__preview">
          {previewError ? (
            <p className="palette__status">Couldn’t render the preview.</p>
          ) : preview?.for === content ? (
            <NoteContent html={preview.html} />
          ) : (
            <p className="palette__status">
              <LuLoaderCircle size={15} aria-hidden className="palette__spinner" /> Rendering…
            </p>
          )}
        </div>
      )}
      <p className="editor__hint">Markdown, with optional frontmatter. Ctrl/⌘ + S saves. Each save is one commit.</p>
    </div>
  );
}
