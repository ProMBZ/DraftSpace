import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { Request, Response, NextFunction } from 'express';
import type { DemoUser } from '../src/types/domain.ts';

export const SESSION_COOKIE_NAME = 'draftspace_session';
const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const SESSION_MAX_AGE_SEC = Math.floor(SESSION_MAX_AGE_MS / 1000);

interface UserRow {
  id: string;
  name: string;
  email: string;
  avatar_url: string | null;
  created_at: string;
}

export function mapUserRow(row: UserRow): DemoUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    avatarUrl: row.avatar_url,
    createdAt: row.created_at,
  };
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const rawValue = pair.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawValue);
    } catch {
      result[key] = rawValue;
    }
  }
  return result;
}

export function createSession(db: DatabaseSync, userId: string): { token: string; expiresAt: string } {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_MAX_AGE_MS);

  // Best-effort cleanup of expired sessions
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now.toISOString());

  db.prepare(`
    INSERT INTO sessions (token_hash, user_id, created_at, expires_at)
    VALUES (?, ?, ?, ?)
  `).run(tokenHash, userId, now.toISOString(), expires.toISOString());

  return { token, expiresAt: expires.toISOString() };
}

export function deleteSession(db: DatabaseSync, token: string): void {
  const tokenHash = hashToken(token);
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
}

export function extractRequestToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }

  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken && cookieToken.trim()) {
    return cookieToken.trim();
  }

  return null;
}

export function getUserFromToken(db: DatabaseSync, token: string | null): DemoUser | null {
  if (!token) return null;
  const tokenHash = hashToken(token);
  const nowIso = new Date().toISOString();

  const row = db
    .prepare(`
      SELECT u.id, u.name, u.email, u.avatar_url, u.created_at
      FROM sessions s
      INNER JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > ?
    `)
    .get(tokenHash, nowIso) as UserRow | undefined;

  return row ? mapUserRow(row) : null;
}

export function getAllDemoUsers(db: DatabaseSync): DemoUser[] {
  const rows = db
    .prepare('SELECT id, name, email, avatar_url, created_at FROM users ORDER BY email ASC')
    .all() as unknown as UserRow[];
  return rows.map(mapUserRow);
}

export function getDefaultDemoUser(db: DatabaseSync): DemoUser {
  const alex = db
    .prepare('SELECT id, name, email, avatar_url, created_at FROM users WHERE email = ?')
    .get('alex@draftspace.demo') as UserRow | undefined;

  if (alex) return mapUserRow(alex);

  const first = db
    .prepare('SELECT id, name, email, avatar_url, created_at FROM users ORDER BY email ASC LIMIT 1')
    .get() as UserRow | undefined;

  if (!first) {
    throw new Error('No seeded demo users found in database.');
  }
  return mapUserRow(first);
}

export function getUserByEmail(db: DatabaseSync, email: string): DemoUser | null {
  const row = db
    .prepare('SELECT id, name, email, avatar_url, created_at FROM users WHERE email = ? COLLATE NOCASE')
    .get(email.trim().toLowerCase()) as UserRow | undefined;

  return row ? mapUserRow(row) : null;
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const forwardedProto = String(req.headers['x-forwarded-proto'] ?? '').toLowerCase();
  const host = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '').toLowerCase();
  const isHttps = req.secure || forwardedProto.includes('https');
  const isLocalhost = host.startsWith('localhost') || host.startsWith('127.0.0.1');

  // Inside HTTPS preview iframes, cookies must be SameSite=None; Secure; Partitioned.
  // For plain localhost HTTP, modern browsers allow HttpOnly cookies reliably.
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${SESSION_MAX_AGE_SEC}`,
  ];

  if (isHttps) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else if (isLocalhost) {
    parts.push('SameSite=Lax');
  } else {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  }

  res.setHeader('Set-Cookie', parts.join('; '));
}

/**
 * Verifies Origin or custom X-Requested-With header on cookie-authenticated mutations
 * to mitigate cross-site request forgery while allowing Bearer-token API clients.
 */
export function verifyMutationOrigin(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }

  // Authorization header requests are not sent automatically by browsers cross-origin
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    next();
    return;
  }

  // Custom header set by the Draftspace frontend client
  if (req.headers['x-requested-with'] === 'Draftspace') {
    next();
    return;
  }

  // Fallback check: verify Origin matches Host / X-Forwarded-Host
  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '');
  if (typeof origin === 'string' && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        next();
        return;
      }
    } catch {
      // fall through to 403
    }
  }

  res.status(403).json({ error: 'Invalid request origin.' });
}
