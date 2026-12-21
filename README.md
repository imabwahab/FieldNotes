# Fieldnotes

A reading-first web app for the markdown notes you already keep in a GitHub repo —
your **single learning stop**. Your repo stays the source of truth — this app is
never a content database. You keep writing `.md` files and committing them exactly
as you do today; this app makes opening, rereading and *studying* them feel good.
When you're signed in, you can also upload, edit and delete notes from the browser,
and each change lands in your repo as an ordinary commit.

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
- **Images and other files** committed next to a note load through the app's own
  GitHub credentials (`/api/files/…`), so they work in private repos too.

## The study layer

Everything you'd want from "one place to learn":

- **⌘K / Ctrl K search** across every note title, topic and section heading, plus
  the full text of every note (matches show a snippet and jump to the section they
  are in). `/` opens it too.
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
local development. Changing the password signs every device out. Add
`SITE_USERNAME=you` to ask for a username as well. Failed sign-ins are slowed down
to make guessing impractical.

## Writing from the browser

With `SITE_PASSWORD` set and the GitHub App given **Contents: Read and write**,
signed-in visitors get:

- **Upload notes** on the home page and on every topic: drop in `.md` files, pick a
  topic or name a new one. A file that already exists is held back with a
  **Replace** option rather than overwritten.
- **Edit** on every note: a markdown editor with a live preview (Ctrl/⌘ + S saves).
  If the note changed on GitHub after you opened it, the save is refused instead of
  overwriting that change.
- **Delete** on every note, after a confirmation.
- **Rename topic** on every topic page: the folder moves with every note and image
  in it, in a single commit, so it can never end up half-renamed. (**General**, the
  notes at the top of the repo, can't be renamed.)
- **Rename** on every note: changes the file name and so its address. The title
  shown still comes from the note's first heading.

Reading progress follows a renamed topic or note, on this device and in the synced
copy. Links to a renamed note from *other* notes aren't rewritten, so update those.

Each action is one commit (for example `Add Topic/note.md via Fieldnotes`) by the
GitHub App, so everything stays in git history. Writes require a valid session and
a same-origin request, and paths are built only from validated topic and file
names. Without a password the site never offers to write.

## Instant updates (optional)

By default, new commits show up within `REVALIDATE_SECONDS`. To make a `git push`
appear straight away, let GitHub tell the site:

1. Pick a long random string and set it as `GITHUB_WEBHOOK_SECRET` (in Vercel too).
2. In the GitHub App's settings, tick **Webhook → Active**, set the URL to
   `https://<your-site>/api/github/webhook` and the secret to the same string.
3. Under **Permissions & events → Subscribe to events**, tick **Push**.

The route checks GitHub's signature on every call. Uploads and edits made in the
app refresh the site on their own, webhook or not.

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
GITHUB_APP_ID=1234567
GITHUB_APP_INSTALLATION_ID=12345678
GITHUB_APP_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----
...
-----END RSA PRIVATE KEY-----"
```

Public repos work with no credentials at all, just at a lower rate limit.

### Access to your notes repo

**Recommended: a GitHub App.** Its private key never expires, and the app swaps it
for a one-hour access token on its own, so there is nothing to rotate.

1. **Settings → Developer settings → GitHub Apps → New GitHub App.** Give it any
   name and use your site URL as the homepage. Untick **Webhook → Active**.
2. Under **Repository permissions**, set **Contents** to **Read-only** (or
   **Read and write** if you plan to upload notes from the site). Leave the rest at
   *No access*. Choose **Only on this account**, then create the app.
3. Copy the **App ID** from the app's *General* page. (The Client ID isn't used.)
4. At the bottom of that page, **Generate a private key**. Keep the downloaded
   `.pem` outside this repo.
5. **Install App**, choose **Only select repositories**, and pick your notes
   repo(s). The number at the end of the resulting URL
   (`…/installations/12345678`) is the **Installation ID**.

To replace the key, generate a new one, update `GITHUB_APP_PRIVATE_KEY`, redeploy,
and then delete the old key. Both keys work in the meantime.

**Alternative: a personal access token.** Set `GITHUB_TOKEN` to a fine-grained token
with read-only **Contents** access
(<https://github.com/settings/tokens>). It's quicker to set up, but it expires and
must be rotated. When the GitHub App values are set, `GITHUB_TOKEN` is ignored.

If your notes live under a sub-folder of the repo (e.g. `notes/<topic>/<note>.md`),
set `GITHUB_ROOT_PATH=notes`. See `.env.example` for every option — multi-repo
libraries, KV sync, the password gate, site title/tagline, and cache freshness.

## Deploying

Deploys cleanly to Vercel: push to GitHub, import the repo, and re-enter your env
vars in the Vercel dashboard (your `.env.local` is gitignored and does **not** carry
over). Because it becomes a public URL, set `SITE_PASSWORD` to lock it behind the
login page, and set the Upstash vars so progress persists in production. Env changes
take effect on the next deploy.

**Search engines.** With `SITE_PASSWORD` set, the site is private: every page says
`noindex` and `robots.txt` disallows everything. With the gate off, notes are
indexable, with real descriptions (each note's first paragraph), Open Graph tags,
Article structured data and a `/sitemap.xml`. Set `NEXT_PUBLIC_SITE_URL` to your
public URL so canonical links and the sitemap use absolute addresses (on Vercel it
falls back to the project's production URL).

**Caching.** Topic and note pages are cached as HTML after their first visit and
refreshed in the background every `REVALIDATE_SECONDS`, or right away when the push
webhook fires, so markdown rendering and code highlighting don't run on every view.

## Project layout

```
src/
  app/                 routes, API handlers, robots.ts, sitemap.ts, globals.css
  components/
    layout/            header, logo, theme, loader, notices, Toaster
    notes/             reading page, editor, upload dialog, topic grid, ToC
    search/            ⌘K palette and its button
    progress/          progress widgets and cross-device sync
    auth/              login form, sign out
    ui/                generic building blocks (Select)
  lib/
    notes/             the note model: types, parse, repo, loaders, search
    github/            GitHub API client, App auth, webhook verification
    progress/          progress store, sync, Upstash KV client
    search/            client search-index loader, full-text matching
    auth/              signed session cookies
    writes/            who may write, and the browser-side write client
    notify.ts          toasts and confirmations (Sonner)
    site.ts            public URL, gate status, canonical helpers
```

Client components import note types from `@/lib/notes/types`, which carries no
server code; server code imports from `@/lib/notes`.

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
| GitHub access | GitHub App (self-minted hourly tokens) or a personal access token |

No SDKs for the external services — the GitHub, Upstash, and auth layers all use
plain `fetch` with Web Crypto or `node:crypto`, so there's little to install and
less to break.

## Scripts

```bash
npm run dev        # start the dev server
npm run build      # production build
npm run start      # serve the production build
npm run typecheck  # tsc --noEmit
npm test           # vitest: paths, config, GitHub App auth, webhook, search
```

## What this app deliberately does not do

No content database: notes you upload or edit here are commits to your repo, not
copies kept somewhere else. No user accounts (the optional gate is a single shared
password), no MDX or embedded widgets, no comments. Plain markdown, rendered beautifully. Reading progress is a
convenience layer, never the source of truth: if this app disappeared tomorrow, your
notes would still just be markdown in git.
