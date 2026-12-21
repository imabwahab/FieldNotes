import { describe, expect, it } from "vitest";
import { planMove, type RepoTreeEntry } from "@/lib/github/move-plan";

const blob = (path: string, sha = `sha-${path}`): RepoTreeEntry => ({ path, mode: "100644", type: "blob", sha });
const dir = (path: string): RepoTreeEntry => ({ path, mode: "040000", type: "tree", sha: `tree-${path}` });

const tree = [
  blob("README.md"),
  dir("Backend"),
  blob("Backend/be_01.md"),
  blob("Backend/be_02.md"),
  dir("Backend/img"),
  blob("Backend/img/diagram.png"),
  dir("Docker"),
  blob("Docker/intro.md"),
  dir("Backend notes"),
  blob("Backend notes/other.md"),
];

describe("planMove", () => {
  it("moves a whole folder, nested files included, keeping blob shas", () => {
    const plan = planMove(tree, "Backend", "Server");
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.moved).toBe(3);
    expect(plan.changes).toContainEqual({ path: "Server/img/diagram.png", mode: "100644", type: "blob", sha: "sha-Backend/img/diagram.png" });
    expect(plan.changes).toContainEqual({ path: "Backend/be_01.md", mode: "100644", type: "blob", sha: null });
    // A sibling folder that merely shares the prefix is untouched.
    expect(plan.changes.some((c) => c.path.startsWith("Backend notes"))).toBe(false);
  });

  it("moves a single file", () => {
    const plan = planMove(tree, "Docker/intro.md", "Docker/getting-started.md");
    expect(plan).toEqual({
      ok: true,
      moved: 1,
      changes: [
        { path: "Docker/getting-started.md", mode: "100644", type: "blob", sha: "sha-Docker/intro.md" },
        { path: "Docker/intro.md", mode: "100644", type: "blob", sha: null },
      ],
    });
  });

  it("refuses to overwrite an existing folder or file", () => {
    expect(planMove(tree, "Backend", "Docker")).toEqual({ ok: false, reason: "exists" });
    expect(planMove(tree, "Backend/be_01.md", "Backend/be_02.md")).toEqual({ ok: false, reason: "exists" });
  });

  it("allows a case-only rename", () => {
    const plan = planMove(tree, "Backend", "backend");
    expect(plan.ok).toBe(true);
  });

  it("reports a missing source and a no-op", () => {
    expect(planMove(tree, "Kafka", "Streams")).toEqual({ ok: false, reason: "missing" });
    expect(planMove(tree, "Backend", "Backend")).toEqual({ ok: false, reason: "same" });
  });
});
