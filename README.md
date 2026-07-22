# Reader

A reading-first web app for the markdown notes you already keep in a GitHub repo —
your **single learning stop**. It is a **read-only lens** over your repo — never an
editor, never a database. You keep writing `.md` files and committing them exactly
as you do today; this app makes opening, rereading and *studying* them feel good.

The design goal is singular: opening a note should feel like reading a
[Josh Comeau](https://www.joshwcomeau.com) article — warm editorial typography, a
comfortable reading column, a real light/dark theme, and syntax-highlighted code
blocks treated as the star of the page.

## How it works

- **Your repo is the source of truth.** Notes are read live from the GitHub API, so
  a `git push` shows up here within about a minute — no rebuild, no sync.
- **The model mirrors your repo one-to-one.** Top-level **folders are topics**;
  the **`.md` files inside them are notes**. Root-level `.md` files (like a master
  index) are collected under a **General** topic, pinned first. Flat, no nesting.
- **One or many repos.** Point at a single repo (`GITHUB_OWNER`/`GITHUB_REPO`) or a
  list (`GITHUB_REPOS="me/notes@main=Notes, me/dsa-prep@main=DSA Prep"`). Each repo
  becomes its own **library** — its own dashboard section and URL space. A single
  repo looks exactly as before; the library chrome only appears with two or more.
- **Notes read in learning order** — a natural sort on file names, so numbered
  sequences (`be_01…be_30`) read as the course they were written to be, and `00_`
  index files float to the top of their topic.
- **Titles** come from each note's first `# H1`, falling back to frontmatter
  `title:`, then a tidied-up filename.
- **Dates** (optional) come from frontmatter (`date:`), falling back to the file's
  last-commit date on the reading page.
- **Relative links between notes** (e.g. from a master index) are rewritten to
  in-app routes, so your notes navigate as one connected library.

## The study layer

Everything you'd want from "one place to learn", without giving up the read-only
philosophy — all progress state lives in your browser's `localStorage`, per device:

- **⌘K / Ctrl K search** across every note title, topic and section heading;
  heading hits deep-link straight to the anchor. `/` works too.
- **Table of contents** on every note — a sticky rail with scroll-spy on wide
  screens, a collapsible "On this page" block on small ones.
- **Reading progress**: a thin accent bar tracks your place, notes remember how
  far you got, and a "resume where you left off" chip takes you back there.
- **Finished tracking**: reaching the end (or tapping "Mark as finished") ticks
  the note; topic cards show "12 of 30 read" bars; the landing page opens with a
  **Continue learning** strip of your most recent unfinished notes.
- **Reading time** ("~24 min") on every note and list row.
- **Previous / next** cards at the end of each note walk the topic in order.

## Getting started

```bash
npm install
cp .env.example .env.local   # then edit .env.local
npm run dev                  # http://localhost:3000
```

Minimum configuration in `.env.local`:

```bash
GITHUB_OWNER=your-username
GITHUB_REPO=my-notes
GITHUB_BRANCH=main
# Required for private repos; recommended for public ones (raises the API rate limit).
GITHUB_TOKEN=github_pat_...
```

Use a **fine-grained personal access token** with read-only **Contents** access to
the repo. Create one at <https://github.com/settings/tokens>. Public repos work with
no token at all, just at a lower rate limit.

If your notes live under a sub-folder of the repo (e.g. `notes/<topic>/<note>.md`),
set `GITHUB_ROOT_PATH=notes`. See `.env.example` for every option, including the
site title, tagline, and cache freshness.

## Design decisions

| Area | Choice |
| --- | --- |
| Framework | Next.js 15 (App Router) + React 19 + TypeScript |
| Read mode | Live GitHub API with ISR caching (~60s, configurable) |
| Layout | Landing/archive → note → back (a "book off the shelf") |
| Design language | Modern product — cool neutrals, glassy chrome, accent glows |
| UI / body font | **Inter** |
| Code font | **JetBrains Mono** |
| Markdown | `unified` (remark + rehype), GFM, raw HTML |
| Highlighting | **Shiki**, dual theme: **One Light** / **One Dark Pro** |
| Color | Restrained; one quiet accent per folder, in light & dark variants |
| Search | `/api/search-index` (titles + headings) + a dependency-free ⌘K palette |
| Progress | `localStorage` only — device-local, no accounts, repo untouched |

## Scripts

```bash
npm run dev        # start the dev server
npm run build      # production build
npm run start      # serve the production build
npm run typecheck  # tsc --noEmit
```

## What this app deliberately does not do

Reading only — no editing, creating, or deleting notes. No content database, no
accounts, no MDX or embedded widgets, no comments. Plain markdown, rendered
beautifully. Reading progress is a browser-local nicety, not data you could lose:
if this app disappeared tomorrow, your notes would still just be markdown in git.
