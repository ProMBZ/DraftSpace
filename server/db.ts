import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { TiptapDocument } from '../src/types/domain.ts';

export const DEMO_USERS_SEED = [
  {
    id: 'user_alex',
    name: 'Alex',
    email: 'alex@draftspace.demo',
    avatarUrl: '/src/assets/images/avatar_alex_1798482609923.jpg',
  },
  {
    id: 'user_jordan',
    name: 'Jordan',
    email: 'jordan@draftspace.demo',
    avatarUrl: '/src/assets/images/avatar_jordan_1798482612690.jpg',
  },
  {
    id: 'user_sam',
    name: 'Sam',
    email: 'sam@draftspace.demo',
    avatarUrl: '/src/assets/images/avatar_sam_1798482610928.jpg',
  },
] as const;

const SEED_DOCUMENTS: Array<{
  id: string;
  title: string;
  ownerId: string;
  content: TiptapDocument;
  hoursAgo: number;
  starredBy: string[];
  shares: Array<{ id: string; userId: string; role: 'viewer' | 'commenter' | 'editor' }>;
}> = [
  {
    id: 'doc_product_brief',
    title: 'Q1 Product Direction Brief',
    ownerId: 'user_alex',
    hoursAgo: 2,
    starredBy: ['user_alex', 'user_jordan'],
    shares: [
      { id: 'share_brief_jordan', userId: 'user_jordan', role: 'editor' },
      { id: 'share_brief_sam', userId: 'user_sam', role: 'viewer' },
    ],
    content: {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Q1 Product Direction Brief' }] },
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Our goal this quarter is to make everyday writing and team handoffs effortless without adding unnecessary tool complexity. We are focusing on ',
            },
            { type: 'text', marks: [{ type: 'bold' }], text: 'clarity, reliability, and fast editing flow' },
            { type: 'text', text: '.' },
          ],
        },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Key priorities' }] },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [
                    { type: 'text', marks: [{ type: 'bold' }], text: 'Reliable autosave:' },
                    { type: 'text', text: ' Confirm every edit against SQLite before marking a document saved.' },
                  ],
                },
              ],
            },
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [
                    { type: 'text', marks: [{ type: 'bold' }], text: 'Frictionless imports:' },
                    { type: 'text', text: ' Convert existing Markdown notes and plain text outlines directly into editable drafts.' },
                  ],
                },
              ],
            },
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [
                    { type: 'text', marks: [{ type: 'bold' }], text: 'Clear permissions:' },
                    { type: 'text', text: ' Enforce Viewer, Commenter, and Editor access rules on every server request.' },
                  ],
                },
              ],
            },
          ],
        },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Next milestones' }] },
        {
          type: 'orderedList',
          content: [
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Complete usability review with Jordan and Sam by Friday.' }] }],
            },
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Verify mobile toolbar spacing across small viewports.' }] }],
            },
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Finalize onboarding notes for new contributors.' }] }],
            },
          ],
        },
      ],
    },
  },
  {
    id: 'doc_api_notes',
    title: 'Backend Storage & Permissions Notes',
    ownerId: 'user_jordan',
    hoursAgo: 7,
    starredBy: ['user_jordan'],
    shares: [
      { id: 'share_api_alex', userId: 'user_alex', role: 'editor' },
    ],
    content: {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Backend Storage & Permissions' }] },
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Every document stores its rich-text structure as validated ProseMirror JSON inside SQLite. Foreign keys remain enabled on every database connection so document shares stay consistent.',
            },
          ],
        },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Access rules' }] },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [
                    { type: 'text', marks: [{ type: 'underline' }], text: 'Owner' },
                    { type: 'text', text: ' — full editing control, deletion, and collaborator management.' },
                  ],
                },
              ],
            },
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [
                    { type: 'text', marks: [{ type: 'underline' }], text: 'Editor' },
                    { type: 'text', text: ' — can edit and save title or content, cannot delete or modify sharing.' },
                  ],
                },
              ],
            },
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [
                    { type: 'text', marks: [{ type: 'underline' }], text: 'Commenter' },
                    { type: 'text', text: ' — can read and post discussion comments without altering document text.' },
                  ],
                },
              ],
            },
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [
                    { type: 'text', marks: [{ type: 'underline' }], text: 'Viewer' },
                    { type: 'text', text: ' — read-only access enforced both in the editor and at the API boundary.' },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  },
  {
    id: 'doc_research_synthesis',
    title: 'Customer Interview Synthesis',
    ownerId: 'user_sam',
    hoursAgo: 26,
    starredBy: ['user_sam', 'user_alex'],
    shares: [
      { id: 'share_research_alex', userId: 'user_alex', role: 'viewer' },
    ],
    content: {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Customer Interview Synthesis' }] },
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Across twelve conversations this month, writers consistently asked for ',
            },
            { type: 'text', marks: [{ type: 'italic' }], text: 'less visual noise' },
            { type: 'text', text: ' and faster ways to bring existing Markdown notes into a shared workspace.' },
          ],
        },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Recurring themes' }] },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'Teams want confidence that edits are saved before closing a laptop tab.' }],
                },
              ],
            },
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'Clear separation between Owned drafts and Shared documents saves time during standups.' }],
                },
              ],
            },
          ],
        },
      ],
    },
  },
  {
    id: 'doc_release_checklist',
    title: 'Launch Readiness Checklist',
    ownerId: 'user_alex',
    hoursAgo: 52,
    starredBy: [],
    shares: [],
    content: {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Launch Readiness Checklist' }] },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Private working draft before sharing with the broader team.' },
          ],
        },
        {
          type: 'orderedList',
          content: [
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Double-check Markdown import formatting for nested lists.' }] }],
            },
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Test Viewer restriction by switching demo accounts.' }] }],
            },
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Review README and architecture notes before submission.' }] }],
            },
          ],
        },
      ],
    },
  },
  {
    id: 'doc_editorial_style',
    title: 'Editorial Style Guide',
    ownerId: 'user_alex',
    hoursAgo: 98,
    starredBy: ['user_alex'],
    shares: [
      { id: 'share_style_sam', userId: 'user_sam', role: 'editor' },
    ],
    content: {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Editorial Style Guide' }] },
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Keep sentences direct, active, and concise. Lead with the takeaway before unpacking supporting details.',
            },
          ],
        },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Formatting conventions' }] },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Use Heading 1 once for the document title or opening banner.' }] }],
            },
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Group related ideas beneath short Heading 2 sections.' }] }],
            },
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Reserve bold text for scannable lead-ins rather than entire sentences.' }] }],
            },
          ],
        },
      ],
    },
  },
];

let singletonDb: DatabaseSync | null = null;

export function getDefaultDbPath(): string {
  return process.env.DRAFTSPACE_DB_PATH || path.resolve(process.cwd(), 'data', 'draftspace.db');
}

export function initializeDatabase(dbPath: string = getDefaultDbPath()): DatabaseSync {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);

  // Enforce referential integrity & reliable concurrent read/write mode
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  db.exec('PRAGMA busy_timeout = 5000;');

  runMigrations(db);
  seedDatabase(db);

  return db;
}

export function getDb(): DatabaseSync {
  if (!singletonDb) {
    singletonDb = initializeDatabase();
  }
  return singletonDb;
}

export function runMigrations(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      avatar_url TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      content_json TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS document_shares (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('viewer', 'commenter', 'editor')),
      created_at TEXT NOT NULL,
      UNIQUE (document_id, user_id),
      FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS document_stars (
      document_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (document_id, user_id),
      FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS document_comments (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL,
      author_id TEXT NOT NULL,
      body TEXT NOT NULL,
      resolved INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
      FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS document_versions (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL,
      version INTEGER NOT NULL,
      title TEXT NOT NULL,
      content_json TEXT NOT NULL,
      author_id TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT 'Saved',
      created_at TEXT NOT NULL,
      FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
      FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS document_presence (
      document_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      mode TEXT NOT NULL CHECK (mode IN ('viewing', 'editing')),
      last_seen_at TEXT NOT NULL,
      PRIMARY KEY (document_id, user_id),
      FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_documents_owner_updated
      ON documents (owner_id, updated_at DESC);

    CREATE INDEX IF NOT EXISTS idx_document_shares_user
      ON document_shares (user_id);

    CREATE INDEX IF NOT EXISTS idx_document_shares_document
      ON document_shares (document_id);

    CREATE INDEX IF NOT EXISTS idx_document_stars_user
      ON document_stars (user_id);

    CREATE INDEX IF NOT EXISTS idx_document_comments_doc
      ON document_comments (document_id, created_at ASC);

    CREATE INDEX IF NOT EXISTS idx_document_versions_doc
      ON document_versions (document_id, created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_document_presence_doc
      ON document_presence (document_id, last_seen_at DESC);

    CREATE INDEX IF NOT EXISTS idx_sessions_expires
      ON sessions (expires_at);
  `);

  // Upgrade existing databases whose document_shares CHECK constraint only allowed viewer/editor
  const shareTableMeta = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'document_shares'")
    .get() as { sql?: string } | undefined;

  if (shareTableMeta?.sql && !shareTableMeta.sql.includes("'commenter'")) {
    db.exec('PRAGMA foreign_keys = OFF;');
    try {
      db.exec(`
        BEGIN TRANSACTION;
        CREATE TABLE document_shares_new (
          id TEXT PRIMARY KEY,
          document_id TEXT NOT NULL,
          user_id TEXT NOT NULL,
          role TEXT NOT NULL CHECK (role IN ('viewer', 'commenter', 'editor')),
          created_at TEXT NOT NULL,
          UNIQUE (document_id, user_id),
          FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
        INSERT INTO document_shares_new (id, document_id, user_id, role, created_at)
          SELECT id, document_id, user_id, role, created_at FROM document_shares;
        DROP TABLE document_shares;
        ALTER TABLE document_shares_new RENAME TO document_shares;
        CREATE INDEX IF NOT EXISTS idx_document_shares_user ON document_shares (user_id);
        CREATE INDEX IF NOT EXISTS idx_document_shares_document ON document_shares (document_id);
        COMMIT;
      `);
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }
}

export function seedDatabase(db: DatabaseSync): void {
  const now = new Date();
  const baseTimestamp = now.toISOString();

  const insertUser = db.prepare(`
    INSERT INTO users (id, name, email, avatar_url, created_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      email = excluded.email,
      avatar_url = excluded.avatar_url
  `);

  for (const user of DEMO_USERS_SEED) {
    insertUser.run(user.id, user.name, user.email, user.avatarUrl, baseTimestamp);
  }

  // Only seed sample documents if the documents table is completely empty
  const existingCount = db.prepare('SELECT COUNT(*) AS count FROM documents').get() as { count: number };
  if (existingCount.count === 0) {
    const insertDoc = db.prepare(`
      INSERT INTO documents (id, title, content_json, owner_id, version, created_at, updated_at)
      VALUES (?, ?, ?, ?, 1, ?, ?)
    `);

    const insertShare = db.prepare(`
      INSERT INTO document_shares (id, document_id, user_id, role, created_at)
      VALUES (?, ?, ?, ?, ?)
    `);

    const insertStar = db.prepare(`
      INSERT INTO document_stars (document_id, user_id, created_at)
      VALUES (?, ?, ?)
    `);

    for (const doc of SEED_DOCUMENTS) {
      const updatedAt = new Date(now.getTime() - doc.hoursAgo * 60 * 60 * 1000).toISOString();
      const createdAt = new Date(now.getTime() - (doc.hoursAgo + 24) * 60 * 60 * 1000).toISOString();

      insertDoc.run(
        doc.id,
        doc.title,
        JSON.stringify(doc.content),
        doc.ownerId,
        createdAt,
        updatedAt
      );

      for (const share of doc.shares) {
        insertShare.run(share.id, doc.id, share.userId, share.role, createdAt);
      }

      for (const userId of doc.starredBy) {
        insertStar.run(doc.id, userId, updatedAt);
      }
    }
  }

  // Ensure every existing document has at least one baseline version snapshot
  const versionCount = db.prepare('SELECT COUNT(*) AS count FROM document_versions').get() as { count: number };
  if (versionCount.count === 0) {
    const allDocs = db
      .prepare('SELECT id, title, content_json, owner_id, version, created_at FROM documents')
      .all() as Array<{
      id: string;
      title: string;
      content_json: string;
      owner_id: string;
      version: number;
      created_at: string;
    }>;

    const insertVersion = db.prepare(`
      INSERT INTO document_versions (id, document_id, version, title, content_json, author_id, reason, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const d of allDocs) {
      insertVersion.run(
        `ver_seed_${d.id}`,
        d.id,
        d.version,
        d.title,
        d.content_json,
        d.owner_id,
        'Initial draft',
        d.created_at
      );
    }
  }

  // Seed starter review comments on Q1 Product Direction Brief if comments table is empty
  const commentCount = db.prepare('SELECT COUNT(*) AS count FROM document_comments').get() as { count: number };
  if (commentCount.count === 0) {
    const hasBrief = db
      .prepare('SELECT id FROM documents WHERE id = ?')
      .get('doc_product_brief') as { id: string } | undefined;

    if (hasBrief) {
      const insertComment = db.prepare(`
        INSERT INTO document_comments (id, document_id, author_id, body, resolved, created_at, updated_at)
        VALUES (?, ?, ?, ?, 0, ?, ?)
      `);
      const t1 = new Date(now.getTime() - 90 * 60 * 1000).toISOString();
      const t2 = new Date(now.getTime() - 45 * 60 * 1000).toISOString();
      insertComment.run(
        'cmt_seed_1',
        'doc_product_brief',
        'user_jordan',
        'Optimistic version checks are wired on PATCH /api/documents/:id so stale autosaves return 409 safely.',
        t1,
        t1
      );
      insertComment.run(
        'cmt_seed_2',
        'doc_product_brief',
        'user_sam',
        'The editorial spacing reads nicely on desktop. Worth adding a PDF print view before handoff.',
        t2,
        t2
      );
    }
  }
}
