# Fieldnotes

A reading-first web app for the markdown notes you already keep in a GitHub repo —
your **single learning stop**. It's a **read-only lens** over your repo: never an
editor, never a content database. You keep writing `.md` files and committing them
exactly as you do today; this app makes opening, rereading and *studying* them feel
good.

The design goal is singular: opening a note should feel like reading a well-made
docs site — a crisp, modern product surface with a comfortable reading column, a
real light/dark theme, and syntax-highlighted code blocks treated as the star of
the page. (The site name and brand mark are yours to set — it ships as
"Fieldnotes".)

## How it works

- **Your repo is the source of truth.** Notes are read live from the GitHub API, so
  a `git push` shows up here within a few minutes — no rebuild, no sync step.
- **The model mirrors your repo one-to-one.** Top-level **folders are topics**; the
  **`.md` files inside them are notes**. Root-level `.md` files (like a master index)
  are collected under a **General** topic, pinned first. Flat, no nesting.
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

Everything you'd want from "one place to learn":

- **⌘K / Ctrl K search** across every note title, topic and section heading; heading
  hits deep-link straight to the anchor. `/` opens it too.
- **Table of contents** on every note — a sticky rail with scroll-spy on wide
  screens, a collapsible "On this page" block on small ones.
- **Reading progress**: a thin accent bar tracks your place, notes remember how far
  you got, and a "resume where you left off" chip takes you back there.
- **Finished tracking**: reaching the end (or tapping "Mark as finished") ticks the
  note; topic cards fill up as you read; the landing page opens with a **Continue
  learning** strip and a running "N of M read · ~H h left" stat line.
- **Reading time** ("~24 min") on every note and list row.
- **Previous / next** cards at the end of each note walk the topic in order.

## Reading progress & sync

Progress lives in your browser's `localStorage` by default — device-local, instant,
and never written back to your repo. To make it **durable and synced across your
devices**, point at an [Upstash Redis](https://upstash.com) database (its free tier
is plenty; Vercel KV works too):

```bash
UPSTASH_REDIS_REST_URL=https://xxx.upstash.io
UPSTASH_REDIS_REST_TOKEN=...
# PROGRESS_NAMESPACE=   # optional; all devices sharing this value sync together
```

localStorage stays the fast offline layer; an `/api/progress` route mirrors it to
KV (pull on load, debounced push on change), merging forward-only so no device
loses ground. With no KV configured it degrades to a silent no-op — localStorage
only, nothing breaks.

## Access (optional password gate)

By default the site is open. Set a password to put the whole thing — pages **and**
API — behind a branded login page, which is the simplest way to keep a public
deployment private for one person:

```bash
SITE_PASSWORD=your-password
```

A signed, HTTP-only session cookie (HMAC-keyed by the password) is checked in
middleware; unauthenticated visitors are redirected to `/login`. Leave it unset for
local development. Changing the password signs every device out.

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
set `GITHUB_ROOT_PATH=notes`. See `.env.example` for every option — multi-repo
libraries, KV sync, the password gate, site title/tagline, and cache freshness.

## Deploying

Deploys cleanly to Vercel: push to GitHub, import the repo, and re-enter your env
vars in the Vercel dashboard (your `.env.local` is gitignored and does **not** carry
over). Because it becomes a public URL, set `SITE_PASSWORD` to lock it behind the
login page, and set the Upstash vars so progress persists in production. Env changes
take effect on the next deploy.

## Design decisions

| Area | Choice |
| --- | --- |
| Framework | Next.js 15 (App Router) + React 19 + TypeScript |
| Read mode | Live GitHub API with ISR caching (~5 min, configurable) |
| Design language | Modern product — cool neutrals, glassy chrome, accent glows |
| UI / body font | **Inter** |
| Code font | **JetBrains Mono** |
| Markdown | `unified` (remark + rehype), GFM, raw HTML |
| Highlighting | **Shiki** — code panels stay dark in both themes so code pops |
| Color | One quiet accent per topic, in light & dark variants |
| Search | `/api/search-index` (titles + headings) + a dependency-free ⌘K palette |
| Progress | `localStorage`, optionally synced to Upstash KV — repo untouched |
| Auth | Optional `SITE_PASSWORD` → signed-cookie session, no accounts |

No SDKs for the external services — the GitHub, Upstash, and auth layers all use
plain `fetch` / Web Crypto, so there's little to install and less to break.

## Scripts

```bash
npm run dev        # start the dev server
npm run build      # production build
npm run start      # serve the production build
npm run typecheck  # tsc --noEmit
```

## What this app deliberately does not do

Reading only — no editing, creating, or deleting notes. No content database, no user
accounts (the optional gate is a single shared password), no MDX or embedded
widgets, no comments. Plain markdown, rendered beautifully. Reading progress is a
convenience layer, never the source of truth: if this app disappeared tomorrow, your
notes would still just be markdown in git.
