"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LuFilePen, LuPencil, LuTrash2 } from "react-icons/lu";
import { writeJson } from "@/lib/writes/client";
import { confirmAction, notify } from "@/lib/notify";
import { moveProgress } from "@/lib/progress/store";
import { renameInProgress, type ProgressRename } from "@/lib/progress/rename";
import { RenameDialog } from "@/components/notes/RenameDialog";

/**
 * Edit / Rename / Delete for the note being read. Only rendered when writing is enabled
 * (signed in, GitHub App configured). Delete commits a removal to the repo, so
 * it asks first (a confirm toast) and names the file.
 */
export function NoteActions({
  library,
  folder,
  fileName,
  editHref,
}: {
  library: string;
  folder: string;
  fileName: string;
  editHref: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const stem = fileName.replace(/\.md$/i, "");

  const onRename = async (newStem: string): Promise<string | null> => {
    const newFileName = `${newStem.replace(/\.md$/i, "")}.md`;
    const r = await writeJson<{ progress: ProgressRename }>("/api/notes/rename", "POST", {
      kind: "note",
      library,
      folder,
      fileName,
      newFileName,
    });
    if (!r.ok || !r.data.href) return r.data.error ?? "Couldn’t rename the note.";
    moveProgress((map) => renameInProgress(map, r.data.progress));
    setRenaming(false);
    notify.success(`Renamed to ${newFileName}`);
    router.replace(r.data.href);
    router.refresh();
    return null;
  };

  const onDelete = async () => {
    const ok = await confirmAction({
      title: `Delete “${fileName}” from ${folder}?`,
      description: "This commits the deletion to your notes repo. You can still recover it from git history.",
      confirmLabel: "Delete",
    });
    if (!ok) return;
    setBusy(true);
    const r = await writeJson("/api/notes", "DELETE", { library, folder, fileName });
    if (r.ok && r.data.href) {
      notify.success(`Deleted “${fileName}”`);
      router.push(r.data.href);
      router.refresh();
      return;
    }
    setBusy(false);
    notify.error("Couldn’t delete the note", { description: r.data.error });
  };

  return (
    <div className="note-actions">
      <Link href={editHref} className="md-copy" prefetch={false} aria-label="Edit this note" title="Edit this note">
        <LuPencil size={14} aria-hidden />
        <span className="md-copy__label">Edit</span>
      </Link>
      <button
        type="button"
        className="md-copy"
        onClick={() => setRenaming(true)}
        disabled={busy}
        aria-label="Rename this note's file"
        title="Rename this note's file"
      >
        <LuFilePen size={14} aria-hidden />
        <span className="md-copy__label">Rename</span>
      </button>
      <button
        type="button"
        className="md-copy md-copy--danger"
        onClick={onDelete}
        disabled={busy}
        aria-label="Delete this note"
        title="Delete this note"
      >
        <LuTrash2 size={14} aria-hidden />
        <span className="md-copy__label">{busy ? "Deleting…" : "Delete"}</span>
      </button>
      {renaming ? (
        <RenameDialog
          title="Rename note"
          label="File name"
          initialValue={stem}
          suffix=".md"
          hint="This renames the file and its address. The title shown comes from the note's first heading, so it stays the same."
          onSubmit={onRename}
          onClose={() => setRenaming(false)}
        />
      ) : null}
    </div>
  );
}
