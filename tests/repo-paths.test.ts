import { describe, expect, it } from "vitest";
import {
  ROOT_FOLDER,
  isSafeRepoPath,
  notePath,
  validateFolderName,
  validateNoteFileName,
} from "@/lib/repo-paths";

describe("validateFolderName", () => {
  it("accepts ordinary topic names", () => {
    for (const name of ["System Design", "AWS core services", "DSA-prep_2", "C++", "Café"]) {
      expect(validateFolderName(name)).toBeNull();
    }
  });

  it("rejects anything that could escape or hide", () => {
    for (const name of ["", " padded", "padded ", ".github", "..", "a/b", "a\b", "con:x", "tab\tname", "x".repeat(121)]) {
      expect(validateFolderName(name)).not.toBeNull();
    }
  });
});

describe("validateNoteFileName", () => {
  it("accepts markdown files", () => {
    expect(validateNoteFileName("be_01 intro.md")).toBeNull();
    expect(validateNoteFileName("Notes.MD")).toBeNull();
  });

  it("rejects non-markdown, reserved and unsafe names", () => {
    for (const name of ["notes.txt", ".md", "README.md", "readme.MD", "../x.md", "a/b.md", ".hidden.md"]) {
      expect(validateNoteFileName(name)).not.toBeNull();
    }
  });
});

describe("notePath", () => {
  it("puts General notes at the notes root", () => {
    expect(notePath("", ROOT_FOLDER, "index.md")).toBe("index.md");
    expect(notePath("notes", ROOT_FOLDER, "index.md")).toBe("notes/index.md");
  });

  it("nests other topics one level deep", () => {
    expect(notePath("", "AWS", "s3.md")).toBe("AWS/s3.md");
    expect(notePath("notes", "AWS", "s3.md")).toBe("notes/AWS/s3.md");
  });
});

describe("isSafeRepoPath", () => {
  it("allows normal nested files", () => {
    expect(isSafeRepoPath(["images", "diagram.png"])).toBe(true);
  });

  it("refuses traversal, dot-directories and empty segments", () => {
    expect(isSafeRepoPath([])).toBe(false);
    expect(isSafeRepoPath(["..", "secret"])).toBe(false);
    expect(isSafeRepoPath([".git", "config"])).toBe(false);
    expect(isSafeRepoPath(["a", "", "b"])).toBe(false);
    expect(isSafeRepoPath(["a\..\b"])).toBe(false);
  });
});
