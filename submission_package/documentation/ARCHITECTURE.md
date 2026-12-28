# Architecture — Draftspace

## Application Overview

Draftspace is a single-process full-stack TypeScript application running Express (`server.ts`) on port `3000`. In development it mounts Vite middleware for instant SPA serving; in production it serves the compiled `dist/` bundle directly.

```text
/server.ts                          Unified Express + Vite server entry point
/server/db.ts                       SQLite connection, migrations, and idempotent seeding
/server/auth.ts                     Hashed SQLite demo sessions, HttpOnly cookies, CSRF guard
/server/documentService.ts          Core document CRUD, sharing, optimistic locking, and RBAC
/server/app.ts                      Express /api/* router with Zod validation & error handling

/src/types/domain.ts                Shared TypeScript domain types & Tiptap AST definitions
/src/lib/validation.ts              Shared Zod schemas & file import metadata validators
/src/lib/markdownImport.ts          Safe marked-lexer Markdown & TXT -> Tiptap JSON converter
/src/lib/exportMarkdown.ts          Tiptap JSON -> downloadable Markdown converter
/src/lib/contentUtils.ts            Preview extraction, word count, reading time, relative dates
/src/lib/api.ts                     Typed fetch client (HttpOnly credentials + CSRF header)

/src/components/Sidebar.tsx         Collapsible desktop sidebar, mobile drawer, demo switcher
/src/components/Dashboard.tsx       Search, sort, Grid/List toggle, Recent/My/Shared views
/src/components/DocumentRow.tsx     Card and table-row presentations with contextual action menu
/src/components/EditorView.tsx      Tiptap canvas, inline rename, autosave, presence, export
/src/components/EditorToolbar.tsx   Formatting toolbar with active state & shortcut tooltips
/src/components/PresenceStrip.tsx   Active collaborator avatars with role/mode tooltip
/src/components/CommentsPanel.tsx   Slide-over Open/Resolved comments drawer
/src/components/VersionHistoryPanel.tsx Slide-over snapshots, preview & safe restore drawer
/src/components/ShareDialog.tsx     Owner-only collaborator dialog with Viewer/Commenter/Editor roles
/src/components/ImportDialog.tsx    Drag-and-drop .md / .txt upload modal with validation
/src/components/RenameDialog.tsx    Document rename modal
/src/components/ConfirmDialog.tsx   Destructive delete confirmation modal
/src/components/CommandPalette.tsx  Keyboard-first Ctrl/Cmd + K quick switcher
/src/components/Toast.tsx           Animated accessible status notifications
/src/components/Avatar.tsx          Local studio headshot avatars with initials fallback

/tests/draftspace.test.ts           Vitest unit & live HTTP authorization tests
```

## Database Schema (SQLite via `node:sqlite`)

All persistent state lives in `./data/draftspace.db` with `PRAGMA foreign_keys = ON`, `PRAGMA journal_mode = WAL`, and `PRAGMA busy_timeout = 5000`.

| Table             | Columns & Constraints                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------- |
| `users`           | `id` PK, `name`, `email` UNIQUE COLLATE NOCASE, `avatar_url`, `created_at`                  |
| `documents`       | `id` PK, `title`, `content_json`, `owner_id` FK→`users(id)`, `version` INT, `created_at`, `updated_at` |
| `document_shares` | `id` PK, `document_id` FK, `user_id` FK, `role` CHECK (`viewer`/`commenter`/`editor`), UNIQUE `(document_id, user_id)` |
| `document_stars`  | Composite PK `(document_id, user_id)`, `created_at` (per-user independent starring)         |
| `document_comments` | `id` PK, `document_id` FK, `author_id` FK, `body`, `quote`, `status` (`open`/`resolved`), `resolved_by` FK, `created_at`, `updated_at`, `resolved_at` |
| `document_versions` | `id` PK, `document_id` FK, `version_number` INT, `title`, `content_json`, `author_id` FK, `label`, `created_at` |
| `document_presence` | Composite PK `(document_id, user_id)`, `mode` (`viewing`/`editing`), `last_seen_at`       |
| `sessions`        | `token_hash` PK (SHA-256 of 32-byte random token), `user_id` FK, `created_at`, `expires_at` |

Indexes: `idx_documents_owner_updated`, `idx_document_shares_user`, `idx_document_shares_document`, `idx_document_stars_user`, `idx_document_comments_doc_status`, `idx_document_versions_doc_created`, `idx_document_presence_doc_seen`, `idx_sessions_expires`.

On startup, `server/db.ts` includes an idempotent migration that rebuilds legacy `document_shares` tables inside a transaction (`PRAGMA foreign_keys = OFF/ON`) to expand the `CHECK` constraint with `'commenter'` while preserving all existing share rows.

## Persistence & Rich-Text Storage

- Documents are stored as structured ProseMirror/Tiptap JSON (`content_json`).
- Shared Zod schemas validate every incoming document payload against an explicit allowlist of safe node types (`doc`, `paragraph`, `heading`, `bulletList`, `orderedList`, `listItem`, `blockquote`, `codeBlock`, `horizontalRule`, `hardBreak`, `text`) and mark types (`bold`, `italic`, `underline`, `strike`, `code`, `link`).
- `StarterKit` v3 registers `underline` natively; `link` is disabled in the interactive editor to keep the surface clean and focused.

## Autosave Strategy

1. User edits mark state as `Unsaved changes` and schedule a **750 ms debounced save**.
2. Sending `PATCH /api/documents/:id` transitions the header to `Saving…` with a subtle hairline progress indicator.
3. The UI never transitions to `Saved` until SQLite confirms the write and returns the incremented `version`.
4. **Preventing stale overwrites**: Each save includes `expectedVersion`. The SQLite update executes atomically (`WHERE id = ? AND version = ?`). Concurrent edits from another tab/session receive `409 VERSION_CONFLICT` with a non-destructive **Reload latest** banner.
5. **Protecting active cursor**: `EditorView` only resets editor content when opening a different document ID or on an explicit manual reload (`reloadNonce`), never on background autosave version bumps.
6. Edits typed while a save is already in flight trigger a follow-up save immediately after the first completes. Leaving the editor flushes pending changes, and `beforeunload` warns on unsaved edits.

## File Import Process

1. Client validates extension (`.md`, `.txt`), MIME type, non-empty size, and 2 MB limit before reading.
2. Server re-validates extension, MIME type, UTF-8 byte size, non-empty content, and schema via Zod.
3. Markdown files are parsed via `marked.lexer()` and traversed token-by-token into structured Tiptap JSON nodes—never passed through raw HTML parsing or `dangerouslySetInnerHTML`.
4. A new owned document is written to SQLite and immediately opened in the editor.

## Demo Authentication & Authorization

The prototype implements **demo authentication** (clearly identified in the account switcher UI) without external identity infrastructure:

- Session tokens are 32 random bytes, stored only as SHA-256 hashes in SQLite `sessions`.
- Browser clients authenticate via an `HttpOnly` cookie (`SameSite=None; Secure; Partitioned` over HTTPS; `SameSite=Lax` on plain `localhost`). Automated API tests can also send `Authorization: Bearer <token>`.
- Every mutating cookie-authenticated route verifies either `X-Requested-With: Draftspace` or a matching `Origin` header.

Server-side access control enforced in `server/documentService.ts`:

| Operation                              | Unshared | Viewer | Commenter | Editor | Owner |
| -------------------------------------- | :------: | :----: | :-------: | :----: | :---: |
| List documents                         | Excluded |  Yes   |    Yes    |  Yes   |  Yes  |
| Read document, comments, versions, presence | `403` |  Yes   |    Yes    |  Yes   |  Yes  |
| Star / unstar (personal)               |  `403`   |  Yes   |    Yes    |  Yes   |  Yes  |
| Presence heartbeat mode                |  `403`   | `viewing` | `viewing` | `editing`/`viewing` | `editing`/`viewing` |
| Add comment                            |  `403`   | `403`  |    Yes    |  Yes   |  Yes  |
| Edit / resolve / delete own comment    |  `403`   | `403`  |    Yes    |  Yes   |  Yes  |
| Resolve another user's comment         |  `403`   | `403`  |   `403`   |  Yes   |  Yes  |
| Delete another user's comment          |  `403`   | `403`  |   `403`   | `403`  |  Yes  |
| Rename / edit (`PATCH`)                |  `403`   | `403`  |   `403`   |  Yes   |  Yes  |
| Save checkpoint / restore version      |  `403`   | `403`  |   `403`   |  Yes   |  Yes  |
| Delete document (`DELETE`)             |  `403`   | `403`  |   `403`   | `403`  |  Yes  |
| View / Add / Update / Revoke shares    |  `403`   | `403`  |   `403`   | `403`  |  Yes  |

Revoking a share immediately deletes the row in `document_shares`, clears any personal star held by that user, and removes their `document_presence` row—blocking subsequent reads, comments, and writes on the very next request.

### Collaboration & History Endpoints

- `GET / POST /api/documents/:id/presence` — Returns collaborators active within the last 35 s and records heartbeats (non-editors are downgraded server-side to `'viewing'`).
- `GET / POST /api/documents/:id/comments` and `PATCH / DELETE /api/documents/:id/comments/:commentId` — Full comment discussion CRUD and resolve/reopen workflow.
- `GET / POST /api/documents/:id/versions`, `GET /api/documents/:id/versions/:versionId`, and `POST /api/documents/:id/versions/:versionId/restore` — Lists version history (45 s autosave coalescing, 40-snapshot cap), creates named checkpoints, previews snapshots, and restores versions while recording both `'Before restore'` and `'Restored vX'` snapshots.

## Tradeoffs & Deliberate Exclusions

- **Why `node:sqlite` over Prisma/Postgres?** Zero native compilation issues, zero external hosted dependencies, synchronous parameterized statements, and true local file persistence out of the box.
- **Why Express + Vite over Next.js?** Matched the pre-configured workspace runtime cleanly while delivering complete server-side API routes and static production serving.
- **Why per-user `document_stars`?** Keeps each collaborator's Starred list independent when working on shared documents.
- **Why heartbeat presence over WebSockets/CRDTs?** Delivers honest, persistent multi-session collaboration awareness without introducing fragile socket state or CRDT complexity into the MVP.
- **Intentionally excluded from MVP**: Real-time keystroke CRDT sync, enterprise SSO/password auth, billing/teams/orgs, DOCX parsing, and remote cloud deployment.
