# Submission Summary — Draftspace

- **Product Name:** Draftspace
- **Tagline:** *Your workspace for better ideas.*
- **Assessment:** Ajaia LLC AI-Native Full Stack Developer Assessment
- **Short Description:** A collaborative, Google Docs–inspired document workspace featuring rich-text editing, debounced autosave with optimistic concurrency, `.md`/`.txt` import, Markdown and PDF export, live collaborator presence, comments, version history, and role-based sharing.
- **Live Product URL:** https://draftspace-ajaia.vercel.app/
- **Walkthrough Video:** https://www.loom.com/share/06f7e5ca3c18414a858600aacedfcf1a
- **LinkedIn:** https://www.linkedin.com/in/mbz1415/

## Package Contents (`Draftspace - Ajaia LLC Assessment/`)

| Folder / File                                    | Status    | Notes                                                                    |
| ------------------------------------------------ | --------- | ------------------------------------------------------------------------ |
| `01 - Source Code/Draftspace_Source_Code.zip`    | Ready     | Clean runnable archive (excludes `node_modules`, `dist`, `data`, `.git`, secrets) |
| `02 - Documentation/README.md`                   | Ready     | Setup, features, demo accounts, import/export, and verification commands |
| `02 - Documentation/ARCHITECTURE.md`             | Ready     | Real codebase layout, SQLite schema, autosave, RBAC matrix, and tradeoffs |
| `02 - Documentation/AI_WORKFLOW.md`              | Ready     | Honest AI tool usage, debugging log, decisions, and executed test results |
| `02 - Documentation/SUBMISSION.md`               | Ready     | This submission summary and deliverable checklist                        |
| `03 - Links/LIVE_PRODUCT_URL.txt`                | Ready     | Contains `https://draftspace-ajaia.vercel.app/` (verified `HTTP/2 200`)  |
| `03 - Links/WALKTHROUGH_VIDEO_URL.txt`           | Pending   | Contains `WALKTHROUGH VIDEO LINK: PENDING` until recorded                |
| `03 - Links/LINKEDIN_PROFILE_URL.txt`            | Ready     | Contains the verified LinkedIn profile URL |\n| `04 - Screenshots/SCREENSHOTS_INDEX.md`          | Ready     | Index for three genuine live-app screenshots captured from the browser |

## Implemented Features

- **Workspace Dashboard**: Collapsible sidebar / mobile drawer (`All Documents`, `My Documents`, `Shared With Me`, `Starred`), live counts, centered search bar, sorting, Grid/List toggle, miniature white paper preview cards, and `Ctrl/⌘ + K` Quick Open command palette.
- **Rich-Text Editor**: Tiptap v3 canvas styled as a US Letter sheet with a floating rounded formatting toolbar (Bold, Italic, Underline, H1, H2, Paragraph, Bulleted/Numbered Lists, Undo/Redo), inline title editing, word count, reading time, `Download as .md`, and clean `@media print` PDF export.
- **Autosave & Concurrency**: 750 ms debounced autosave with smooth hairline progress indicator, retry handling, cursor preservation during saves, and optimistic version checks (`409 VERSION_CONFLICT`).
- **Collaboration & History**: Live collaborator presence strip (12 s heartbeat, 35 s window), `Open`/`Resolved` comments drawer, and version history with 45 s coalescing, 40-snapshot cap, manual checkpoints, preview, and non-destructive restore.
- **File Import**: Drag-and-drop or file-picker import for `.md` and `.txt` files (up to 2 MB) converted safely from tokens to structured Tiptap JSON.
- **Sharing & Permissions**: Owner-only collaborator dialog with `Viewer`, `Commenter`, and `Editor` roles, live role changes, two-step removal confirmation, and strict authorization enforcement.
- **Static Deployment Parity**: Automatic fallback to `src/lib/localBackend.ts` (`localStorage`) when served from a static host without a Node.js API (such as Vercel), while preserving Express + SQLite persistence locally and on Node 22+ hosts.

## Technology Stack

React 19, TypeScript, Vite 8, Tailwind CSS v4, Tiptap v3, Motion, Lucide React, Zod v4, `marked`, Express 4, Node.js `node:sqlite` (`DatabaseSync`), and Vitest.

## Demo Accounts (Passwordless Demo Auth)

Switch accounts anytime using the sidebar account switcher or `Ctrl/⌘ + K`:

- **Alex** — `alex@draftspace.demo` (default active user; owns brief, checklist, and style guide)
- **Jordan** — `jordan@draftspace.demo` (owns backend notes; Editor on Alex's brief)
- **Sam** — `sam@draftspace.demo` (owns interview synthesis; Viewer on brief, Editor on style guide)

## Actual Verification Results

Executed directly against this codebase before packaging:

- `npm test` (`vitest run`): **8/8 tests passed** (1 test file, 358 ms), covering CRUD, rich-text JSON, `409 VERSION_CONFLICT`, `viewer`/`commenter`/`editor` RBAC, comments lifecycle, version checkpoints and restore, presence mode downgrade and revoke cleanup, `.md`/`.txt` import/export, live HTTP API authorization, and `localBackend` parity.
- `npm run lint` (`tsc --noEmit`): **Passed cleanly**.
- `npm run build` (`vite build`): **Succeeded cleanly** (1.59 s).
- Live URL check (`curl -sI https://draftspace-ajaia.vercel.app/`): **`HTTP/2 200`**.

## Known Limitations

- **Demo authentication only**: Seeded passwordless profiles for reviewer convenience (not production auth/SSO).
- **Static-host persistence**: The live Vercel deployment runs without a persistent server database, so edits, comments, and shares on `draftspace-ajaia.vercel.app` persist in each visitor's browser `localStorage` via `src/lib/localBackend.ts`. Full multi-session SQLite persistence runs locally via `npm run dev` or `NODE_ENV=production npm start` on Node.js 22+.
- **Screenshots**: Three genuine screenshots were captured from the live product in a browser and added under `04 - Screenshots/`.
- **Unused template/duplicate packages**: `@google/genai` (base starter template) and `@tiptap/extension-underline` (bundled natively in `StarterKit` v3) remain listed in `package.json` without being imported.

## Intentionally Deprioritized & Future Improvements

- **Deprioritized for MVP**: Real-time keystroke CRDT sync, production SSO/password auth, organizations/billing, and DOCX parsing.
- **Future improvements**:
  1. Host the Express API with a managed PostgreSQL/Turso database for cross-device live persistence.
  2. Add inline text-anchor comment highlights and `@mentions`.
  3. Add rich-text diff previews in the version history drawer.
  4. Add Playwright E2E tests and automated screenshot capture in CI.
