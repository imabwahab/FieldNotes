import { describe, expect, it } from "vitest";
import { renameInProgress } from "@/lib/progress/rename";
import type { NoteProgressEntry, ProgressMap } from "@/lib/progress/store";

const entry = (library: string, folder: string, slug: string, pct: number, updatedAt = 1): NoteProgressEntry => ({
  library,
  folder,
  slug,
  title: slug,
  minutes: 10,
  pct,
  done: pct === 1,
  updatedAt,
});
const mapOf = (...entries: NoteProgressEntry[]): ProgressMap =>
  Object.fromEntries(entries.map((e) => [`${e.library}/${e.folder}/${e.slug}`, e]));

describe("renameInProgress", () => {
  const map = mapOf(
    entry("notes", "Backend", "be_01", 1),
    entry("notes", "Backend", "be_02", 0.4),
    entry("notes", "Docker", "intro", 0.2),
    entry("other", "Backend", "be_01", 0.9),
  );

  it("moves every note of a topic, in that library only", () => {
    const out = renameInProgress(map, { library: "notes", fromFolder: "Backend", toFolder: "Server" });
    expect(Object.keys(out).sort()).toEqual(
      ["notes/Docker/intro", "notes/Server/be_01", "notes/Server/be_02", "other/Backend/be_01"].sort(),
    );
    expect(out["notes/Server/be_01"]).toMatchObject({ folder: "Server", slug: "be_01", done: true });
  });

  it("moves one note", () => {
    const out = renameInProgress(map, {
      library: "notes",
      fromFolder: "Backend",
      toFolder: "Backend",
      fromSlug: "be_02",
      toSlug: "routing",
    });
    expect(out["notes/Backend/routing"]).toMatchObject({ slug: "routing", pct: 0.4 });
    expect(out["notes/Backend/be_02"]).toBeUndefined();
    expect(out["notes/Backend/be_01"]).toBeDefined();
  });

  it("keeps the furthest progress when the new address already had some", () => {
    const withTarget = { ...map, ...mapOf(entry("notes", "Server", "be_02", 0.7, 5)) };
    const out = renameInProgress(withTarget, { library: "notes", fromFolder: "Backend", toFolder: "Server" });
    expect(out["notes/Server/be_02"].pct).toBe(0.7);
  });
});
