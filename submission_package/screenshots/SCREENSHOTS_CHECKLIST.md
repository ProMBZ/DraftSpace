# Screenshots Checklist

Automated headless browser tooling (Playwright / Chromium) is not available in this container environment, so screenshots were **not** fabricated or mocked.

Capture the following **6 real screenshots** directly from the running app at `http://localhost:3000` (using desktop ~1440×900 and mobile ~390×844 viewports) and save them inside this folder:

1. `01_dashboard_desktop.png` — Main workspace dashboard signed in as Alex (`alex@draftspace.demo`), showing sidebar, Recent Documents cards, My Documents, Shared With Me, search/sort controls, and Grid/List toggle.
2. `02_editor_rich_text.png` — Open `Q1 Product Direction Brief` (or a newly created draft) displaying Heading 1, Heading 2, bold, italic/underline, bulleted/numbered lists, formatting toolbar with active state, `Saved` indicator, and word count/reading time footer.
3. `03_sharing_dialog.png` — Owner-only Share dialog open on `Q1 Product Direction Brief` showing Owner (Alex), Jordan (`Editor`), Sam (`Viewer`), `Commenter` option in role dropdown, and invitation input.
4. `04_shared_viewer_mode.png` — Switched to Sam (`sam@draftspace.demo`) opening `Q1 Product Direction Brief` showing the `View only` header indicator, disabled toolbar controls, and read-only banner.
5. `05_import_dialog.png` — Import Document modal showing the drag-and-drop zone, supported `.md`/`.txt` formats, and 2 MB limit note.
6. `06_mobile_dashboard_or_editor.png` — Mobile viewport (`390×844`) demonstrating responsive header/drawer or scrollable editor formatting toolbar with zero horizontal overflow.

Optional bonus shots:
7. `07_command_palette.png` — `Ctrl/⌘ + K` Quick Open command palette open over the dashboard.
8. `08_comments_and_history.png` — Editor showing the live `Comments` or `History` slide-over drawer and stacked presence avatars.
