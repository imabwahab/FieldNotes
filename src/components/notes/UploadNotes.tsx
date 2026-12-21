"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LuCheck, LuFileText, LuLoaderCircle, LuTriangleAlert, LuUpload, LuX } from "react-icons/lu";
import { writeJson } from "@/lib/writes/client";

export type UploadLibrary = { id: string; label: string; folders: string[] };

type Item = {
  key: string;
  name: string;
  size: number;
  content: string;
  state: "ready" | "uploading" | "done" | "exists" | "error";
  message?: string;
  href?: string;
};

const NEW_TOPIC = "\u0000new";
const MAX_BYTES = 1024 * 1024;

/**
 * "Upload notes": pick or drop .md files, choose a topic (or name a new one),
 * and each file is committed to the notes repo. A file that already exists is
 * held back with a "Replace" option instead of being overwritten silently.
 */
export function UploadNotes({
  libraries,
  defaultLibrary,
  defaultFolder,
}: {
  libraries: UploadLibrary[];
  defaultLibrary: string;
  defaultFolder?: string;
}) {
  const router = useRouter();
  const ids = useId();
  const [open, setOpen] = useState(false);
  const [library, setLibrary] = useState(defaultLibrary);
  const folders = libraries.find((l) => l.id === library)?.folders ?? [];
  const [folder, setFolder] = useState(defaultFolder ?? folders[0] ?? NEW_TOPIC);
  const [newTopic, setNewTopic] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const changed = useRef(false);

  const targetFolder = folder === NEW_TOPIC ? newTopic.trim() : folder;

  // Esc closes; page scroll is locked while open.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) close();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, busy]);

  function close() {
    setOpen(false);
    setItems([]);
    setDragging(false);
    // Show the new notes in whatever page is underneath.
    if (changed.current) router.refresh();
    changed.current = false;
  }

  async function addFiles(list: FileList | null) {
    if (!list) return;
    const added: Item[] = [];
    for (const file of Array.from(list)) {
      const base: Omit<Item, "content" | "state"> = { key: `${file.name}-${file.size}-${file.lastModified}`, name: file.name, size: file.size };
      if (!/\.md$/i.test(file.name)) {
        added.push({ ...base, content: "", state: "error", message: "Only .md files can be uploaded." });
      } else if (file.size > MAX_BYTES) {
        added.push({ ...base, content: "", state: "error", message: "Larger than 1 MB." });
      } else {
        added.push({ ...base, content: await file.text(), state: "ready" });
      }
    }
    setItems((prev) => [...prev.filter((p) => !added.some((a) => a.key === p.key)), ...added]);
  }

  const update = (key: string, patch: Partial<Item>) =>
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));

  async function uploadOne(item: Item, overwrite: boolean) {
    update(item.key, { state: "uploading", message: undefined });
    const r = await writeJson("/api/notes", "POST", {
      library,
      folder: targetFolder,
      fileName: item.name,
      content: item.content,
      overwrite,
    });
    if (r.ok) {
      changed.current = true;
      update(item.key, { state: "done", href: r.data.href, message: r.data.unchanged ? "Already up to date" : undefined });
    } else if (r.data.exists) {
      update(item.key, { state: "exists", message: "A note with this name already exists." });
    } else {
      update(item.key, { state: "error", message: r.data.error });
    }
  }

  async function uploadAll() {
    setBusy(true);
    // One at a time: each upload is a commit, and parallel commits to the same
    // branch race each other.
    for (const item of items) {
      if (item.state === "ready") await uploadOne(item, false);
    }
    setBusy(false);
  }

  async function replace(item: Item) {
    setBusy(true);
    await uploadOne(item, true);
    setBusy(false);
  }

  const ready = items.filter((i) => i.state === "ready").length;
  const topicError = folder === NEW_TOPIC && !targetFolder ? "Name the new topic." : null;

  return (
    <>
      <button type="button" className="md-copy" onClick={() => setOpen(true)}>
        <LuUpload size={14} aria-hidden />
        <span className="md-copy__label">Upload notes</span>
      </button>

      {open ? (
        <div
          className="palette-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !busy) close();
          }}
        >
          <div className="palette upload" role="dialog" aria-modal="true" aria-labelledby={`${ids}-title`}>
            <div className="upload__head">
              <h2 id={`${ids}-title`} className="upload__title">
                Upload notes
              </h2>
              <button type="button" className="upload__close" onClick={close} disabled={busy} aria-label="Close">
                <LuX size={18} aria-hidden />
              </button>
            </div>

            <div className="upload__body">
              {libraries.length > 1 ? (
                <label className="upload__field">
                  <span>Library</span>
                  <select
                    className="auth__input"
                    value={library}
                    disabled={busy}
                    onChange={(e) => {
                      setLibrary(e.target.value);
                      setFolder(libraries.find((l) => l.id === e.target.value)?.folders[0] ?? NEW_TOPIC);
                    }}
                  >
                    {libraries.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              <label className="upload__field">
                <span>Topic</span>
                <select className="auth__input" value={folder} disabled={busy} onChange={(e) => setFolder(e.target.value)}>
                  {folders.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                  <option value={NEW_TOPIC}>+ New topic…</option>
                </select>
              </label>
              {folder === NEW_TOPIC ? (
                <label className="upload__field">
                  <span>New topic name</span>
                  <input
                    className="auth__input"
                    value={newTopic}
                    disabled={busy}
                    onChange={(e) => setNewTopic(e.target.value)}
                    placeholder="e.g. System Design"
                    autoFocus
                  />
                </label>
              ) : null}

              <div
                className={`upload__drop${dragging ? " is-dragging" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  void addFiles(e.dataTransfer.files);
                }}
              >
                <LuUpload size={22} aria-hidden />
                <p>
                  Drop <code>.md</code> files here, or{" "}
                  <button type="button" className="upload__browse" onClick={() => inputRef.current?.click()} disabled={busy}>
                    choose files
                  </button>
                </p>
                <input
                  ref={inputRef}
                  type="file"
                  accept=".md,text/markdown"
                  multiple
                  hidden
                  onChange={(e) => {
                    void addFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
              </div>

              {items.length > 0 ? (
                <ul className="upload__list">
                  {items.map((it) => (
                    <li key={it.key} className={`upload__item is-${it.state}`}>
                      <span className="upload__icon" aria-hidden>
                        {it.state === "uploading" ? (
                          <LuLoaderCircle size={15} className="palette__spinner" />
                        ) : it.state === "done" ? (
                          <LuCheck size={15} />
                        ) : it.state === "error" || it.state === "exists" ? (
                          <LuTriangleAlert size={15} />
                        ) : (
                          <LuFileText size={15} />
                        )}
                      </span>
                      <span className="upload__name">
                        {it.state === "done" && it.href ? (
                          <Link href={it.href} prefetch={false} onClick={close}>
                            {it.name}
                          </Link>
                        ) : (
                          it.name
                        )}
                        {it.message ? <span className="upload__msg">{it.message}</span> : null}
                      </span>
                      {it.state === "exists" ? (
                        <button type="button" className="upload__replace" onClick={() => void replace(it)} disabled={busy}>
                          Replace
                        </button>
                      ) : it.state === "ready" || it.state === "error" ? (
                        <button
                          type="button"
                          className="upload__remove"
                          aria-label={`Remove ${it.name}`}
                          disabled={busy}
                          onClick={() => setItems((prev) => prev.filter((p) => p.key !== it.key))}
                        >
                          <LuX size={14} aria-hidden />
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            <div className="upload__foot">
              <span className="upload__note">
                {topicError ?? `Each file becomes one commit in ${targetFolder || "the topic"}.`}
              </span>
              <button
                type="button"
                className="btn-primary"
                onClick={() => void uploadAll()}
                disabled={busy || ready === 0 || Boolean(topicError)}
              >
                {busy ? <LuLoaderCircle size={15} className="auth__spin" aria-hidden /> : <LuUpload size={15} aria-hidden />}
                Upload{ready > 0 ? ` ${ready}` : ""}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
