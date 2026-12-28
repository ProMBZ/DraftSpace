# Submission Index — Draftspace

**Product**: Draftspace — *Your workspace for better ideas.*
**Assessment**: Ajaia LLC AI-Native Full Stack Developer Assessment

## Deliverable Status

| # | Deliverable                | Status     | Location                                                     |
| - | -------------------------- | ---------- | ------------------------------------------------------------ |
| 1 | Local full-stack app       | Completed  | Project root (`http://localhost:3000`)                       |
| 2 | Source code archive        | Completed  | `submission_package/source_code/Draftspace_Source_Code.zip`  |
| 3 | README                     | Completed  | `README.md` & `submission_package/documentation/README.md`   |
| 4 | Architecture note          | Completed  | `ARCHITECTURE.md` & `submission_package/documentation/ARCHITECTURE.md` |
| 5 | AI workflow report         | Completed  | `AI_WORKFLOW.md` & `submission_package/documentation/AI_WORKFLOW.md` |
| 6 | Submission index           | Completed  | `SUBMISSION.md` & `submission_package/documentation/SUBMISSION.md` |
| 7 | Google Drive handoff doc   | Completed  | `submission_package/GOOGLE_DRIVE_HANDOFF.md`                 |
| 8 | Live product URL           | **Pending**| `submission_package/links/LIVE_PRODUCT_URL.txt` (`PENDING DEPLOYMENT`) |
| 9 | Walkthrough video URL      | **Pending**| `submission_package/links/WALKTHROUGH_VIDEO_URL.txt` (`PENDING VIDEO RECORDING`) |
| 10| Live browser screenshots   | **Pending**| `submission_package/screenshots/SCREENSHOTS_CHECKLIST.md` (no headless browser in container) |

## Demo Credentials (Demo Authentication)

No passwords required. Switch accounts using the sidebar account switcher or `Ctrl/⌘ + K`:

- **Alex**: `alex@draftspace.demo` (default active user)
- **Jordan**: `jordan@draftspace.demo`
- **Sam**: `sam@draftspace.demo`

## Implemented Functionality (Verified)

### Workspace Dashboard
- Collapsible desktop sidebar & mobile slide-over drawer with `All Documents`, `My Documents`, `Shared With Me`, and `Starred` views with live counts.
- Search by title, content preview, or owner name.
- Sort by last modified (newest/oldest) and title (A–Z / Z–A).
- Grid / List view toggle for document sections.
- `Ctrl/⌘ + K` Quick Open command palette for jumping to documents, creating/importing drafts, changing views, or switching demo accounts.
- Recent Documents cards with reading time estimates and relative modified timestamps.
- Contextual actions menu (Open, Rename, Share, Star/Unstar, Delete with confirmation).
- Skeleton loaders, error recovery banners, and empty states.

### Document Management, Rich-Text Editor & Collaboration
- Create (`Untitled Document`), open, inline rename, modal rename, star/unstar, export as `.md`, `Export PDF (Print)` with clean print stylesheet, and owner-only delete with confirmation modal.
- Tiptap v3 editor with active toolbar controls: Bold, Italic, Underline, Heading 1, Heading 2, Normal paragraph, Bulleted list, Numbered list, Undo, Redo.
- Debounced autosave (750 ms) backed by SQLite with `Unsaved changes`, `Saving…`, `Saved`, `Not saved · Retry`, and `Out of date · Reload` states.
- Optimistic version locking (`409 VERSION_CONFLICT`) preventing stale autosaves from overwriting newer edits.
- Uninterrupted cursor/typing during autosave round-trips (`reloadNonce` sync).
- **Live Presence Indicators**: Stacked studio avatars of other active collaborators (12 s heartbeat polling, 35 s window) with role and mode tooltips.
- **Comments Drawer**: Slide-over panel with `Open`/`Resolved` tabs, `Ctrl/⌘ + Enter` submit, resolve/reopen, and inline delete confirmation (read-only for `Viewer`).
- **Version History**: Auto-snapshots (45 s coalescing, 40-snapshot cap), manual checkpoints, plain-text preview, and safe restore (`Before restore` + `Restored vX` snapshots).

### File Import & Export
- Drag-and-drop & file-picker upload modal for `.md` and `.txt` (max 2 MB).
- Client and server validation for extension, MIME type, 0-byte empty files, whitespace-only files, and oversized (>2 MB) files.
- Safe `marked.lexer()` token-to-Tiptap JSON conversion preserving headings, paragraphs, emphasis, lists, blockquotes, and code blocks.
- Client-side `Download as .md` export and `Export PDF (Print)` (`@media print` sheet) from the editor menu.

### Sharing & Authorization
- Owner-only sharing dialog showing document title, owner, collaborator list, role legend, email invitation, `Viewer`/`Commenter`/`Editor` selector, live permission updates, and inline two-step removal confirmation.
- Strict server-side RBAC enforced on every `/api/documents*` route (`401` unauthenticated, `403` Viewer comment/edit writes, Commenter edit/restore/other-user resolve, Editor delete/share/other-user comment delete, post-revoke access, `409` duplicate share, `400` self-share, `404` unknown email).
- `HttpOnly` session cookie mapped to SHA-256-hashed tokens in SQLite `sessions` table, persisting across page refreshes.

## Known Limitations & Environment Notes

- **Demo auth only**: Accounts are passwordless seeded profiles for prototype evaluation, clearly labeled as demo authentication in the UI.
- **No automated screenshots captured**: Headless Chromium/Playwright is unavailable in this container environment; screenshots must be taken manually from a browser using the checklist in `submission_package/screenshots/SCREENSHOTS_CHECKLIST.md`.
- **Single local Node stack**: Uses Vite + React + Express + Node 22 built-in `node:sqlite` instead of Next.js/Prisma (matches the workspace template).
- **`@google/genai` template dependency**: Present in `package.json` from the base starter template; unused by Draftspace core logic.

## Features Intentionally Deprioritized

- Real-time keystroke CRDT sync (heartbeat presence indicators implemented instead)
- Production authentication / SSO / password management
- Organizations, workspaces, billing, and subscriptions
- DOCX parsing (Markdown and TXT implemented reliably instead)

## Possible Next Improvements

1. Deploy with a persistent SQLite volume (or migrate `server/db.ts` to hosted PostgreSQL/Turso) for a live public URL.
2. Add inline text-anchor highlights and `@mentions` inside the comments drawer.
3. Add side-by-side rich-text diff view inside the version history drawer.
4. Add Playwright E2E browser tests and automated screenshot capture in CI.
