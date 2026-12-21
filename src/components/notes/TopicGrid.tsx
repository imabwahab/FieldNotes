import Link from "next/link";
import { LuArrowRight } from "react-icons/lu";
import { accentVars } from "@/lib/accents";
import type { FolderSummary } from "@/lib/notes/types";
import { FolderProgress } from "@/components/progress/ProgressWidgets";

/** The landing page's grid of topic cards, one per folder. */
export function TopicGrid({ folders }: { folders: FolderSummary[] }) {
  return (
    <div className="folders-grid">
      {folders.map((folder) => (
        <TopicCard key={`${folder.library}/${folder.name}`} folder={folder} />
      ))}
    </div>
  );
}

function TopicCard({ folder }: { folder: FolderSummary }) {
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
      {/* The read-count readout + the progress bar along the card's foot. */}
      <FolderProgress library={folder.library} name={folder.name} count={folder.count} />
    </Link>
  );
}
