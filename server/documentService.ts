import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  EMPTY_TIPTAP_DOC,
  type DemoUser,
  type DocumentAccessRole,
  type DocumentComment,
  type DocumentDetail,
  type DocumentSummary,
  type DocumentVersionDetail,
  type DocumentVersionSummary,
  type PresenceEntry,
  type ShareRecord,
  type ShareRole,
  type TiptapDocument,
} from '../src/types/domain.ts';
import { countWords, getPreviewText } from '../src/lib/contentUtils.ts';
import { parseImportedFile } from '../src/lib/markdownImport.ts';
import { validateImportFileMeta } from '../src/lib/validation.ts';
import { getUserByEmail } from './auth.ts';

export class AppError extends Error {
  status: number;
  code?: string;
  details?: Record<string, unknown>;

  constructor(status: number, message: string, code?: string, details?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const PRESENCE_ACTIVE_WINDOW_MS = 35_000;
const AUTO_SNAPSHOT_COALESCE_MS = 45_000;
const MAX_VERSIONS_PER_DOC = 40;

interface DocumentJoinedRow {
  id: string;
  title: string;
  content_json: string;
  owner_id: string;
  version: number;
  created_at: string;
  updated_at: string;
  owner_name: string;
  owner_email: string;
  owner_avatar_url: string | null;
  owner_created_at: string;
  share_role: ShareRole | null;
  is_starred: number;
  share_count: number;
  comment_count: number;
}

interface ShareJoinedRow {
  id: string;
  document_id: string;
  user_id: string;
  role: ShareRole;
  created_at: string;
  user_name: string;
  user_email: string;
  user_avatar_url: string | null;
  user_created_at: string;
}

interface CommentJoinedRow {
  id: string;
  document_id: string;
  author_id: string;
  body: string;
  resolved: number;
  created_at: string;
  updated_at: string;
  author_name: string;
  author_email: string;
  author_avatar_url: string | null;
  author_created_at: string;
}

interface VersionJoinedRow {
  id: string;
  document_id: string;
  version: number;
  title: string;
  content_json: string;
  author_id: string;
  reason: string;
  created_at: string;
  author_name: string;
  author_email: string;
  author_avatar_url: string | null;
  author_created_at: string;
}

interface PresenceJoinedRow {
  user_id: string;
  mode: 'viewing' | 'editing';
  last_seen_at: string;
  user_name: string;
  user_email: string;
  user_avatar_url: string | null;
  user_created_at: string;
  owner_id: string;
  share_role: ShareRole | null;
}

function parseContentJson(raw: string): TiptapDocument {
  try {
    const parsed = JSON.parse(raw) as TiptapDocument;
    if (parsed && parsed.type === 'doc' && Array.isArray(parsed.content)) {
      return parsed;
    }
  } catch {
    // Fallback safely to an empty document structure
  }
  return EMPTY_TIPTAP_DOC;
}

function mapOwnerFromRow(row: DocumentJoinedRow): DemoUser {
  return {
    id: row.owner_id,
    name: row.owner_name,
    email: row.owner_email,
    avatarUrl: row.owner_avatar_url,
    createdAt: row.owner_created_at,
  };
}

function computeRole(row: DocumentJoinedRow, userId: string): DocumentAccessRole | null {
  if (row.owner_id === userId) return 'owner';
  if (row.share_role === 'editor' || row.share_role === 'commenter' || row.share_role === 'viewer') {
    return row.share_role;
  }
  return null;
}

function canEditDocument(role: DocumentAccessRole): boolean {
  return role === 'owner' || role === 'editor';
}

function canCommentOnDocument(role: DocumentAccessRole): boolean {
  return role === 'owner' || role === 'editor' || role === 'commenter';
}

function mapDocumentSummary(row: DocumentJoinedRow, userId: string): DocumentSummary {
  const role = computeRole(row, userId);
  if (!role) {
    throw new AppError(403, 'You do not have access to this document.');
  }
  const content = parseContentJson(row.content_json);
  return {
    id: row.id,
    title: row.title,
    ownerId: row.owner_id,
    owner: mapOwnerFromRow(row),
    role,
    isStarred: Boolean(row.is_starred),
    shareCount: Number(row.share_count ?? 0),
    commentCount: Number(row.comment_count ?? 0),
    previewText: getPreviewText(content),
    wordCount: countWords(content),
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function fetchDocumentRowForUser(db: DatabaseSync, documentId: string, userId: string): DocumentJoinedRow | undefined {
  return db
    .prepare(`
      SELECT
        d.id,
        d.title,
        d.content_json,
        d.owner_id,
        d.version,
        d.created_at,
        d.updated_at,
        u.name AS owner_name,
        u.email AS owner_email,
        u.avatar_url AS owner_avatar_url,
        u.created_at AS owner_created_at,
        ds.role AS share_role,
        CASE WHEN st.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_starred,
        (SELECT COUNT(*) FROM document_shares sc WHERE sc.document_id = d.id) AS share_count,
        (SELECT COUNT(*) FROM document_comments cc WHERE cc.document_id = d.id AND cc.resolved = 0) AS comment_count
      FROM documents d
      INNER JOIN users u ON u.id = d.owner_id
      LEFT JOIN document_shares ds ON ds.document_id = d.id AND ds.user_id = ?
      LEFT JOIN document_stars st ON st.document_id = d.id AND st.user_id = ?
      WHERE d.id = ?
    `)
    .get(userId, userId, documentId) as DocumentJoinedRow | undefined;
}

function requireAccess(db: DatabaseSync, documentId: string, userId: string): {
  row: DocumentJoinedRow;
  role: DocumentAccessRole;
} {
  const row = fetchDocumentRowForUser(db, documentId, userId);
  if (!row) {
    throw new AppError(404, 'Document not found.');
  }
  const role = computeRole(row, userId);
  if (!role) {
    throw new AppError(403, 'You do not have access to this document.');
  }
  return { row, role };
}

function insertVersionSnapshot(
  db: DatabaseSync,
  params: {
    documentId: string;
    version: number;
    title: string;
    contentJson: string;
    authorId: string;
    reason: string;
    createdAt?: string;
    force?: boolean;
  }
): string | null {
  const nowIso = params.createdAt ?? new Date().toISOString();

  if (!params.force) {
    const latest = db
      .prepare(`
        SELECT id, author_id, reason, created_at
        FROM document_versions
        WHERE document_id = ?
        ORDER BY created_at DESC
        LIMIT 1
      `)
      .get(params.documentId) as
      | { id: string; author_id: string; reason: string; created_at: string }
      | undefined;

    if (
      latest &&
      latest.author_id === params.authorId &&
      latest.reason === 'Autosave' &&
      Date.now() - new Date(latest.created_at).getTime() < AUTO_SNAPSHOT_COALESCE_MS
    ) {
      db.prepare(`
        UPDATE document_versions
        SET version = ?, title = ?, content_json = ?, created_at = ?
        WHERE id = ?
      `).run(params.version, params.title, params.contentJson, nowIso, latest.id);
      return latest.id;
    }
  }

  const versionId = `ver_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  db.prepare(`
    INSERT INTO document_versions (id, document_id, version, title, content_json, author_id, reason, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    versionId,
    params.documentId,
    params.version,
    params.title,
    params.contentJson,
    params.authorId,
    params.reason,
    nowIso
  );

  // Prune old snapshots beyond MAX_VERSIONS_PER_DOC
  db.prepare(`
    DELETE FROM document_versions
    WHERE document_id = ? AND id NOT IN (
      SELECT id FROM document_versions
      WHERE document_id = ?
      ORDER BY created_at DESC
      LIMIT ?
    )
  `).run(params.documentId, params.documentId, MAX_VERSIONS_PER_DOC);

  return versionId;
}

export function listDocumentsForUser(db: DatabaseSync, userId: string): DocumentSummary[] {
  const rows = db
    .prepare(`
      SELECT
        d.id,
        d.title,
        d.content_json,
        d.owner_id,
        d.version,
        d.created_at,
        d.updated_at,
        u.name AS owner_name,
        u.email AS owner_email,
        u.avatar_url AS owner_avatar_url,
        u.created_at AS owner_created_at,
        ds.role AS share_role,
        CASE WHEN st.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_starred,
        (SELECT COUNT(*) FROM document_shares sc WHERE sc.document_id = d.id) AS share_count,
        (SELECT COUNT(*) FROM document_comments cc WHERE cc.document_id = d.id AND cc.resolved = 0) AS comment_count
      FROM documents d
      INNER JOIN users u ON u.id = d.owner_id
      LEFT JOIN document_shares ds ON ds.document_id = d.id AND ds.user_id = ?
      LEFT JOIN document_stars st ON st.document_id = d.id AND st.user_id = ?
      WHERE d.owner_id = ? OR ds.user_id = ?
      ORDER BY d.updated_at DESC
    `)
    .all(userId, userId, userId, userId) as unknown as DocumentJoinedRow[];

  return rows.map((row) => mapDocumentSummary(row, userId));
}

export function listSharesForDocument(db: DatabaseSync, documentId: string): ShareRecord[] {
  const rows = db
    .prepare(`
      SELECT
        ds.id,
        ds.document_id,
        ds.user_id,
        ds.role,
        ds.created_at,
        u.name AS user_name,
        u.email AS user_email,
        u.avatar_url AS user_avatar_url,
        u.created_at AS user_created_at
      FROM document_shares ds
      INNER JOIN users u ON u.id = ds.user_id
      WHERE ds.document_id = ?
      ORDER BY ds.created_at ASC
    `)
    .all(documentId) as unknown as ShareJoinedRow[];

  return rows.map((row) => ({
    id: row.id,
    documentId: row.document_id,
    userId: row.user_id,
    role: row.role,
    createdAt: row.created_at,
    user: {
      id: row.user_id,
      name: row.user_name,
      email: row.user_email,
      avatarUrl: row.user_avatar_url,
      createdAt: row.user_created_at,
    },
  }));
}

export function getDocumentForUser(db: DatabaseSync, documentId: string, userId: string): DocumentDetail {
  const { row, role } = requireAccess(db, documentId, userId);
  const content = parseContentJson(row.content_json);
  const summary = mapDocumentSummary(row, userId);

  return {
    ...summary,
    content,
    shares: role === 'owner' ? listSharesForDocument(db, documentId) : undefined,
  };
}

export function createDocumentForUser(
  db: DatabaseSync,
  userId: string,
  input: { title?: string; content?: TiptapDocument; snapshotReason?: string } = {}
): DocumentDetail {
  const id = `doc_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const now = new Date().toISOString();
  const title = input.title?.trim() || 'Untitled Document';
  const content = input.content ?? EMPTY_TIPTAP_DOC;
  const contentJson = JSON.stringify(content);

  db.prepare(`
    INSERT INTO documents (id, title, content_json, owner_id, version, created_at, updated_at)
    VALUES (?, ?, ?, ?, 1, ?, ?)
  `).run(id, title, contentJson, userId, now, now);

  insertVersionSnapshot(db, {
    documentId: id,
    version: 1,
    title,
    contentJson,
    authorId: userId,
    reason: input.snapshotReason ?? 'Created',
    createdAt: now,
    force: true,
  });

  return getDocumentForUser(db, id, userId);
}

export function updateDocumentForUser(
  db: DatabaseSync,
  documentId: string,
  userId: string,
  input: {
    title?: string;
    content?: TiptapDocument;
    expectedVersion?: number;
  }
): DocumentDetail {
  const { row, role } = requireAccess(db, documentId, userId);

  if (!canEditDocument(role)) {
    throw new AppError(
      403,
      role === 'commenter'
        ? 'Commenters can view and comment, but cannot edit document content.'
        : 'Viewers have read-only access and cannot save changes.'
    );
  }

  if (input.expectedVersion !== undefined && row.version !== input.expectedVersion) {
    throw new AppError(
      409,
      'This document was updated in another session. Reload to get the latest version before saving.',
      'VERSION_CONFLICT',
      {
        latestVersion: row.version,
        latestUpdatedAt: row.updated_at,
        latestTitle: row.title,
      }
    );
  }

  const nextTitle = input.title !== undefined ? input.title.trim() || 'Untitled Document' : row.title;
  const nextContentJson = input.content !== undefined ? JSON.stringify(input.content) : row.content_json;
  const nextUpdatedAt = new Date().toISOString();

  if (input.expectedVersion !== undefined) {
    const result = db
      .prepare(`
        UPDATE documents
        SET title = ?, content_json = ?, version = version + 1, updated_at = ?
        WHERE id = ? AND version = ?
      `)
      .run(nextTitle, nextContentJson, nextUpdatedAt, documentId, input.expectedVersion);

    if (result.changes === 0) {
      const latest = fetchDocumentRowForUser(db, documentId, userId);
      throw new AppError(
        409,
        'This document was updated in another session. Reload to get the latest version before saving.',
        'VERSION_CONFLICT',
        latest
          ? {
              latestVersion: latest.version,
              latestUpdatedAt: latest.updated_at,
              latestTitle: latest.title,
            }
          : undefined
      );
    }
  } else {
    db.prepare(`
      UPDATE documents
      SET title = ?, content_json = ?, version = version + 1, updated_at = ?
      WHERE id = ?
    `).run(nextTitle, nextContentJson, nextUpdatedAt, documentId);
  }

  const updated = getDocumentForUser(db, documentId, userId);

  insertVersionSnapshot(db, {
    documentId,
    version: updated.version,
    title: updated.title,
    contentJson: nextContentJson,
    authorId: userId,
    reason: 'Autosave',
    createdAt: nextUpdatedAt,
    force: false,
  });

  return updated;
}

export function deleteDocumentForUser(db: DatabaseSync, documentId: string, userId: string): void {
  const { row } = requireAccess(db, documentId, userId);

  if (row.owner_id !== userId) {
    throw new AppError(403, 'Only the document owner can delete this document.');
  }

  db.prepare('DELETE FROM documents WHERE id = ?').run(documentId);
}

export function toggleStarForUser(
  db: DatabaseSync,
  documentId: string,
  userId: string,
  starred: boolean
): DocumentSummary {
  requireAccess(db, documentId, userId);

  if (starred) {
    db.prepare(`
      INSERT INTO document_stars (document_id, user_id, created_at)
      VALUES (?, ?, ?)
      ON CONFLICT (document_id, user_id) DO NOTHING
    `).run(documentId, userId, new Date().toISOString());
  } else {
    db.prepare('DELETE FROM document_stars WHERE document_id = ? AND user_id = ?').run(documentId, userId);
  }

  const updated = fetchDocumentRowForUser(db, documentId, userId);
  return mapDocumentSummary(updated!, userId);
}

export function getSharesForOwner(db: DatabaseSync, documentId: string, userId: string): {
  owner: DemoUser;
  shares: ShareRecord[];
} {
  const { row } = requireAccess(db, documentId, userId);

  if (row.owner_id !== userId) {
    throw new AppError(403, 'Only the document owner can manage sharing settings.');
  }

  return {
    owner: mapOwnerFromRow(row),
    shares: listSharesForDocument(db, documentId),
  };
}

export function addShareForOwner(
  db: DatabaseSync,
  documentId: string,
  ownerUserId: string,
  input: { email: string; role: ShareRole }
): ShareRecord {
  const { row } = requireAccess(db, documentId, ownerUserId);

  if (row.owner_id !== ownerUserId) {
    throw new AppError(403, 'Only the document owner can share this document.');
  }

  const targetUser = getUserByEmail(db, input.email);
  if (!targetUser) {
    throw new AppError(
      404,
      'No registered demo user matches that email. Try alex@draftspace.demo, jordan@draftspace.demo, or sam@draftspace.demo.'
    );
  }

  if (targetUser.id === ownerUserId) {
    throw new AppError(400, 'You already own this document.');
  }

  const existing = db
    .prepare('SELECT id FROM document_shares WHERE document_id = ? AND user_id = ?')
    .get(documentId, targetUser.id) as { id: string } | undefined;

  if (existing) {
    throw new AppError(
      409,
      `${targetUser.name} already has access to this document. Update their permission in the collaborator list.`
    );
  }

  const shareId = `share_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO document_shares (id, document_id, user_id, role, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(shareId, documentId, targetUser.id, input.role, now);

  return {
    id: shareId,
    documentId,
    userId: targetUser.id,
    role: input.role,
    createdAt: now,
    user: targetUser,
  };
}

export function updateShareForOwner(
  db: DatabaseSync,
  documentId: string,
  ownerUserId: string,
  targetUserId: string,
  role: ShareRole
): ShareRecord {
  const { row } = requireAccess(db, documentId, ownerUserId);

  if (row.owner_id !== ownerUserId) {
    throw new AppError(403, 'Only the document owner can update permissions.');
  }

  const result = db
    .prepare(`
      UPDATE document_shares
      SET role = ?
      WHERE document_id = ? AND user_id = ?
    `)
    .run(role, documentId, targetUserId);

  if (result.changes === 0) {
    throw new AppError(404, 'Collaborator share record not found.');
  }

  const shares = listSharesForDocument(db, documentId);
  const updated = shares.find((share) => share.userId === targetUserId);
  if (!updated) {
    throw new AppError(404, 'Collaborator share record not found.');
  }
  return updated;
}

export function revokeShareForOwner(
  db: DatabaseSync,
  documentId: string,
  ownerUserId: string,
  targetUserId: string
): void {
  const { row } = requireAccess(db, documentId, ownerUserId);

  if (row.owner_id !== ownerUserId) {
    throw new AppError(403, 'Only the document owner can revoke access.');
  }

  const result = db
    .prepare('DELETE FROM document_shares WHERE document_id = ? AND user_id = ?')
    .run(documentId, targetUserId);

  if (result.changes === 0) {
    throw new AppError(404, 'Collaborator share record not found.');
  }

  db.prepare('DELETE FROM document_stars WHERE document_id = ? AND user_id = ?').run(documentId, targetUserId);
  db.prepare('DELETE FROM document_presence WHERE document_id = ? AND user_id = ?').run(documentId, targetUserId);
}

export function importDocumentForUser(
  db: DatabaseSync,
  userId: string,
  input: { filename: string; mimeType: string; size: number; content: string }
): DocumentDetail {
  const byteSize = Buffer.byteLength(input.content, 'utf8');
  const effectiveSize = Math.max(input.size, byteSize);

  const metaError = validateImportFileMeta(input.filename, input.mimeType, effectiveSize);
  if (metaError) {
    throw new AppError(400, metaError);
  }

  let parsed: { title: string; content: TiptapDocument };
  try {
    parsed = parseImportedFile(input.filename, input.content);
  } catch (err) {
    throw new AppError(
      400,
      err instanceof Error ? err.message : 'Unable to parse the uploaded file.'
    );
  }

  return createDocumentForUser(db, userId, {
    title: parsed.title,
    content: parsed.content,
    snapshotReason: 'Imported file',
  });
}

// ============================================================================
// REAL-TIME PRESENCE (heartbeat polling backed by SQLite)
// ============================================================================

export function recordPresenceHeartbeat(
  db: DatabaseSync,
  documentId: string,
  userId: string,
  requestedMode: 'viewing' | 'editing'
): PresenceEntry[] {
  const { role } = requireAccess(db, documentId, userId);
  const safeMode = canEditDocument(role) ? requestedMode : 'viewing';
  const nowIso = new Date().toISOString();

  db.prepare(`
    INSERT INTO document_presence (document_id, user_id, mode, last_seen_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT (document_id, user_id) DO UPDATE SET
      mode = excluded.mode,
      last_seen_at = excluded.last_seen_at
  `).run(documentId, userId, safeMode, nowIso);

  return getActivePresenceForUser(db, documentId, userId);
}

export function getActivePresenceForUser(
  db: DatabaseSync,
  documentId: string,
  userId: string
): PresenceEntry[] {
  requireAccess(db, documentId, userId);
  const cutoffIso = new Date(Date.now() - PRESENCE_ACTIVE_WINDOW_MS).toISOString();

  db.prepare('DELETE FROM document_presence WHERE last_seen_at < ?').run(cutoffIso);

  const rows = db
    .prepare(`
      SELECT
        p.user_id,
        p.mode,
        p.last_seen_at,
        u.name AS user_name,
        u.email AS user_email,
        u.avatar_url AS user_avatar_url,
        u.created_at AS user_created_at,
        d.owner_id,
        ds.role AS share_role
      FROM document_presence p
      INNER JOIN users u ON u.id = p.user_id
      INNER JOIN documents d ON d.id = p.document_id
      LEFT JOIN document_shares ds ON ds.document_id = p.document_id AND ds.user_id = p.user_id
      WHERE p.document_id = ? AND p.last_seen_at >= ?
      ORDER BY p.last_seen_at DESC
    `)
    .all(documentId, cutoffIso) as unknown as PresenceJoinedRow[];

  return rows
    .filter((r) => r.user_id === r.owner_id || r.share_role !== null)
    .map((r) => ({
      userId: r.user_id,
      mode: r.mode,
      lastSeenAt: r.last_seen_at,
      role: r.user_id === r.owner_id ? 'owner' : (r.share_role as ShareRole),
      user: {
        id: r.user_id,
        name: r.user_name,
        email: r.user_email,
        avatarUrl: r.user_avatar_url,
        createdAt: r.user_created_at,
      },
    }));
}

// ============================================================================
// COMMENTS (Owner, Editor, and Commenter roles)
// ============================================================================

function mapCommentRow(row: CommentJoinedRow): DocumentComment {
  return {
    id: row.id,
    documentId: row.document_id,
    authorId: row.author_id,
    body: row.body,
    resolved: Boolean(row.resolved),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    author: {
      id: row.author_id,
      name: row.author_name,
      email: row.author_email,
      avatarUrl: row.author_avatar_url,
      createdAt: row.author_created_at,
    },
  };
}

export function listCommentsForUser(
  db: DatabaseSync,
  documentId: string,
  userId: string
): DocumentComment[] {
  requireAccess(db, documentId, userId);

  const rows = db
    .prepare(`
      SELECT
        c.id,
        c.document_id,
        c.author_id,
        c.body,
        c.resolved,
        c.created_at,
        c.updated_at,
        u.name AS author_name,
        u.email AS author_email,
        u.avatar_url AS author_avatar_url,
        u.created_at AS author_created_at
      FROM document_comments c
      INNER JOIN users u ON u.id = c.author_id
      WHERE c.document_id = ?
      ORDER BY c.resolved ASC, c.created_at ASC
    `)
    .all(documentId) as unknown as CommentJoinedRow[];

  return rows.map(mapCommentRow);
}

export function addCommentForUser(
  db: DatabaseSync,
  documentId: string,
  userId: string,
  body: string
): DocumentComment {
  const { role } = requireAccess(db, documentId, userId);

  if (!canCommentOnDocument(role)) {
    throw new AppError(403, 'Viewers cannot add comments. Ask the owner for Commenter or Editor access.');
  }

  const trimmed = body.trim();
  if (!trimmed) {
    throw new AppError(400, 'Comment cannot be empty.');
  }

  const id = `cmt_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO document_comments (id, document_id, author_id, body, resolved, created_at, updated_at)
    VALUES (?, ?, ?, ?, 0, ?, ?)
  `).run(id, documentId, userId, trimmed, now, now);

  const row = db
    .prepare(`
      SELECT
        c.id, c.document_id, c.author_id, c.body, c.resolved, c.created_at, c.updated_at,
        u.name AS author_name, u.email AS author_email, u.avatar_url AS author_avatar_url, u.created_at AS author_created_at
      FROM document_comments c
      INNER JOIN users u ON u.id = c.author_id
      WHERE c.id = ?
    `)
    .get(id) as unknown as CommentJoinedRow;

  return mapCommentRow(row);
}

export function updateCommentForUser(
  db: DatabaseSync,
  documentId: string,
  commentId: string,
  userId: string,
  input: { body?: string; resolved?: boolean }
): DocumentComment {
  const { role } = requireAccess(db, documentId, userId);

  if (!canCommentOnDocument(role)) {
    throw new AppError(403, 'Viewers cannot modify comments.');
  }

  const existing = db
    .prepare('SELECT id, author_id, body, resolved FROM document_comments WHERE id = ? AND document_id = ?')
    .get(commentId, documentId) as
    | { id: string; author_id: string; body: string; resolved: number }
    | undefined;

  if (!existing) {
    throw new AppError(404, 'Comment not found.');
  }

  if (input.body !== undefined && existing.author_id !== userId) {
    throw new AppError(403, 'Only the comment author can edit this comment.');
  }

  if (input.resolved !== undefined && role === 'commenter' && existing.author_id !== userId) {
    throw new AppError(403, 'Commenters can only resolve their own comments.');
  }

  const nextBody = input.body !== undefined ? input.body.trim() : existing.body;
  const nextResolved = input.resolved !== undefined ? (input.resolved ? 1 : 0) : existing.resolved;
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE document_comments
    SET body = ?, resolved = ?, updated_at = ?
    WHERE id = ? AND document_id = ?
  `).run(nextBody, nextResolved, now, commentId, documentId);

  const row = db
    .prepare(`
      SELECT
        c.id, c.document_id, c.author_id, c.body, c.resolved, c.created_at, c.updated_at,
        u.name AS author_name, u.email AS author_email, u.avatar_url AS author_avatar_url, u.created_at AS author_created_at
      FROM document_comments c
      INNER JOIN users u ON u.id = c.author_id
      WHERE c.id = ?
    `)
    .get(commentId) as unknown as CommentJoinedRow;

  return mapCommentRow(row);
}

export function deleteCommentForUser(
  db: DatabaseSync,
  documentId: string,
  commentId: string,
  userId: string
): void {
  const { role } = requireAccess(db, documentId, userId);

  const existing = db
    .prepare('SELECT id, author_id FROM document_comments WHERE id = ? AND document_id = ?')
    .get(commentId, documentId) as { id: string; author_id: string } | undefined;

  if (!existing) {
    throw new AppError(404, 'Comment not found.');
  }

  if (role !== 'owner' && existing.author_id !== userId) {
    throw new AppError(403, 'Only the comment author or document owner can delete this comment.');
  }

  db.prepare('DELETE FROM document_comments WHERE id = ? AND document_id = ?').run(commentId, documentId);
}

// ============================================================================
// VERSION HISTORY (Snapshots & Restore)
// ============================================================================

function mapVersionSummary(row: VersionJoinedRow): DocumentVersionSummary {
  const content = parseContentJson(row.content_json);
  return {
    id: row.id,
    documentId: row.document_id,
    version: row.version,
    title: row.title,
    authorId: row.author_id,
    reason: row.reason,
    wordCount: countWords(content),
    createdAt: row.created_at,
    author: {
      id: row.author_id,
      name: row.author_name,
      email: row.author_email,
      avatarUrl: row.author_avatar_url,
      createdAt: row.author_created_at,
    },
  };
}

export function listVersionsForUser(
  db: DatabaseSync,
  documentId: string,
  userId: string
): DocumentVersionSummary[] {
  requireAccess(db, documentId, userId);

  const rows = db
    .prepare(`
      SELECT
        v.id, v.document_id, v.version, v.title, v.content_json, v.author_id, v.reason, v.created_at,
        u.name AS author_name, u.email AS author_email, u.avatar_url AS author_avatar_url, u.created_at AS author_created_at
      FROM document_versions v
      INNER JOIN users u ON u.id = v.author_id
      WHERE v.document_id = ?
      ORDER BY v.created_at DESC, v.version DESC
    `)
    .all(documentId) as unknown as VersionJoinedRow[];

  return rows.map(mapVersionSummary);
}

export function getVersionForUser(
  db: DatabaseSync,
  documentId: string,
  versionId: string,
  userId: string
): DocumentVersionDetail {
  requireAccess(db, documentId, userId);

  const row = db
    .prepare(`
      SELECT
        v.id, v.document_id, v.version, v.title, v.content_json, v.author_id, v.reason, v.created_at,
        u.name AS author_name, u.email AS author_email, u.avatar_url AS author_avatar_url, u.created_at AS author_created_at
      FROM document_versions v
      INNER JOIN users u ON u.id = v.author_id
      WHERE v.id = ? AND v.document_id = ?
    `)
    .get(versionId, documentId) as unknown as VersionJoinedRow | undefined;

  if (!row) {
    throw new AppError(404, 'Version snapshot not found.');
  }

  return {
    ...mapVersionSummary(row),
    content: parseContentJson(row.content_json),
  };
}

export function createCheckpointForUser(
  db: DatabaseSync,
  documentId: string,
  userId: string,
  reason = 'Saved checkpoint'
): DocumentVersionSummary {
  const { row, role } = requireAccess(db, documentId, userId);

  if (!canEditDocument(role)) {
    throw new AppError(403, 'Only owners and editors can save version checkpoints.');
  }

  const versionId = insertVersionSnapshot(db, {
    documentId,
    version: row.version,
    title: row.title,
    contentJson: row.content_json,
    authorId: userId,
    reason,
    force: true,
  });

  return getVersionForUser(db, documentId, versionId!, userId);
}

export function restoreVersionForUser(
  db: DatabaseSync,
  documentId: string,
  versionId: string,
  userId: string
): DocumentDetail {
  const { row, role } = requireAccess(db, documentId, userId);

  if (!canEditDocument(role)) {
    throw new AppError(403, 'Only owners and editors can restore previous versions.');
  }

  const snapshot = getVersionForUser(db, documentId, versionId, userId);
  const now = new Date().toISOString();

  // Save a safety snapshot of the current document before restoring
  insertVersionSnapshot(db, {
    documentId,
    version: row.version,
    title: row.title,
    contentJson: row.content_json,
    authorId: userId,
    reason: 'Before restore',
    createdAt: now,
    force: true,
  });

  const restoredContentJson = JSON.stringify(snapshot.content);
  db.prepare(`
    UPDATE documents
    SET title = ?, content_json = ?, version = version + 1, updated_at = ?
    WHERE id = ?
  `).run(snapshot.title, restoredContentJson, now, documentId);

  const updated = getDocumentForUser(db, documentId, userId);

  insertVersionSnapshot(db, {
    documentId,
    version: updated.version,
    title: updated.title,
    contentJson: restoredContentJson,
    authorId: userId,
    reason: `Restored v${snapshot.version}`,
    createdAt: new Date(Date.now() + 1).toISOString(),
    force: true,
  });

  return updated;
}
