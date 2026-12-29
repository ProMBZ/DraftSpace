import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';
import { initializeDatabase } from '../server/db.ts';
import { createExpressApp } from '../server/app.ts';
import { localBackend } from '../src/lib/localBackend.ts';
import {
  addCommentForUser,
  addShareForOwner,
  AppError,
  createCheckpointForUser,
  createDocumentForUser,
  deleteCommentForUser,
  deleteDocumentForUser,
  getDocumentForUser,
  importDocumentForUser,
  listCommentsForUser,
  listDocumentsForUser,
  listVersionsForUser,
  recordPresenceHeartbeat,
  restoreVersionForUser,
  revokeShareForOwner,
  toggleStarForUser,
  updateCommentForUser,
  updateDocumentForUser,
  updateShareForOwner,
} from '../server/documentService.ts';
import { parseImportedFile } from '../src/lib/markdownImport.ts';
import { tiptapToMarkdown } from '../src/lib/exportMarkdown.ts';
import type { TiptapDocument } from '../src/types/domain.ts';

const ALEX_ID = 'user_alex';
const JORDAN_ID = 'user_jordan';
const SAM_ID = 'user_sam';

const RICH_CONTENT: TiptapDocument = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Roadmap Notes' }] },
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Keep ' },
        { type: 'text', marks: [{ type: 'bold' }], text: 'bold' },
        { type: 'text', text: ', ' },
        { type: 'text', marks: [{ type: 'italic' }], text: 'italic' },
        { type: 'text', text: ', and ' },
        { type: 'text', marks: [{ type: 'underline' }], text: 'underline' },
        { type: 'text', text: ' intact.' },
      ],
    },
    {
      type: 'bulletList',
      content: [
        { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Alpha' }] }] },
        { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Beta' }] }] },
      ],
    },
    {
      type: 'orderedList',
      content: [
        { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'First' }] }] },
        { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Second' }] }] },
      ],
    },
  ],
};

describe('Draftspace document service & authorization', () => {
  let db: DatabaseSync;

  beforeAll(() => {
    db = initializeDatabase(':memory:');
  });

  afterAll(() => {
    db.close();
  });

  it('creates a blank document with default title and owner access', () => {
    const doc = createDocumentForUser(db, ALEX_ID);
    expect(doc.title).toBe('Untitled Document');
    expect(doc.ownerId).toBe(ALEX_ID);
    expect(doc.role).toBe('owner');
    expect(doc.version).toBe(1);
    expect(doc.content.type).toBe('doc');

    // Non-shared users cannot see or open it
    const samDocs = listDocumentsForUser(db, SAM_ID);
    expect(samDocs.some((d) => d.id === doc.id)).toBe(false);
    expect(() => getDocumentForUser(db, doc.id, SAM_ID)).toThrow(AppError);
  });

  it('persists rich-text JSON updates and prevents stale writes via version checks', () => {
    const created = createDocumentForUser(db, ALEX_ID, { title: 'Initial Title' });

    const updated = updateDocumentForUser(db, created.id, ALEX_ID, {
      title: 'Updated Roadmap',
      content: RICH_CONTENT,
      expectedVersion: created.version,
    });

    expect(updated.title).toBe('Updated Roadmap');
    expect(updated.version).toBe(2);
    expect(updated.content).toEqual(RICH_CONTENT);

    // Reopening returns identical structured JSON
    const reopened = getDocumentForUser(db, created.id, ALEX_ID);
    expect(reopened.content).toEqual(RICH_CONTENT);
    expect(reopened.title).toBe('Updated Roadmap');

    // Stale save attempt with old version 1 must fail with 409 VERSION_CONFLICT
    try {
      updateDocumentForUser(db, created.id, ALEX_ID, {
        title: 'Stale Overwrite',
        expectedVersion: 1,
      });
      expect.unreachable('Expected VERSION_CONFLICT');
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).status).toBe(409);
      expect((err as AppError).code).toBe('VERSION_CONFLICT');
    }
  });

  it('enforces viewer restrictions, editor permissions, and immediate revocation', () => {
    const doc = createDocumentForUser(db, ALEX_ID, {
      title: 'Shared Spec',
      content: RICH_CONTENT,
    });

    // Share with Jordan as Viewer
    const share = addShareForOwner(db, doc.id, ALEX_ID, {
      email: 'jordan@draftspace.demo',
      role: 'viewer',
    });
    expect(share.role).toBe('viewer');

    // Duplicate share is rejected
    expect(() =>
      addShareForOwner(db, doc.id, ALEX_ID, { email: 'jordan@draftspace.demo', role: 'editor' })
    ).toThrow(/already has access/i);

    // Self-share is rejected
    expect(() =>
      addShareForOwner(db, doc.id, ALEX_ID, { email: 'alex@draftspace.demo', role: 'editor' })
    ).toThrow(/already own/i);

    // Unknown user email is rejected
    expect(() =>
      addShareForOwner(db, doc.id, ALEX_ID, { email: 'stranger@example.com', role: 'viewer' })
    ).toThrow(/No registered demo user/i);

    // Viewer can read, appears in list
    const jordanDoc = getDocumentForUser(db, doc.id, JORDAN_ID);
    expect(jordanDoc.role).toBe('viewer');
    expect(jordanDoc.shares).toBeUndefined();
    expect(listDocumentsForUser(db, JORDAN_ID).some((d) => d.id === doc.id)).toBe(true);

    // Viewer CANNOT edit, delete, or share
    expect(() =>
      updateDocumentForUser(db, doc.id, JORDAN_ID, { title: 'Blocked Edit' })
    ).toThrow(/read-only/i);
    expect(() => deleteDocumentForUser(db, doc.id, JORDAN_ID)).toThrow(/owner/i);
    expect(() =>
      addShareForOwner(db, doc.id, JORDAN_ID, { email: 'sam@draftspace.demo', role: 'viewer' })
    ).toThrow(/owner/i);

    // Owner upgrades Jordan to Editor
    const promoted = updateShareForOwner(db, doc.id, ALEX_ID, JORDAN_ID, 'editor');
    expect(promoted.role).toBe('editor');

    // Editor CAN edit and save changes
    const edited = updateDocumentForUser(db, doc.id, JORDAN_ID, {
      title: 'Shared Spec (Revised by Jordan)',
    });
    expect(edited.title).toBe('Shared Spec (Revised by Jordan)');

    // Editor STILL CANNOT delete or modify sharing
    expect(() => deleteDocumentForUser(db, doc.id, JORDAN_ID)).toThrow(/owner/i);
    expect(() =>
      addShareForOwner(db, doc.id, JORDAN_ID, { email: 'sam@draftspace.demo', role: 'viewer' })
    ).toThrow(/owner/i);

    // Owner stars doesn't overwrite Jordan's personal star
    toggleStarForUser(db, doc.id, JORDAN_ID, true);
    expect(getDocumentForUser(db, doc.id, JORDAN_ID).isStarred).toBe(true);
    expect(getDocumentForUser(db, doc.id, ALEX_ID).isStarred).toBe(false);

    // Revoking access immediately blocks Jordan from reading or editing
    revokeShareForOwner(db, doc.id, ALEX_ID, JORDAN_ID);
    expect(listDocumentsForUser(db, JORDAN_ID).some((d) => d.id === doc.id)).toBe(false);
    expect(() => getDocumentForUser(db, doc.id, JORDAN_ID)).toThrow(AppError);
    expect(() =>
      updateDocumentForUser(db, doc.id, JORDAN_ID, { title: 'Post-revoke Edit' })
    ).toThrow(AppError);
  });
});

describe('Markdown and TXT file import', () => {
  it('converts Markdown headings, emphasis, and lists into structured Tiptap JSON', () => {
    const markdown = [
      '# Project Kickoff',
      '',
      'Summary with **bold** and *italic* details.',
      '',
      '## Goals',
      '- Ship editor',
      '- Test sharing',
      '',
      '1. Review notes',
      '2. Share draft',
    ].join('\n');

    const parsed = parseImportedFile('kickoff-notes.md', markdown);
    expect(parsed.title).toBe('Project Kickoff');

    const nodeTypes = parsed.content.content.map((n) => n.type);
    expect(nodeTypes).toContain('heading');
    expect(nodeTypes).toContain('paragraph');
    expect(nodeTypes).toContain('bulletList');
    expect(nodeTypes).toContain('orderedList');

    const paragraph = parsed.content.content.find((n) => n.type === 'paragraph');
    const marks = (paragraph?.content ?? []).flatMap((c) => (c.marks ?? []).map((m) => m.type));
    expect(marks).toContain('bold');
    expect(marks).toContain('italic');

    const exported = tiptapToMarkdown(parsed.content);
    expect(exported).toContain('# Project Kickoff');
    expect(exported).toContain('**bold**');
    expect(exported).toContain('*italic*');
    expect(exported).toContain('- Ship editor');
    expect(exported).toContain('1. Review notes');
  });

  it('converts plain text files into paragraph blocks and rejects invalid uploads', () => {
    const db = initializeDatabase(':memory:');
    try {
      const imported = importDocumentForUser(db, ALEX_ID, {
        filename: 'meeting-notes.txt',
        mimeType: 'text/plain',
        size: 42,
        content: 'First paragraph.\n\nSecond paragraph line 1.\nLine 2.',
      });
      expect(imported.title).toBe('meeting notes');
      expect(imported.content.content.length).toBe(2);

      // Invalid file extension rejected
      expect(() =>
        importDocumentForUser(db, ALEX_ID, {
          filename: 'script.exe',
          mimeType: 'application/octet-stream',
          size: 100,
          content: 'MZ',
        })
      ).toThrow(/\.txt.*and.*\.md/i);

      // Zero-byte empty file rejected
      expect(() =>
        importDocumentForUser(db, ALEX_ID, {
          filename: 'empty.md',
          mimeType: 'text/markdown',
          size: 0,
          content: '',
        })
      ).toThrow(/empty/i);

      // Whitespace-only file rejected
      expect(() =>
        importDocumentForUser(db, ALEX_ID, {
          filename: 'blank.md',
          mimeType: 'text/markdown',
          size: 3,
          content: '   ',
        })
      ).toThrow(/no readable text/i);

      // Oversized (>2 MB) file rejected
      const oversized = 'a'.repeat(2 * 1024 * 1024 + 128);
      expect(() =>
        importDocumentForUser(db, ALEX_ID, {
          filename: 'large.txt',
          mimeType: 'text/plain',
          size: oversized.length,
          content: oversized,
        })
      ).toThrow(/2 MB/i);
    } finally {
      db.close();
    }
  });
});

describe('HTTP API integration & server-side authorization', () => {
  let db: DatabaseSync;
  let server: http.Server;
  let baseUrl: string;
  let alexToken: string;
  let jordanToken: string;

  async function apiCall(
    path: string,
    token: string | null,
    init: RequestInit = {}
  ): Promise<{ status: number; body: Record<string, unknown> }> {
    const headers = new Headers(init.headers);
    if (token) headers.set('Authorization', `Bearer ${token}`);
    headers.set('X-Requested-With', 'Draftspace');
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    const res = await fetch(`${baseUrl}${path}`, { ...init, headers });
    const body = (await res.json()) as Record<string, unknown>;
    return { status: res.status, body };
  }

  beforeAll(async () => {
    db = initializeDatabase(':memory:');
    const app = createExpressApp(db);
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Failed to bind test server');
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const alexSession = await apiCall('/api/auth/session', null, {
      method: 'POST',
      body: JSON.stringify({ email: 'alex@draftspace.demo' }),
    });
    alexToken = String(alexSession.body.token);

    const jordanSession = await apiCall('/api/auth/session', null, {
      method: 'POST',
      body: JSON.stringify({ email: 'jordan@draftspace.demo' }),
    });
    jordanToken = String(jordanSession.body.token);
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  });

  it('rejects unauthenticated requests and enforces viewer/editor HTTP permissions', async () => {
    // Unauthenticated call returns 401
    const unauth = await apiCall('/api/documents', null);
    expect(unauth.status).toBe(401);

    // Alex creates a document
    const created = await apiCall('/api/documents', alexToken, {
      method: 'POST',
      body: JSON.stringify({ title: 'API Auth Check' }),
    });
    expect(created.status).toBe(201);
    const docId = String((created.body.document as { id: string }).id);

    // Jordan cannot read before sharing
    const blockedGet = await apiCall(`/api/documents/${docId}`, jordanToken);
    expect(blockedGet.status).toBe(403);

    // Alex shares with Jordan as Viewer
    const shareRes = await apiCall(`/api/documents/${docId}/shares`, alexToken, {
      method: 'POST',
      body: JSON.stringify({ email: 'jordan@draftspace.demo', role: 'viewer' }),
    });
    expect(shareRes.status).toBe(201);

    // Jordan CAN read
    const viewerGet = await apiCall(`/api/documents/${docId}`, jordanToken);
    expect(viewerGet.status).toBe(200);

    // Jordan CANNOT modify via direct PATCH API call
    const viewerPatch = await apiCall(`/api/documents/${docId}`, jordanToken, {
      method: 'PATCH',
      body: JSON.stringify({ title: 'Unauthorized Title Change' }),
    });
    expect(viewerPatch.status).toBe(403);

    // Alex upgrades Jordan to Editor
    const promoteRes = await apiCall(`/api/documents/${docId}/shares/${JORDAN_ID}`, alexToken, {
      method: 'PATCH',
      body: JSON.stringify({ role: 'editor' }),
    });
    expect(promoteRes.status).toBe(200);

    // Jordan CAN now PATCH
    const editorPatch = await apiCall(`/api/documents/${docId}`, jordanToken, {
      method: 'PATCH',
      body: JSON.stringify({ title: 'Authorized Editor Change' }),
    });
    expect(editorPatch.status).toBe(200);

    // Jordan CANNOT manage shares or delete
    const editorShare = await apiCall(`/api/documents/${docId}/shares`, jordanToken, {
      method: 'POST',
      body: JSON.stringify({ email: 'sam@draftspace.demo', role: 'viewer' }),
    });
    expect(editorShare.status).toBe(403);

    const editorDelete = await apiCall(`/api/documents/${docId}`, jordanToken, {
      method: 'DELETE',
    });
    expect(editorDelete.status).toBe(403);

    // Alex revokes Jordan's access
    const revokeRes = await apiCall(`/api/documents/${docId}/shares/${JORDAN_ID}`, alexToken, {
      method: 'DELETE',
    });
    expect(revokeRes.status).toBe(200);

    // Jordan loses access immediately
    const postRevokeGet = await apiCall(`/api/documents/${docId}`, jordanToken);
    expect(postRevokeGet.status).toBe(403);
  });

  it('enforces commenter role, comments lifecycle, version history restore, and presence via service & HTTP', () => {
    const localDb = initializeDatabase(':memory:');
    try {
      const doc = createDocumentForUser(localDb, ALEX_ID, {
        title: 'Version One',
        content: RICH_CONTENT,
      });

      // Baseline version snapshot created automatically
      const initialVersions = listVersionsForUser(localDb, doc.id, ALEX_ID);
      expect(initialVersions.length).toBe(1);
      expect(initialVersions[0].title).toBe('Version One');

      // Alex adds checkpoint & updates document
      const checkpoint = createCheckpointForUser(localDb, doc.id, ALEX_ID, 'Before rewrite');
      const revised = updateDocumentForUser(localDb, doc.id, ALEX_ID, {
        title: 'Version Two',
        content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Rewritten body.' }] }] },
      });
      expect(revised.title).toBe('Version Two');

      // Share with Sam as viewer and Jordan as commenter
      addShareForOwner(localDb, doc.id, ALEX_ID, { email: 'sam@draftspace.demo', role: 'viewer' });
      addShareForOwner(localDb, doc.id, ALEX_ID, { email: 'jordan@draftspace.demo', role: 'commenter' });

      // Viewer CANNOT comment
      expect(() => addCommentForUser(localDb, doc.id, SAM_ID, 'Blocked viewer comment')).toThrow(/Viewers cannot/i);

      // Commenter CAN comment, resolve own, delete own — CANNOT edit doc or restore versions
      const cmt = addCommentForUser(localDb, doc.id, JORDAN_ID, 'Consider restoring the intro.');
      expect(cmt.body).toBe('Consider restoring the intro.');
      expect(listCommentsForUser(localDb, doc.id, ALEX_ID).length).toBe(1);

      expect(() =>
        updateDocumentForUser(localDb, doc.id, JORDAN_ID, { title: 'Commenter Hack' })
      ).toThrow(/Commenters can view and comment/i);

      expect(() =>
        restoreVersionForUser(localDb, doc.id, checkpoint.id, JORDAN_ID)
      ).toThrow(/Only owners and editors/i);

      const resolved = updateCommentForUser(localDb, doc.id, cmt.id, JORDAN_ID, { resolved: true });
      expect(resolved.resolved).toBe(true);

      // Commenter cannot delete Alex's comment
      const alexComment = addCommentForUser(localDb, doc.id, ALEX_ID, 'Owner note.');
      expect(() => deleteCommentForUser(localDb, doc.id, alexComment.id, JORDAN_ID)).toThrow(/Only the comment author/i);

      // Presence: commenter requesting 'editing' is downgraded server-side to 'viewing'
      recordPresenceHeartbeat(localDb, doc.id, ALEX_ID, 'editing');
      const presence = recordPresenceHeartbeat(localDb, doc.id, JORDAN_ID, 'editing');
      const jordanPresence = presence.find((p) => p.userId === JORDAN_ID);
      const alexPresence = presence.find((p) => p.userId === ALEX_ID);
      expect(jordanPresence?.mode).toBe('viewing');
      expect(alexPresence?.mode).toBe('editing');

      // Revoking Jordan immediately clears Jordan's presence
      revokeShareForOwner(localDb, doc.id, ALEX_ID, JORDAN_ID);
      const afterRevokePresence = recordPresenceHeartbeat(localDb, doc.id, ALEX_ID, 'editing');
      expect(afterRevokePresence.some((p) => p.userId === JORDAN_ID)).toBe(false);

      // Owner restores checkpoint safely (preserves pre-restore snapshot)
      const restored = restoreVersionForUser(localDb, doc.id, checkpoint.id, ALEX_ID);
      expect(restored.title).toBe('Version One');
      expect(restored.content).toEqual(RICH_CONTENT);
      const afterRestoreVersions = listVersionsForUser(localDb, doc.id, ALEX_ID);
      expect(afterRestoreVersions.some((v) => v.reason === 'Before restore')).toBe(true);
      expect(afterRestoreVersions.some((v) => v.reason.startsWith('Restored'))).toBe(true);

      // Owner can delete commenter's comment
      deleteCommentForUser(localDb, doc.id, cmt.id, ALEX_ID);
      expect(listCommentsForUser(localDb, doc.id, ALEX_ID).length).toBe(1);
    } finally {
      localDb.close();
    }
  });

  it('provides full workspace parity via localBackend when deployed without Node.js API', () => {
    const session = localBackend.getSession();
    expect(session.user.email).toBe('alex@draftspace.demo');
    expect(localBackend.listDocuments().length).toBeGreaterThanOrEqual(4);

    // Create, share as commenter, verify Viewer/Commenter RBAC, checkpoint & restore
    const created = localBackend.createDocument({ title: 'Static Host Check', content: RICH_CONTENT });
    localBackend.addShare(created.id, 'jordan@draftspace.demo', 'commenter');
    localBackend.addShare(created.id, 'sam@draftspace.demo', 'viewer');

    const cp = localBackend.createCheckpoint(created.id, 'Checkpoint A');
    localBackend.updateDocument(created.id, { title: 'Edited Title', expectedVersion: created.version });

    // Stale expectedVersion triggers 409 VERSION_CONFLICT
    expect(() =>
      localBackend.updateDocument(created.id, { title: 'Stale', expectedVersion: created.version })
    ).toThrow(/updated in another session/i);

    // Switch to Sam (Viewer): blocked from editing and commenting
    localBackend.switchDemoUser('sam@draftspace.demo');
    expect(() => localBackend.addComment(created.id, 'Blocked')).toThrow(/Viewers cannot/i);
    expect(() => localBackend.updateDocument(created.id, { title: 'Nope' })).toThrow(/read-only/i);

    // Switch to Jordan (Commenter): can comment, cannot edit or restore
    localBackend.switchDemoUser('jordan@draftspace.demo');
    const cmt = localBackend.addComment(created.id, 'Looks solid.');
    expect(cmt.body).toBe('Looks solid.');
    expect(() => localBackend.updateDocument(created.id, { title: 'Nope' })).toThrow(/read-only/i);
    expect(() => localBackend.restoreVersion(created.id, cp.id)).toThrow(/Only owners and editors/i);

    // Switch back to Alex (Owner): restore checkpoint safely and clean up
    localBackend.switchDemoUser('alex@draftspace.demo');
    const restored = localBackend.restoreVersion(created.id, cp.id);
    expect(restored.title).toBe('Static Host Check');

    const imported = localBackend.importDocument({
      filename: 'static-import.md',
      mimeType: 'text/markdown',
      size: 24,
      content: '# Imported Heading\nBody',
    });
    expect(imported.title).toBe('Imported Heading');

    localBackend.deleteDocument(imported.id);
    localBackend.deleteDocument(created.id);
  });
});
