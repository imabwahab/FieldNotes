"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LuPencil, LuTrash2 } from "react-icons/lu";
import { writeJson } from "@/lib/writes/client";

/**
 * Edit / Delete for the note being read. Only rendered when writing is enabled
 * (signed in, GitHub App configured). Delete commits a removal to the repo, so
 * it asks first and names the file.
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

  const onDelete = async () => {
    if (!window.confirm(`Delete “${fileName}” from ${folder}?\n\nThis commits the deletion to your notes repo. You can still recover it from git history.`)) {
      return;
    }
    setBusy(true);
    const r = await writeJson("/api/notes", "DELETE", { library, folder, fileName });
    if (r.ok && r.data.href) {
      router.push(r.data.href);
      router.refresh();
      return;
    }
    setBusy(false);
    window.alert(r.data.error ?? "Couldn’t delete the note.");
  };

  return (
    <div className="note-actions">
      <Link href={editHref} className="md-copy" prefetch={false} aria-label="Edit this note" title="Edit this note">
        <LuPencil size={14} aria-hidden />
        <span className="md-copy__label">Edit</span>
      </Link>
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
    </div>
  );
}
