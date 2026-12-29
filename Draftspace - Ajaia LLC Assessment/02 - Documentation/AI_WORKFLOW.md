# AI Workflow — Draftspace

This document honestly describes how AI tools supported the design, implementation, debugging, and verification of Draftspace, including engineering overrides and verified test outcomes.

## 1. AI Tools Used

- **AI Studio Build coding assistant**: Used to inspect the workspace, plan architecture, write modular TypeScript frontend and backend code, refine the visual design system, add static-host parity support, write Vitest tests, debug issues, and prepare submission documentation.
- **Integrated image generation**: Used to generate three cohesive local studio portraits for the seeded demo users (`Alex`, `Jordan`, and `Sam`) stored under `/src/assets/images/`.

## 2. Decomposition

The product was delivered in clear vertical slices:
1. Shared domain types, Zod validation schemas, and safe token-based Markdown/TXT import & Markdown export.
2. Relational SQLite schema (8 tables), idempotent migration logic, and seeded demo users/documents/comments/versions.
3. Express API router with SHA-256-hashed sessions, CSRF checks, optimistic concurrency, and server-side RBAC (`viewer`, `commenter`, `editor`, `owner`).
4. Responsive workspace dashboard (Google Docs–inspired cool-neutral + cobalt palette, miniature paper cards, centered search, `Ctrl/⌘ + K` command palette).
5. Tiptap v3 rich-text editor with floating toolbar, debounced autosave, hairline save indicator, and `@media print` PDF export.
6. Collaboration features: live presence strip, `Open`/`Resolved` comments drawer, and version history with checkpoints and non-destructive restore.
7. Static-host compatibility (`vercel.json`, `public/favicon.svg`, `src/lib/localBackend.ts` fallback detection in `src/lib/api.ts`).
8. Automated test suite and final submission package.

## 3. Debugging & Iterations

Real defects caught and fixed during implementation and review:

- **Whitespace-only import test assertion**: The parser returned `"The uploaded file contains no readable text."` while the test matched `/empty/i`. Updated tests to explicitly verify 0-byte empty files, whitespace-only files, and oversized (>2 MB) uploads.
- **Duplicate Tiptap v3 `underline` extension**: `@tiptap/starter-kit` v3 bundles `underline` natively. Removed the duplicate `@tiptap/extension-underline` registration in the editor to eliminate warnings.
- **Autosave cursor/content reset bug**: `EditorView` previously re-synced document content on version bumps from autosave, risking cursor resets mid-typing. Changed the effect dependency to `[initialDoc.id, reloadNonce, editor]` so content only resets when switching documents or manually reloading.
- **Vite native config warning**: Replaced `__dirname` with `import.meta.dirname` in `vite.config.ts` and expanded `optimizeDeps.include` for smooth cold starts.
- **SQLite `document_shares` CHECK migration**: Added a transactional table rebuild in `server/db.ts` (`PRAGMA foreign_keys = OFF/ON`) so pre-existing databases upgrade cleanly to allow `'commenter'` without losing share rows.
- **`/favicon.ico` 404 error**: Added `public/favicon.svg`, `<link rel="icon">` metadata in `index.html`, a dedicated `GET /favicon.ico` handler in `server.ts`, and a Vercel rewrite rule.
- **Static Vercel deployment `/api/*` 404 (`Unable to open Draftspace`)**: Added `vercel.json` and `src/lib/localBackend.ts` with targeted fallback detection in `src/lib/api.ts` so the deployed site runs interactively in the browser without masking genuine Express JSON errors.

## 4. Independent Engineering Decisions

- **Preserved the native runtime stack**: Used Vite + React + Express + Node.js built-in `node:sqlite` instead of forcing Next.js/Prisma onto a Vite workspace, documenting the choice transparently.
- **Token-based Markdown import**: Traversed `marked.lexer()` tokens into Tiptap JSON rather than generating HTML strings, preventing raw HTML injection.
- **Hashed server sessions when running Node**: Used `HttpOnly` cookies mapped to SHA-256-hashed random tokens in SQLite `sessions`, reserving `localStorage` (`draftspace_local_workspace_v1`) strictly for the static-host fallback when no Express backend is present.
- **Per-user starring**: Modeled `document_stars` as a join table so collaborators maintain independent Starred lists on shared documents.
- **Non-destructive version restore**: Restoring an earlier snapshot saves both a `Before restore` checkpoint and a `Restored vX` snapshot so no edit is ever silently lost.

## 5. Verification Executed

All checks below were actually run in the local environment before packaging:

- **Automated tests (`npm test` / `vitest run`)**: **8/8 passed** (1 test file, 358 ms) covering document creation, rich-text JSON persistence, `409 VERSION_CONFLICT`, `viewer`/`commenter`/`editor` RBAC, comment CRUD/resolve/delete rules, version checkpoints and restore, presence mode downgrade and revoke cleanup, `.md`/`.txt` import validation, Markdown export, live HTTP API authorization, and `localBackend` static-host parity. (Note: Node 22 prints the standard non-fatal `ExperimentalWarning: SQLite is an experimental feature` notice.)
- **Type checking (`npm run lint` / `tsc --noEmit`)**: Passed cleanly.
- **Production build (`npm run build` / `vite build`)**: Built cleanly in 1.59 s (`dist/index.html`, `dist/assets/*`, `dist/favicon.svg`, `dist/src/assets/images/*`).
- **Live deployment check**: `curl -sI https://draftspace-ajaia.vercel.app/` returned `HTTP/2 200`.
- **Environment limitation**: No Chromium, Chrome, or Playwright binary is installed in this container, so automated headless browser screenshots could not be captured here. Genuine screenshots must be captured directly from the live browser deployment.
