# Architecture — Draftspace

## Application Overview

Draftspace is a single-process full-stack TypeScript application running Express (`server.ts`) on port `3000`. In development it mounts Vite middleware to serve the React 19 SPA; in production it serves the built `dist/` bundle directly and exposes a dedicated `GET /favicon.ico` route backed by `public/favicon.svg`.

When deployed to a static-only host without a running Node.js API (such as https://draftspace-ajaia.vercel.app/), `src/lib/api.ts` detects a non-JSON `404`/`405`/`501` or catch-all HTML `200` response on `/api/auth/session` and transparently switches to `src/lib/localBackend.ts`, a `localStorage`-persisted workspace engine with full functional parity. Genuine Express JSON errors (`401`, `403`, `409`, JSON `404`, `500`) are always surfaced normally.

```text
/server.ts                              Unified Express + Vite server entry point & /favicon.ico route
/server/db.ts                           SQLite connection, migrations, CHECK rebuild, and seeding
/server/auth.ts                         SHA-256 demo sessions, HttpOnly cookies, CSRF guard
/server/documentService.ts              Document CRUD, sharing, comments, versions, presence, RBAC
/server/app.ts                          Express /api/* router with Zod validation & error handling

/public/favicon.svg                     Vector app favicon served locally and via Vercel rewrite
/vercel.json                            Static SPA build config & /favicon.ico -> /favicon.svg rewrite

/src/types/domain.ts                    Shared domain types & ProseMirror/Tiptap AST definitions
/src/lib/validation.ts                  Shared Zod v4 schemas & upload validation rules
/src/lib/markdownImport.ts              Safe marked.lexer() Markdown & TXT -> Tiptap JSON converter
/src/lib/exportMarkdown.ts              Tiptap JSON -> downloadable Markdown converter
/src/lib/contentUtils.ts                Preview extraction, word count, reading time, relative dates
/src/lib/api.ts                         Typed API client with automatic static-host fallback detection
/src/lib/localBackend.ts                localStorage workspace engine for static deployments

/src/components/Sidebar.tsx             Collapsible desktop sidebar, mobile drawer, demo switcher
/src/components/Dashboard.tsx           Search, sort, Grid/List toggle, Recent/My/Shared/Starred views
/src/components/DocumentRow.tsx         Miniature paper card & table-row views with action menu
/src/components/EditorView.tsx          Tiptap sheet, inline rename, autosave, presence, export
/src/components/EditorToolbar.tsx       Floating rounded formatting toolbar with shortcut tooltips
/src/components/PresenceStrip.tsx       Active collaborator avatars with role/mode tooltip
/src/components/CommentsPanel.tsx       Slide-over Open/Resolved comments drawer
/src/components/VersionHistoryPanel.tsx Slide-over snapshots, preview & non-destructive restore
/src/components/ShareDialog.tsx         Owner-only sharing modal (Viewer / Commenter / Editor)
/src/components/ImportDialog.tsx        Drag-and-drop .md / .txt upload modal with validation
/src/components/RenameDialog.tsx        Document rename modal
/src/components/ConfirmDialog.tsx       Destructive delete confirmation modal
/src/components/CommandPalette.tsx      Keyboard-first Ctrl/Cmd + K quick switcher
/src/components/Toast.tsx               Accessible animated status notifications
/src/components/Avatar.tsx              Local studio headshot avatars with initials fallback

/src/assets/images/                     Three local studio portraits (Alex, Jordan, Sam)
/tests/draftspace.test.ts               Vitest suite (8 tests: services, HTTP API, localBackend parity)
```

## Design System

Draftspace uses a calm, Google Docs–inspired palette built with Tailwind CSS v4 tokens:

- **Canvas & Surfaces**: `#f8f9fa` workspace background, `#ffffff` US Letter editing sheet (`max-w-[816px]`) and miniature dashboard preview cards, `#edf2fa` floating rounded editor toolbar.
- **Borders & Typography**: `#dadce0` hairline borders, `#e8eaed` subtle dividers, `#202124` primary text, `#5f6368` secondary metadata.
- **Accent**: `#1a73e8` cobalt blue for active navigation, primary actions, focus rings, and the smooth `.saving-progress-bar` hairline indicator.
- **Print Stylesheet**: `@media print` strips navigation, toolbar, and side panels so `Export PDF (Print)` outputs a clean document page.

## Database Schema (SQLite via `node:sqlite`)

All server-side state lives in `./data/draftspace.db` (overridable via `DRAFTSPACE_DB_PATH`) with `PRAGMA foreign_keys = ON`, `PRAGMA journal_mode = WAL`, and `PRAGMA busy_timeout = 5000`.

| Table               | Key Columns & Constraints                                                                                  |
| ------------------- | ---------------------------------------------------------------------------------------------------------- |
| `users`             | `id` PK, `name`, `email` UNIQUE COLLATE NOCASE, `avatar_url`, `created_at`                                 |
| `documents`         | `id` PK, `title`, `content_json`, `owner_id` FK→`users(id)`, `version` INT DEFAULT 1, `created_at`, `updated_at` |
| `document_shares`   | `id` PK, `document_id` FK, `user_id` FK, `role` CHECK (`viewer`/`commenter`/`editor`), UNIQUE `(document_id, user_id)` |
| `document_stars`    | Composite PK `(document_id, user_id)`, `created_at` (independent per-user starring)                        |
| `sessions`          | `token_hash` PK (SHA-256 of 32-byte random token), `user_id` FK, `created_at`, `expires_at`                |
| `document_comments` | `id` PK, `document_id` FK, `author_id` FK, `body`, `resolved` INT DEFAULT 0, `created_at`, `updated_at`    |
| `document_versions` | `id` PK, `document_id` FK, `version` INT, `title`, `content_json`, `author_id` FK, `reason`, `created_at`  |
| `document_presence` | Composite PK `(document_id, user_id)`, `mode` CHECK (`viewing`/`editing`), `last_seen_at`                  |

Indexes: `idx_documents_owner_updated`, `idx_document_shares_user`, `idx_document_shares_document`, `idx_document_stars_user`, `idx_document_comments_doc`, `idx_document_versions_doc`, `idx_document_presence_doc`, `idx_sessions_expires`.

On startup, `server/db.ts` checks `sqlite_master` for `document_shares` and runs an idempotent transactional table rebuild (`PRAGMA foreign_keys = OFF/ON`) if an older local database lacks `'commenter'` in its `CHECK` constraint, preserving every existing row.

## Persistence & Autosave Strategy

- **Structured JSON storage**: Every document stores validated ProseMirror/Tiptap JSON (`content_json`). Shared Zod schemas enforce an explicit allowlist of safe node and mark types.
- **Tiptap v3 `underline`**: Registered natively inside `StarterKit` v3 (never registered twice). Note `@tiptap/extension-underline` and `@google/genai` (base starter template) remain in `package.json` but are not directly imported.
- **750 ms debounced autosave**: Changes move state to `Unsaved changes` → `Saving…` (hairline progress bar) → `Saved` only after persistence confirms the write and returns an incremented `version`.
- **Optimistic concurrency**: `PATCH /api/documents/:id` sends `expectedVersion`. Atomic SQLite updates (`WHERE id = ? AND version = ?`) reject stale edits with `409 VERSION_CONFLICT`, displaying a non-destructive reload prompt.
- **Active cursor protection**: `EditorView` syncs editor content only when `[initialDoc.id, reloadNonce, editor]` changes, so background autosave version bumps never disrupt typing or cursor position.
- **In-flight follow-ups & unload safety**: Keystrokes entered during an active save schedule an immediate follow-up save; closing or leaving triggers flushing and `beforeunload` protection.

## File Import Flow

1. Client checks extension (`.md`, `.txt`), MIME type, non-empty content, and 2 MB size cap.
2. Server re-validates extension, MIME type, byte length, non-empty text, and Zod payload schema.
3. Markdown is tokenized with `marked.lexer()` and converted directly into safe Tiptap JSON nodes—no HTML strings or `dangerouslySetInnerHTML`.
4. The resulting document is stored as owned by the active user and opened immediately.

## API Surface & Authorization

### Endpoints (`server/app.ts`)

- `GET /api/health` — Server health check.
- `GET / POST /api/auth/session` — Bootstraps or switches the active passwordless demo session.
- `GET / POST /api/documents` — Lists accessible documents (owned + shared) or creates a blank document.
- `POST /api/documents/import` — Imports a validated `.md` or `.txt` file.
- `GET / PATCH / DELETE /api/documents/:id` — Reads, saves (with `expectedVersion`), or deletes (owner only).
- `PATCH /api/documents/:id/star` — Toggles personal star state for the active user.
- `GET / POST /api/documents/:id/shares`, `PATCH / DELETE /api/documents/:id/shares/:userId` — Owner-only collaborator management.
- `GET / POST /api/documents/:id/presence` — Reads active collaborators (35 s window) and posts heartbeats (non-editors are downgraded server-side to `'viewing'`).
- `GET / POST /api/documents/:id/comments`, `PATCH / DELETE /api/documents/:id/comments/:commentId` — Discussion comments CRUD and resolve/reopen workflow.
- `GET / POST /api/documents/:id/versions`, `GET /api/documents/:id/versions/:versionId`, `POST /api/documents/:id/versions/:versionId/restore` — History listing (45 s coalescing, 40-snapshot cap), named checkpoints, snapshot preview, and non-destructive restore (`Before restore` + `Restored vX`).

### Security & Access Matrix

- Session tokens are 32 random bytes stored only as SHA-256 hashes in SQLite `sessions` and sent via `HttpOnly` cookie (or `Authorization: Bearer` for automated API tests).
- Mutating cookie-authenticated requests must pass `Origin` or `X-Requested-With: Draftspace` CSRF verification.
- Revoking a share immediately deletes the `document_shares` row, removes the user's personal star, and clears their `document_presence` entry.

| Operation                                   | Unshared |  Viewer   | Commenter |       Editor        |        Owner        |
| ------------------------------------------- | :------: | :-------: | :-------: | :-----------------: | :-----------------: |
| List documents                              | Excluded |    Yes    |    Yes    |         Yes         |         Yes         |
| Read doc, comments, versions, presence      |  `403`   |    Yes    |    Yes    |         Yes         |         Yes         |
| Star / unstar (personal)                    |  `403`   |    Yes    |    Yes    |         Yes         |         Yes         |
| Presence heartbeat mode                     |  `403`   | `viewing` | `viewing` | `editing`/`viewing` | `editing`/`viewing` |
| Add comment / edit own comment              |  `403`   |   `403`   |    Yes    |         Yes         |         Yes         |
| Resolve / delete comments                   |  `403`   |   `403`   |  Own only |  Resolve any; delete own |       Any      |
| Rename / edit (`PATCH`)                     |  `403`   |   `403`   |   `403`   |         Yes         |         Yes         |
| Save checkpoint / restore version           |  `403`   |   `403`   |   `403`   |         Yes         |         Yes         |
| Delete document (`DELETE`)                  |  `403`   |   `403`   |   `403`   |        `403`        |         Yes         |
| View / Add / Update / Revoke shares         |  `403`   |   `403`   |   `403`   |        `403`        |         Yes         |

## Tradeoffs

- **`node:sqlite` over Prisma/Postgres**: Zero native build issues, zero hosted DB setup, synchronous parameterized statements, and genuine file persistence on Node 22+.
- **Express + Vite over Next.js**: Matched the pre-configured runtime cleanly while supporting both unified server routes and clean static builds.
- **Static-host `localBackend.ts` fallback**: Ensures the live Vercel deployment works interactively out of the box without API errors, while keeping full Express + SQLite persistence whenever the Node server runs.
- **Heartbeat presence over WebSockets/CRDTs**: Provides reliable multi-session collaborator awareness without fragile socket or CRDT complexity in an MVP.
