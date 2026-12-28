# AI Workflow — Draftspace

This report honestly documents the AI tools used, how they supported implementation and debugging, which outputs were modified through engineering judgment, and how the finished product was verified.

## 1. AI Tools Used

- **AI Studio Build coding assistant**: Used to inspect the repository, plan architecture, implement backend/frontend TypeScript code, write automated Vitest checks, perform finalization audits, and draft documentation.
- **Integrated image generation**: Used in a single parallel batch to generate three cohesive studio headshot avatars for the seeded demo users (`Alex`, `Jordan`, and `Sam`), saved locally under `/src/assets/images/`.

## 2. Product Decomposition

The initial assessment brief was decomposed into clear vertical slices:
1. Shared domain types, Zod validation, and safe token-based Markdown conversion.
2. Relational SQLite schema (`users`, `documents`, `document_shares`, `document_stars`, `sessions`, `document_comments`, `document_versions`, `document_presence`) with foreign keys and idempotent migration/seeding.
3. Express API router with hashed demo sessions, CSRF verification, and server-side RBAC (`viewer`, `commenter`, `editor`, `owner`).
4. Responsive workspace dashboard (sidebar, search, sorting, layout toggle, Quick Open palette).
5. Tiptap rich-text editor with debounced autosave, optimistic concurrency, Markdown export, and `@media print` PDF export.
6. Collaboration features: live presence heartbeat strip, Open/Resolved comments drawer, and version history checkpoints with non-destructive restore.
7. File import dialog (`.md`/`.txt`) and owner-only collaborator sharing dialog.
8. Automated test suite and submission documentation.

## 3. How AI Accelerated Implementation

- Generated clean, modular TypeScript components and Express services in cohesive batches rather than monolithic files.
- Produced cohesive Tailwind CSS v4 styling tokens (`@theme`) and accessible interactive dialogs with Motion transitions and `prefers-reduced-motion` support.
- Scaffolded both unit-level service tests and ephemeral HTTP integration tests covering authentication, role checks, stale-save conflicts, and file import/export.

## 4. Debugging & Iteration

Several real bugs and warnings were identified and fixed during review:
- **Test assertion mismatch**: During initial test execution, the whitespace-only upload test expected `/empty/i`, whereas the parser returned `"The uploaded file contains no readable text."`. Updated the test suite to assert both a 0-byte empty file error and a whitespace-only file error, plus an explicit >2 MB oversized file test.
- **Duplicate Tiptap v3 `underline` extension**: Inspecting `@tiptap/starter-kit` v3.35.3 type definitions revealed `underline` is already bundled inside `StarterKit` by default. Removed the duplicate `@tiptap/extension-underline` registration and disabled unused `link` registration in the editor.
- **Autosave cursor/content reset bug**: `EditorView` initially synced editor content on `[initialDoc.id, initialDoc.version]`, which could overwrite in-progress keystrokes or reset cursor position when an autosave response bumped `version`. Changed this to `[initialDoc.id, reloadNonce]` so content only resets when switching documents or clicking **Reload latest**.
- **Vite native config warning**: Replaced `__dirname` with `import.meta.dirname` in `vite.config.ts` and expanded `optimizeDeps.include` to pre-bundle Tiptap, Motion, Zod, and Marked for smooth cold boots with HMR disabled.
- **Collaborator removal safety**: Added an inline two-step `Remove` / `Cancel` confirmation inside `ShareDialog` collaborator rows so owners cannot accidentally revoke access with a single misclick.
- **SQLite CHECK constraint migration**: When expanding `document_shares.role` to support `'commenter'`, added an idempotent transactional table rebuild in `server/db.ts` (with `PRAGMA foreign_keys = OFF/ON`) so existing local databases upgrade cleanly without losing share records.

## 5. Independent Engineering Decisions & Modifications

- **Adapted runtime stack honestly**: The prompt referenced Next.js and Prisma, but the local workspace was pre-configured as Vite + React + Express + Node 22. Rather than tearing out the environment, the backend uses Express (`server.ts`) and built-in `node:sqlite` (`DatabaseSync`), documented transparently across all docs.
- **Safe token-based Markdown import**: Chose `marked.lexer()` token traversal into structured Tiptap JSON rather than converting Markdown to HTML strings, eliminating raw HTML injection risk.
- **Hashed DB sessions instead of `localStorage`**: Stored SHA-256 hashes of opaque 32-byte tokens in SQLite `sessions` with `HttpOnly` cookies rather than persisting user IDs or tokens in `localStorage`.
- **Per-user `document_stars` join table**: Enabled independent Starred views per demo account rather than a shared document flag.

## 6. Verification & Quality Review

All checks listed below were actually executed in this environment:
- **TypeScript**: `npm run lint` (`tsc --noEmit`) — passed cleanly.
- **Production build**: `npm run build` (`vite build`) — succeeded cleanly.
- **Automated tests**: `npm test` (`vitest run`) — **7/7 tests passed**, covering document creation, rich-text JSON persistence, `409 VERSION_CONFLICT` stale-write blocking, `Viewer`/`Commenter`/`Editor` permissions, comment CRUD & resolve/delete authorization, version checkpoints & non-destructive restore (`Before restore` snapshot), presence mode downgrade & revoke cleanup, Markdown/TXT import, >2 MB / empty / invalid-extension rejection, Markdown export round-trip, and live HTTP route authorization.
- **Live server end-to-end API script**: Executed against `http://localhost:3000` verifying health check, demo login for all three accounts (Alex, Jordan, Sam), seeded brief comments and baseline versions, `Commenter` post + edit block (`403`), `Viewer` comment block (`403`), presence mode downgrade (`viewing`), checkpoint creation, editor/commenter restore block (`403`), owner restore (`200`), stale `409`, immediate revoke `403`, valid/invalid/empty/oversized imports, CSRF `403` block, and clean DB teardown of test records.
- **Security & dependency check**: Verified zero `dangerouslySetInnerHTML`, `innerHTML`, `localStorage`, `sessionStorage`, `window.alert`, or secret literals in source files; `bun audit` reported **0 vulnerabilities** across 332 packages.
- **Limitation acknowledged**: Headless Chromium / Playwright is not installed in this container, so automated visual screenshot capture could not be executed here; a screenshot checklist is included in `submission_package/screenshots/SCREENSHOTS_CHECKLIST.md`.
