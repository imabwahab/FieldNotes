"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LuFolderPen } from "react-icons/lu";
import { writeJson } from "@/lib/writes/client";
import { notify } from "@/lib/notify";
import { moveProgress } from "@/lib/progress/store";
import { renameInProgress, type ProgressRename } from "@/lib/progress/rename";
import { RenameDialog } from "@/components/notes/RenameDialog";

/**
 * "Rename topic" on a folder page. Renames the folder in the repo, with every
 * note and image inside it, as one commit; then moves this device's reading
 * progress and opens the topic at its new address.
 */
export function RenameTopic({ library, folder }: { library: string; folder: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const rename = async (newFolder: string): Promise<string | null> => {
    const r = await writeJson<{ progress: ProgressRename }>("/api/notes/rename", "POST", {
      kind: "folder",
      library,
      folder,
      newFolder,
    });
    if (!r.ok || !r.data.href) return r.data.error ?? "Couldn’t rename the topic.";
    moveProgress((map) => renameInProgress(map, r.data.progress));
    setOpen(false);
    notify.success(`Renamed “${folder}” to “${newFolder}”`);
    router.replace(r.data.href);
    router.refresh();
    return null;
  };

  return (
    <>
      <button type="button" className="md-copy" onClick={() => setOpen(true)}>
        <LuFolderPen size={14} aria-hidden />
        <span className="md-copy__label">Rename topic</span>
      </button>
      {open ? (
        <RenameDialog
          title="Rename topic"
          label="Topic name"
          initialValue={folder}
          hint="Every note and image in this topic moves with it. Links to these notes from other topics will need updating."
          onSubmit={rename}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
