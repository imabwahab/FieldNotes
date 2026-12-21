/**
 * Plan a rename (move) inside a repo tree: which entries move where, as the
 * change list GitHub's "create a tree" endpoint takes. Pure, so the rules are
 * unit-tested without GitHub.
 *
 * `from` and `to` are repo-relative paths. A file moves on its own; a folder
 * moves with everything under it (notes, images, any nested files), so links
 * between a note and its images keep working.
 */

export type RepoTreeEntry = { path: string; mode: string; type: string; sha: string };

/** One entry for POST /git/trees: a path and its new blob, or sha null to delete it. */
export type TreeChange = { path: string; mode: string; type: string; sha: string | null };

export type MovePlan =
  | { ok: true; changes: TreeChange[]; moved: number }
  | { ok: false; reason: "same" | "missing" | "exists" };

const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

export function planMove(tree: RepoTreeEntry[], from: string, to: string): MovePlan {
  if (from === to) return { ok: false, reason: "same" };

  // Directories ("tree" entries) aren't moved themselves: git has no empty
  // folders, so moving every file under one moves the folder.
  const moving = tree.filter((e) => e.type !== "tree" && under(e.path, from));
  if (moving.length === 0) return { ok: false, reason: "missing" };

  // Never overwrite. A case-only rename ("backend" -> "Backend") is allowed:
  // the destination only "exists" because of the entries being moved.
  const movingPaths = new Set(moving.map((e) => e.path));
  if (tree.some((e) => under(e.path, to) && !movingPaths.has(e.path))) {
    return { ok: false, reason: "exists" };
  }

  const changes: TreeChange[] = [];
  for (const e of moving) {
    const dest = to + e.path.slice(from.length);
    changes.push({ path: dest, mode: e.mode, type: e.type, sha: e.sha });
    changes.push({ path: e.path, mode: e.mode, type: e.type, sha: null });
  }
  return { ok: true, changes, moved: moving.length };
}
