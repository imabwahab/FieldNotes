import GithubSlugger from "github-slugger";
import { describe, expect, it } from "vitest";
import { matchNote, queryTerms } from "@/lib/search-text";

const body = `Intro paragraph about caching.

## Load balancers

Round robin spreads **requests** evenly across servers.

\`\`\`js
// requests inside code count, but prose wins
const servers = [];
\`\`\`

### Sticky sessions

Sticky sessions pin a user's requests to one server.

## Load balancers

A second section with the same heading text.
`;

describe("matchNote", () => {
  it("requires every term", () => {
    expect(matchNote(body, queryTerms("sticky requests"))).not.toBeNull();
    expect(matchNote(body, queryTerms("sticky kubernetes"))).toBeNull();
    expect(matchNote(body, [])).toBeNull();
  });

  it("picks the line with the most distinct terms and links to its section", () => {
    const m = matchNote(body, queryTerms("sticky requests"))!;
    expect(m.snippet).toBe("Sticky sessions pin a user's requests to one server.");
    expect(m.headingId).toBe("sticky-sessions");
  });

  it("strips markdown from the snippet", () => {
    expect(matchNote(body, queryTerms("round robin"))!.snippet).toBe(
      "Round robin spreads requests evenly across servers.",
    );
  });

  it("returns null heading for matches above the first heading", () => {
    expect(matchNote(body, queryTerms("caching"))!.headingId).toBeNull();
  });

  it("gives duplicate headings the same de-duplicated slug rehype-slug does", () => {
    const slugger = new GithubSlugger();
    ["Load balancers", "Sticky sessions"].forEach((h) => slugger.slug(h));
    expect(matchNote(body, queryTerms("second section"))!.headingId).toBe(slugger.slug("Load balancers"));
  });

  it("counts every occurrence for ranking", () => {
    expect(matchNote(body, queryTerms("requests"))!.hits).toBe(3);
  });

  it("keeps long snippets short and centred on the match", () => {
    const long = `${"filler ".repeat(60)}needle ${"tail ".repeat(60)}`;
    const m = matchNote(long, ["needle"])!;
    expect(m.snippet.length).toBeLessThanOrEqual(162);
    expect(m.snippet).toContain("needle");
    expect(m.snippet.startsWith("…")).toBe(true);
  });
});
