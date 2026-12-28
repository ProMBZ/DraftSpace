# Draftspace

> **Your workspace for better ideas.**

Draftspace is a collaborative rich-text document workspace inspired by Google Docs, Notion, and Linear. It combines a calm editorial editing experience with genuine SQLite persistence, debounced autosave with optimistic concurrency, safe `.md` and `.txt` file importing, Markdown export, a keyboard-first `Ctrl/⌘ + K` command palette, demo account switching, and server-enforced sharing permissions.

## Main Functionality

- **Workspace Dashboard**: Collapsible desktop sidebar and mobile slide-over drawer with `All Documents`, `My Documents`, `Shared With Me`, and `Starred` views, live counts, search, sorting, Grid/List layout toggle, and Recent Documents cards.
- **Quick Open (`Ctrl/⌘ + K`)**: Keyboard-navigable command palette for jumping to documents, creating or importing drafts, switching views, and changing demo accounts.
- **Rich-Text Editor (Tiptap v3)**: Bold, Italic, Underline, Heading 1, Heading 2, Normal paragraph, Bulleted list, Numbered list, Undo, Redo, inline title editing, reading time & word count, keyboard shortcuts, `Download as .md`, and `Export PDF (Print)` via clean print stylesheets.
- **Collaboration & Review**:
  - **Live Presence Indicators**: Stacked studio avatars of other active collaborators on the same document (12 s heartbeat polling, 35 s active window) with role and mode tooltips (`viewing` / `editing`).
  - **Comments Drawer**: Slide-over discussion panel with `Open`/`Resolved` tabs, `Ctrl/⌘ + Enter` posting, resolve/reopen actions, and inline delete confirmation (locked to read-only for `Viewer`).
  - **Version History**: Automatic debounced version snapshots (45 s coalescing, 40-snapshot cap), manual named checkpoints, read-only preview, and non-destructive restore (saving a `Before restore` snapshot first).
- **Honest Debounced Autosave**: Saves after 750 ms of inactivity, shows `Unsaved changes` → `Saving…` → `Saved` (only after SQLite confirms persistence), handles retries on failure, and blocks stale overwrites via optimistic version locking (`409 VERSION_CONFLICT`).
- **File Import**: Drag-and-drop or file-picker upload for `.md` and `.txt` files up to 2 MB, converting Markdown tokens directly into safe structured Tiptap JSON.
- **Role-Based Sharing & Permissions**: Owner-only collaborator dialog with `Viewer`, `Commenter`, and `Editor` roles, role legend, live role updates, inline two-step access removal confirmation, and strict server-side authorization enforced on every API route.

## Technology Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Motion
- **Rich-Text Editor**: Tiptap v3 (`@tiptap/react`, `@tiptap/starter-kit` with native `underline`, `@tiptap/extension-placeholder`)
- **Backend**: Express 4 + unified Vite server entry point (`server.ts`)
- **Database**: Local SQLite via Node.js built-in `node:sqlite` (`DatabaseSync`) with foreign keys, indexes, and WAL mode
- **Validation**: Zod v4 (shared between client and server)
- **File Parsing**: `marked` lexer traversed directly into Tiptap JSON (no raw HTML injection)
- **Icons**: Lucide React
- **Testing**: Vitest (unit, import/export, and live HTTP integration tests)

> **Runtime Note**: This repository is built on a Vite + React + Express + Node `node:sqlite` stack (instead of Next.js / Prisma) so the complete full-stack prototype runs from a single command on port `3000` with zero external services or native C++ build dependencies.

## Prerequisites

- **Node.js** `>= 22.14` (required for built-in `node:sqlite` and `import.meta.dirname`)
- **npm** `>= 10` (or **bun**)

## Installation

```bash
npm install
```

## Environment Variables

Copy `.env.example` if customizing runtime options. No API keys or external database credentials are required for core Draftspace functionality.

| Variable             | Required | Default                  | Purpose                                  |
| -------------------- | :------: | ------------------------ | ---------------------------------------- |
| `PORT`               |   No     | `3000`                   | HTTP server listening port               |
| `DRAFTSPACE_DB_PATH` |   No     | `./data/draftspace.db`   | Path to the local SQLite database file   |
| `NODE_ENV`           |   No     | `development`            | Serves `dist/` statically when `production` |

## Database Initialization & Migrations

Draftspace initializes, runs idempotent SQL schema migrations, and seeds demo accounts and sample documents automatically on server startup (`server/db.ts`).

- Tables created: `users`, `documents`, `document_shares`, `document_stars`, `sessions`, `document_comments`, `document_versions`, and `document_presence`.
- Legacy `document_shares` tables are automatically migrated inside a transaction to allow the `'commenter'` role while preserving existing share rows.
- Foreign keys (`PRAGMA foreign_keys = ON`), WAL journal mode, and indexes are enabled on every connection.
- Sample documents, baseline version snapshots, and two starter comments on `Q1 Product Direction Brief` are only seeded when empty, so existing edits always survive restarts.

To reset the database cleanly back to its initial seeded state:

```bash
rm -rf data
npm run dev
```

## Demo Account Credentials

Draftspace uses **demo authentication** (no passwords) so reviewers can test ownership and sharing workflows immediately via the account switcher at the bottom of the sidebar or the `Ctrl/⌘ + K` command palette.

| Name   | Email                     | Seeded Documents / Shares                                     |
| ------ | ------------------------- | ------------------------------------------------------------- |
| Alex   | `alex@draftspace.demo`    | Default active account; owns brief, checklist, and style guide |
| Jordan | `jordan@draftspace.demo`  | Owns backend notes; Editor on Alex's brief                    |
| Sam    | `sam@draftspace.demo`     | Owns interview synthesis; Viewer on brief, Editor on style guide |

Active account selection persists across browser refreshes using an `HttpOnly` cookie mapped to SHA-256-hashed opaque tokens inside the SQLite `sessions` table.

## Local Development

```bash
npm run dev
```

Visit `http://localhost:3000`.

Production build & local run:

```bash
npm run build
NODE_ENV=production npm start
```

## Testing & Verification Commands

```bash
npm test       # Run Vitest unit + HTTP integration test suite
npm run lint   # Run TypeScript type check (tsc --noEmit)
npm run build  # Build production frontend bundle to dist/
```

## Supported Import & Export Formats

- **Import `.md` (Markdown)**: Preserves H1/H2 headings, paragraphs, bold, italic, strikethrough, inline code, bulleted lists, numbered lists, blockquotes, and code blocks. Prefers the first H1 heading as the document title.
- **Import `.txt` (Plain text)**: Preserves paragraphs separated by blank lines and line breaks inside paragraphs.
- **Validation**: Rejects unsupported extensions, invalid MIME types, zero-byte files, whitespace-only files, and files over **2 MB** on both client and server.
- **Export `.md` & PDF**: Any open document can be exported as a `.md` file or via `Export PDF (Print)` (clean `@media print` document sheet with editor chrome hidden) from the editor's `⋯` menu.

## Important Implementation Notes

- **Security**: All SQL queries use parameterized prepared statements; raw HTML is never rendered or injected; cookie-authenticated mutations require either a matching `Origin` or `X-Requested-With: Draftspace` header; authorization is enforced strictly on the server.
- **Tiptap v3 `underline`**: Registered natively through `StarterKit` (do not add `@tiptap/extension-underline` separately, which causes duplicate-extension warnings).
- **Optimistic Concurrency**: `PATCH /api/documents/:id` checks `expectedVersion` atomically so stale autosave requests receive `409 VERSION_CONFLICT` instead of overwriting newer edits.
