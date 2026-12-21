import { describe, expect, it } from "vitest";
import { noteExcerpt } from "@/lib/notes/parse";

describe("noteExcerpt", () => {
  it("takes the first prose paragraph and strips markdown", () => {
    const md = "## Intro\n\nA **bold** start with [a link](x.md) and `code`.\nSecond line.\n\nNext paragraph.";
    expect(noteExcerpt(md)).toBe("A bold start with a link and code. Second line.");
  });

  it("reads a blockquote lead", () => {
    expect(noteExcerpt("> **Why.** Because it matters.\n\n---")).toBe("Why. Because it matters.");
  });

  it("skips code fences, lists and tables", () => {
    const md = "```js\nconst a = 1;\n```\n\n- item\n\n| a | b |\n\nReal text here.";
    expect(noteExcerpt(md)).toBe("Real text here.");
  });

  it("cuts long text at a word boundary", () => {
    const out = noteExcerpt("word ".repeat(100), 60)!;
    expect(out.endsWith("…")).toBe(true);
    expect(out.length).toBeLessThanOrEqual(61);
    expect(out).not.toMatch(/\s…$/);
  });

  it("returns null with no prose", () => {
    expect(noteExcerpt("## Only a heading\n\n```\ncode\n```")).toBeNull();
  });
});
