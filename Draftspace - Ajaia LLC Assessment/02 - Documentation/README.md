# Draftspace

> **Your workspace for better ideas.**

Draftspace is a collaborative rich-text document workspace inspired by Google Docs. It pairs a clean, focused editing surface with genuine SQLite persistence, debounced autosave with optimistic concurrency, safe `.md` and `.txt` file importing, Markdown and PDF export, a keyboard-first `Ctrl/⌘ + K` command palette, demo account switching, and role-based sharing permissions.

**Live Application:** https://draftspace-ajaia.vercel.app/

## Features

- **Workspace Dashboard**: Collapsible desktop sidebar and mobile slide-over drawer with `All Documents`, `My Documents`, `Shared With Me`, and `Starred` views, live counts, search, sorting, Grid/List layout toggle, centered search bar, and miniature paper preview cards.
- **Quick Open (`Ctrl/⌘ + K`)**: Keyboard-navigable command palette to jump to documents, create or import drafts, switch views, and swap demo accounts.
- **Rich-Text Editor (Tiptap v3)**: Floating rounded formatting toolbar with Bold, Italic, Underline, Heading 1, Heading 2, Normal paragraph, Bulleted list, Numbered list, Undo, and Redo on a US Letter editing sheet with inline title editing, word count, reading time, `Download as .md`, and `Export PDF (Print)`.
- **Collaboration & History**:
  - **Live Presence Strip**: Stacked collaborator avatars of other active users on the current document (12 s heartbeat polling, 35 s active window) with role and mode tooltips (`viewing` / `editing`).
  - **Comments Drawer**: Slide-over discussion panel with `Open` / `Resolved` tabs, `Ctrl/⌘ + Enter` posting, resolve/reopen actions, and inline delete confirmation (read-only for `Viewer`).
  - **Version History**: Automatic coalesced snapshots (45 s window, 40-snapshot cap), manual named checkpoints, snapshot preview, and non-destructive restore (creates both a `Before restore` snapshot and a `Restored vX` entry).
- **Debounced Autosave & Conflict Protection**: Saves after 750 ms of inactivity, shows `Unsaved changes` → `Saving…` (smooth hairline progress bar) → `Saved` only after persistence succeeds, retries on failure, and blocks stale overwrites via optimistic version checks (`409 VERSION_CONFLICT`).
- **File Import**: Drag-and-drop or file-picker upload for `.md` and `.txt` files up to 2 MB, converting Markdown tokens directly into validated Tiptap JSON.
- **Role-Based Sharing & Permissions**: Owner-only collaborator dialog supporting `Viewer`, `Commenter`, and `Editor` roles, live role updates, two-step removal confirmation, and strict authorization enforced on every request.

## Technology Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Motion, Lucide React
- **Rich-Text Editor**: Tiptap v3 (`@tiptap/react`, `@tiptap/starter-kit` with native `underline`, `@tiptap/extension-placeholder`)
- **Backend**: Express 4 + unified Vite entry point (`server.ts`)
- **Database**: Local SQLite via Node.js built-in `node:sqlite` (`DatabaseSync`) with foreign keys, indexes, and WAL mode
- **Static-Host Fallback**: `localStorage`-backed workspace engine (`src/lib/localBackend.ts`) automatically activated only when a static host (such as Vercel) serves no Express `/api/*` backend
- **Validation & Parsing**: Zod v4 (shared client/server schemas) and `marked` lexer traversed into Tiptap JSON (no raw HTML injection)
- **Testing**: Vitest (unit, import/export, live HTTP authorization, and `localBackend` parity tests)

> **Runtime Note**: This project uses Vite + React + Express + Node.js built-in `node:sqlite` rather than Next.js / Prisma so the full-stack app runs from a single command on port `3000` with zero external database setup or native C++ build dependencies.

## Prerequisites

- **Node.js** `>= 22.14` (required for built-in `node:sqlite` and `import.meta.dirname`)
- **npm** `>= 10` (or **bun** — `bun.lock` is included)

## Installation

```bash
npm install
```

## Environment Configuration

Copy `.env.example` only if customizing optional runtime settings. Core Draftspace features require **no API keys** and no external database credentials.

| Variable             | Required | Default                | Purpose                                     |
| -------------------- | :------: | ---------------------- | ------------------------------------------- |
| `PORT`               |   No     | `3000`                 | HTTP server listening port                  |
| `DRAFTSPACE_DB_PATH` |   No     | `./data/draftspace.db` | Path to the local SQLite database file      |
| `NODE_ENV`           |   No     | `development`          | Serves `dist/` statically when `production` |

## Database Setup

No manual migration command is required. On startup, `server/db.ts` automatically:

1. Creates the SQLite database directory and file (`./data/draftspace.db` by default).
2. Enables `PRAGMA foreign_keys = ON`, `PRAGMA journal_mode = WAL`, and `PRAGMA busy_timeout = 5000`.
3. Creates all 8 tables (`users`, `documents`, `document_shares`, `document_stars`, `sessions`, `document_comments`, `document_versions`, `document_presence`) and indexes.
4. Upgrades legacy `document_shares` tables transactionally to permit the `'commenter'` role without losing existing share records.
5. Seeds demo accounts, 5 sample documents, baseline version snapshots, and 2 starter comments on `Q1 Product Direction Brief` when the tables are empty.

To reset local SQLite data cleanly back to the initial seed state:

```bash
rm -rf data
npm run dev
```

## Local Development & Production

Start the unified full-stack server (Express API + Vite middleware):

```bash
npm run dev
```

Open `http://localhost:3000`.

Build and run in production mode with Node.js:

```bash
npm run build
NODE_ENV=production npm start
```

> **Static Hosting (Vercel)**: `vercel.json` builds `dist/` and rewrites SPA routes and `/favicon.ico` → `/favicon.svg`. On static-only hosts without a running Node.js API, `src/lib/api.ts` detects the missing `/api/auth/session` JSON endpoint and switches transparently to `src/lib/localBackend.ts`, persisting documents, shares, comments, versions, and presence in browser `localStorage` under `draftspace_local_workspace_v1`. Genuine Express JSON errors are never swallowed.

## Running Tests & Checks

```bash
npm test       # Run Vitest suite (8 tests covering services, RBAC, import/export, HTTP API, localBackend)
npm run lint   # Run TypeScript type check (tsc --noEmit)
npm run build  # Build production frontend bundle to dist/
```

## Demo Accounts

Draftspace uses **passwordless demo authentication** (clearly labeled in the UI) so reviewers can immediately test ownership, commenting, editing, viewing, and revocation via the sidebar account switcher or `Ctrl/⌘ + K`:

| Name   | Email                    | Role / Seeded Access                                                |
| ------ | ------------------------ | ------------------------------------------------------------------- |
| Alex   | `alex@draftspace.demo`   | Default active user; owns brief, checklist, and style guide         |
| Jordan | `jordan@draftspace.demo` | Owns backend notes; Editor on Alex's brief                          |
| Sam    | `sam@draftspace.demo`    | Owns interview synthesis; Viewer on brief, Editor on style guide    |

When running with the Express server, the active demo session persists across refreshes using an `HttpOnly` cookie mapped to SHA-256-hashed opaque tokens inside SQLite `sessions`.

## Supported File Import & Export Formats

- **Import `.md` (Markdown)**: Preserves H1/H2 headings, paragraphs, bold, italic, strikethrough, inline code, bulleted lists, numbered lists, blockquotes, and code blocks. Uses the first H1 heading as the document title when present.
- **Import `.txt` (Plain text)**: Preserves paragraphs separated by blank lines and line breaks inside paragraphs.
- **Validation**: Rejects unsupported extensions, invalid MIME types, zero-byte files, whitespace-only files, and files larger than **2 MB** on both client and server.
- **Export `.md` & PDF**: Export any accessible document as Markdown (`.md`) or print/save a clean PDF (`@media print` hides all editor chrome) from the editor's `⋯` menu.
