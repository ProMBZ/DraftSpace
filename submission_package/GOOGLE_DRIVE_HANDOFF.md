# Google Drive Handoff — Draftspace (Ajaia LLC Assessment)

This document is self-contained so another ChatGPT conversation can organize, polish, and prepare the final Google Drive submission folder without needing to rediscover the codebase.

---

## 1. Product Information

- **Product Name**: Draftspace
- **Tagline**: *Your workspace for better ideas.*
- **Product Description**: A lightweight, polished collaborative document workspace inspired by Google Docs, Notion, and Linear. Users can create documents, format them in a distraction-free rich-text editor, import Markdown and plain text files, export Markdown or PDF copies, collaborate with live presence indicators and comments, restore earlier versions from history, organize with search/sort/stars/layout views, and share documents with real server-enforced Viewer, Commenter, and Editor permissions.
- **Problem It Solves**: Provides a fast, calm writing environment with trustworthy database-backed persistence and clear access control—avoiding bloated enterprise chrome while still proving full-stack architecture and authorization rigor.
- **Target Users**: Product leads, engineers, writers, and small teams drafting briefs, specs, meeting notes, and research syntheses.
- **Visual Identity**: Warm-neutral architectural canvas (`#F7F7F5`), crisp white paper surfaces (`#FFFFFF`), quiet sidebar wash (`#EFEFEC`), hairline borders (`#E4E4DF`), deep charcoal ink (`#171717`), and restrained cobalt-indigo accent (`#3730A3`). Typography uses `Plus Jakarta Sans` (display/headings), `DM Sans` (body/prose), and `JetBrains Mono` (keyboard hints/code/tabular numerals).
- **Technology Stack**:
  - Frontend: React 19, TypeScript, Vite 8, Tailwind CSS v4, Motion, Lucide React
  - Rich-Text Editor: Tiptap v3 (`@tiptap/react`, `@tiptap/starter-kit` with native `underline`, `@tiptap/extension-placeholder`)
  - Backend: Express 4 unified with Vite middleware (`server.ts`)
  - Database: Local SQLite via Node.js 22 built-in `node:sqlite` (`DatabaseSync`), WAL mode, foreign keys ON
  - Validation & Parsing: Zod v4, `marked` lexer → structured Tiptap JSON (no raw HTML injection)
  - Testing: Vitest (unit, import/export, and HTTP API authorization tests)
- **Architecture Summary**: Single-process TypeScript app on port `3000`. All documents are stored as validated ProseMirror/Tiptap JSON in `./data/draftspace.db` across eight tables (`users`, `documents`, `document_shares`, `document_stars`, `sessions`, `document_comments`, `document_versions`, `document_presence`). Active demo sessions use SHA-256-hashed opaque tokens stored in SQLite and sent via `HttpOnly` cookies (with Bearer header support for automated tests). Every mutating endpoint checks CSRF headers (`X-Requested-With: Draftspace` or matching `Origin`) and strict server-side ownership/role permissions.

> **Important Stack Note**: Although the original assessment prompt referenced Next.js/Prisma, this workspace template runs Vite + React + Express + Node 22 `node:sqlite`. All documentation states this accurately and transparently.

---

## 2. Core User Journeys

1. **Create & Write**: Click `New Document` → rename inline → format headings, bold, italic, underline, lists → observe `Unsaved changes` → `Saving…` → `Saved` → return to dashboard → refresh browser → reopen with formatting intact.
2. **Organize & Find**: Filter via sidebar (`All Documents`, `My Documents`, `Shared With Me`, `Starred`), search by title/content/owner, sort by modified date or title, toggle Grid/List views, or press `Ctrl/⌘ + K` to jump anywhere instantaneously.
3. **Import & Export**: Click `Import Document` → drop or select `.md` or `.txt` (max 2 MB) → validated client-side & server-side → parsed safely into Tiptap JSON → persisted and opened immediately. Export any open draft via `Download as .md` or `Export PDF (Print)` from the editor `⋯` menu.
4. **Share, Comment, Presence & History**: Owner opens `Share` → invites demo user as `Viewer`, `Commenter`, or `Editor` → switches demo account → `Viewer` sees `View only` and locked comments (`403` on writes) → `Commenter` posts & manages own comments while body stays read-only (`403` on edits) → `Editor` edits, saves, checks active presence avatars, saves checkpoints, and restores earlier versions (with automatic `Before restore` snapshots) → Owner revokes access with inline `Remove`/`Cancel` confirmation → revoked user immediately receives `403` and disappears from presence.

---

## 3. Feature Inventory & Verification Status

| Feature | What It Does | How to Demonstrate | Status | Limitations |
| --- | --- | --- | --- | --- |
| Dashboard & Sidebar | Collapsible desktop sidebar, mobile drawer, live counts, Recent cards, My/Shared tables, search, sort, Grid/List toggle | Inspect landing page, search, sort, toggle List/Grid, resize viewport | Verified (API + build) | Manual visual screenshot pending |
| Quick Open (`Ctrl/⌘ + K`) | Instant keyboard palette for docs, actions, navigation, and demo account switching | Press `Ctrl/⌘ + K` or click `Quick open` in top bar | Verified (build) | — |
| Rich-Text Editor (Tiptap v3) | B, I, U, H1, H2, Paragraph, Bullet list, Numbered list, Undo, Redo, reading time, word count | Open any doc and format using toolbar or shortcuts | Verified (Tiptap v3 duplicate underline fixed) | Link editing disabled in toolbar intentionally |
| Debounced Autosave | 750 ms debounce, Saving/Saved/Retry/Conflict UI, optimistic locking (`expectedVersion`) | Edit doc, wait <1 s for `Saved`, refresh page | Verified (unit + live HTTP `409` check) | — |
| `.md` / `.txt` Import | Drag-and-drop or picker upload, validation (ext, MIME, empty, >2 MB), token-based parsing | Import a `.md` with headings & lists, then try `.pdf` or empty file | Verified (unit + live HTTP `201`/`400`) | DOCX intentionally excluded |
| `.md` & PDF Export | Client-side Markdown download and clean `@media print` PDF sheet from editor menu | Open editor `⋯` → `Download as .md` or `Export PDF (Print)` | Verified (build + unit round-trip) | — |
| Live Presence Indicators | Stacked studio avatars of other active collaborators (12 s heartbeat, 35 s window) | Open same doc across two demo sessions/tabs | Verified (unit + live HTTP) | Heartbeat-based (no CRDT cursors) |
| Comments Drawer | Slide-over `Open`/`Resolved` comments with `Ctrl/⌘ + Enter`, resolve, inline delete | Open `Comments` on `Q1 Product Direction Brief` | Verified (unit + live HTTP `201`/`403`) | Document-level comments (no inline anchor highlight) |
| Version History | Auto-snapshots (45 s coalescing, 40 cap), named checkpoints, preview, safe restore | Open `History`, save checkpoint, preview & restore | Verified (unit + live HTTP `201`/`403`/`200`) | Plain-text preview (no side-by-side diff) |
| Demo Accounts | Seeded Alex, Jordan, Sam with persistent `HttpOnly` SQLite sessions | Use bottom-left account switcher or `Ctrl/⌘ + K` | Verified (live HTTP + refresh persistence) | Prototype demo auth (no passwords) |
| Sharing & RBAC | Owner-only Share dialog, Viewer/Commenter/Editor roles, live updates, inline revoke confirmation, strict API `403` enforcement | Follow Viewer → Commenter → Editor → Revoke flow across Alex/Jordan/Sam | Verified (unit + live HTTP `403`/`200`/`409`) | — |
| Automated Tests | Vitest unit + HTTP integration suite | Run `npm test` (7/7 passing) | Verified (`7/7 passed`) | No headless Playwright E2E in container |
| Security Hygiene | Parameterized SQL, Zod schemas, CSRF checks, hashed tokens, zero raw HTML sinks, `bun audit` 0 vulns | Inspect `server/` and run `bun audit` | Verified | — |

---

## 4. Demo Access Details

No passwords required. Use the account switcher at the bottom of the sidebar (or press `Ctrl/⌘ + K`).

| Name | Email | How to Demonstrate |
| --- | --- | --- |
| **Alex** | `alex@draftspace.demo` | Default account. Owns `Q1 Product Direction Brief` (shared with Jordan as Editor, Sam as Viewer), `Launch Readiness Checklist`, and `Editorial Style Guide`. |
| **Jordan** | `jordan@draftspace.demo` | Owns `Backend Storage & Permissions Notes` (shared with Alex as Editor). Sees `Q1 Product Direction Brief` as Editor in `Shared With Me`. |
| **Sam** | `sam@draftspace.demo` | Owns `Customer Interview Synthesis` (shared with Alex as Viewer). Sees `Q1 Product Direction Brief` as **View only** (`Viewer`) and `Editorial Style Guide` as Editor. |

---

## 5. Deliverable Files in `submission_package/`

- `submission_package/source_code/Draftspace_Source_Code.zip` — Clean source archive excluding `node_modules/`, `dist/`, `data/`, `.env`, `.git/`, and `submission_package/`.
- `submission_package/documentation/README.md` — Setup, SQLite DB, demo accounts, import formats, and test commands.
- `submission_package/documentation/ARCHITECTURE.md` — Structure, schema, autosave, optimistic locking, import pipeline, RBAC matrix, and tradeoffs.
- `submission_package/documentation/AI_WORKFLOW.md` — Honest report on AI tools used, bug fixes, engineering choices, and verification performed.
- `submission_package/documentation/SUBMISSION.md` — Deliverable index clearly labeling Completed vs Pending items.
- `submission_package/links/LIVE_PRODUCT_URL.txt` — Marked `PENDING DEPLOYMENT` with deployment instructions.
- `submission_package/links/WALKTHROUGH_VIDEO_URL.txt` — Marked `PENDING VIDEO RECORDING` with a 3–5 minute demo outline.
- `submission_package/screenshots/SCREENSHOTS_CHECKLIST.md` — Checklist of 6 real browser screenshots to capture (headless browser unavailable in container).
- `submission_package/GOOGLE_DRIVE_HANDOFF.md` — This handoff guide.

---

## 6. Recommended Google Drive Folder Structure

```text
Draftspace - Ajaia LLC Assessment/
│
├── 01 - Source Code/
│   └── Draftspace_Source_Code.zip
│
├── 02 - Documentation/
│   ├── README.md
│   ├── ARCHITECTURE.md
│   ├── AI_WORKFLOW.md
│   └── SUBMISSION.md
│
├── 03 - Demo and Screenshots/
│   └── Screenshots/
│       └── (Upload the 6 screenshots captured from the live app)
│
└── 04 - Links/
    ├── Live Product URL.txt
    └── Walkthrough Video URL.txt
```

---

## 7. Remaining Human Tasks Before Submitting to Ajaia

1. **Capture Screenshots**: Open `http://localhost:3000` (or the deployed URL) and capture the 6 views listed in `submission_package/screenshots/SCREENSHOTS_CHECKLIST.md`.
2. **Deploy Live Product (Optional/Required by Final Submission)**: Deploy with Node.js 22+ and update `Live Product URL.txt` and `SUBMISSION.md`.
3. **Record Walkthrough Video**: Follow the 3–5 minute script in `WALKTHROUGH_VIDEO_URL.txt`, upload to Loom / unlisted YouTube, and paste the verified URL into `Walkthrough Video URL.txt`.
4. **Upload & Check Permissions**: Upload the folder above to Google Drive and confirm sharing access is set to *"Anyone with the link can view"* before sending the link to Ajaia LLC.
