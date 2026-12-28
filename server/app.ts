import express, { type Request, type Response, type NextFunction } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { ZodError } from 'zod';
import type { DemoUser } from '../src/types/domain.ts';
import {
  createCommentSchema,
  createDocumentSchema,
  createShareSchema,
  createVersionSchema,
  importDocumentSchema,
  presenceHeartbeatSchema,
  switchSessionSchema,
  toggleStarSchema,
  updateCommentSchema,
  updateDocumentSchema,
  updateShareSchema,
} from '../src/lib/validation.ts';
import {
  createSession,
  deleteSession,
  extractRequestToken,
  getAllDemoUsers,
  getDefaultDemoUser,
  getUserByEmail,
  getUserFromToken,
  setSessionCookie,
  verifyMutationOrigin,
} from './auth.ts';
import {
  addCommentForUser,
  addShareForOwner,
  AppError,
  createCheckpointForUser,
  createDocumentForUser,
  deleteCommentForUser,
  deleteDocumentForUser,
  getActivePresenceForUser,
  getDocumentForUser,
  getSharesForOwner,
  getVersionForUser,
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
} from './documentService.ts';

declare global {
  namespace Express {
    interface Request {
      currentUser?: DemoUser;
    }
  }
}

export function createApiRouter(db: DatabaseSync) {
  const router = express.Router();

  // Parse JSON safely with headroom for 2 MB text/markdown file imports
  router.use(express.json({ limit: '4mb' }));

  // Verify Origin / custom CSRF header on all mutating endpoints
  router.use(verifyMutationOrigin);

  // Health check
  router.get('/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  // Fetch or bootstrap the active demo session
  router.get('/auth/session', (req: Request, res: Response) => {
    const token = extractRequestToken(req);
    let user = getUserFromToken(db, token);

    if (!user) {
      // Bootstrap initial demo session cleanly as Alex on first visit
      user = getDefaultDemoUser(db);
      const created = createSession(db, user.id);
      setSessionCookie(req, res, created.token);
      res.json({ user, demoUsers: getAllDemoUsers(db), isDemoAuth: true });
      return;
    }

    res.json({ user, demoUsers: getAllDemoUsers(db), isDemoAuth: true });
  });

  // Switch active demo user (demo authentication only)
  router.post('/auth/session', (req: Request, res: Response, next: NextFunction) => {
    try {
      const { email } = switchSessionSchema.parse(req.body);
      const targetUser = getUserByEmail(db, email);
      if (!targetUser) {
        throw new AppError(404, 'Selected demo account was not found.');
      }

      const previousToken = extractRequestToken(req);
      if (previousToken) {
        deleteSession(db, previousToken);
      }

      const session = createSession(db, targetUser.id);
      setSessionCookie(req, res, session.token);

      res.json({
        user: targetUser,
        demoUsers: getAllDemoUsers(db),
        token: session.token, // Returned so automated API clients can also send Bearer tokens
        isDemoAuth: true,
      });
    } catch (err) {
      next(err);
    }
  });

  // Auth middleware for all document and sharing routes
  const requireDemoUser = (req: Request, res: Response, next: NextFunction) => {
    const token = extractRequestToken(req);
    const user = getUserFromToken(db, token);
    if (!user) {
      res.status(401).json({ error: 'Active demo session required.' });
      return;
    }
    req.currentUser = user;
    next();
  };

  router.use('/documents', requireDemoUser);

  // List accessible documents (owned + shared)
  router.get('/documents', (req: Request, res: Response, next: NextFunction) => {
    try {
      const documents = listDocumentsForUser(db, req.currentUser!.id);
      res.json({ documents });
    } catch (err) {
      next(err);
    }
  });

  // Import a .txt or .md document
  router.post('/documents/import', (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = importDocumentSchema.parse(req.body);
      const document = importDocumentForUser(db, req.currentUser!.id, {
        filename: parsed.filename,
        mimeType: parsed.mimeType ?? '',
        size: parsed.size,
        content: parsed.content,
      });
      res.status(201).json({ document });
    } catch (err) {
      next(err);
    }
  });

  // Create a blank (or seeded) document
  router.post('/documents', (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createDocumentSchema.parse(req.body ?? {});
      const document = createDocumentForUser(db, req.currentUser!.id, parsed);
      res.status(201).json({ document });
    } catch (err) {
      next(err);
    }
  });

  // Fetch single document with role-enforced access
  router.get('/documents/:id', (req: Request, res: Response, next: NextFunction) => {
    try {
      const document = getDocumentForUser(db, req.params.id, req.currentUser!.id);
      res.json({ document });
    } catch (err) {
      next(err);
    }
  });

  // Save document title and/or rich-text JSON content (owner or editor only)
  router.patch('/documents/:id', (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = updateDocumentSchema.parse(req.body);
      const document = updateDocumentForUser(db, req.params.id, req.currentUser!.id, parsed);
      res.json({ document });
    } catch (err) {
      next(err);
    }
  });

  // Delete document (owner only)
  router.delete('/documents/:id', (req: Request, res: Response, next: NextFunction) => {
    try {
      deleteDocumentForUser(db, req.params.id, req.currentUser!.id);
      res.json({ deleted: true, id: req.params.id });
    } catch (err) {
      next(err);
    }
  });

  // Star / unstar document for the current user
  router.patch('/documents/:id/star', (req: Request, res: Response, next: NextFunction) => {
    try {
      const { starred } = toggleStarSchema.parse(req.body);
      const document = toggleStarForUser(db, req.params.id, req.currentUser!.id, starred);
      res.json({ document });
    } catch (err) {
      next(err);
    }
  });

  // Get collaborator list (owner only)
  router.get('/documents/:id/shares', (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = getSharesForOwner(db, req.params.id, req.currentUser!.id);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // Share document with a demo user (owner only)
  router.post('/documents/:id/shares', (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createShareSchema.parse(req.body);
      const share = addShareForOwner(db, req.params.id, req.currentUser!.id, parsed);
      res.status(201).json({ share });
    } catch (err) {
      next(err);
    }
  });

  // Update collaborator permission role (owner only)
  router.patch('/documents/:id/shares/:userId', (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = updateShareSchema.parse(req.body);
      const share = updateShareForOwner(
        db,
        req.params.id,
        req.currentUser!.id,
        req.params.userId,
        parsed.role
      );
      res.json({ share });
    } catch (err) {
      next(err);
    }
  });

  // Revoke collaborator access (owner only)
  router.delete('/documents/:id/shares/:userId', (req: Request, res: Response, next: NextFunction) => {
    try {
      revokeShareForOwner(db, req.params.id, req.currentUser!.id, req.params.userId);
      res.json({ revoked: true, userId: req.params.userId });
    } catch (err) {
      next(err);
    }
  });

  // Real-time collaboration presence
  router.get('/documents/:id/presence', (req: Request, res: Response, next: NextFunction) => {
    try {
      const presence = getActivePresenceForUser(db, req.params.id, req.currentUser!.id);
      res.json({ presence });
    } catch (err) {
      next(err);
    }
  });

  router.post('/documents/:id/presence', (req: Request, res: Response, next: NextFunction) => {
    try {
      const { mode } = presenceHeartbeatSchema.parse(req.body ?? {});
      const presence = recordPresenceHeartbeat(db, req.params.id, req.currentUser!.id, mode);
      res.json({ presence });
    } catch (err) {
      next(err);
    }
  });

  // Comments (Owner, Editor, and Commenter roles)
  router.get('/documents/:id/comments', (req: Request, res: Response, next: NextFunction) => {
    try {
      const comments = listCommentsForUser(db, req.params.id, req.currentUser!.id);
      res.json({ comments });
    } catch (err) {
      next(err);
    }
  });

  router.post('/documents/:id/comments', (req: Request, res: Response, next: NextFunction) => {
    try {
      const { body } = createCommentSchema.parse(req.body);
      const comment = addCommentForUser(db, req.params.id, req.currentUser!.id, body);
      res.status(201).json({ comment });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/documents/:id/comments/:commentId', (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = updateCommentSchema.parse(req.body);
      const comment = updateCommentForUser(
        db,
        req.params.id,
        req.params.commentId,
        req.currentUser!.id,
        parsed
      );
      res.json({ comment });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/documents/:id/comments/:commentId', (req: Request, res: Response, next: NextFunction) => {
    try {
      deleteCommentForUser(db, req.params.id, req.params.commentId, req.currentUser!.id);
      res.json({ deleted: true, id: req.params.commentId });
    } catch (err) {
      next(err);
    }
  });

  // Document version history & restore
  router.get('/documents/:id/versions', (req: Request, res: Response, next: NextFunction) => {
    try {
      const versions = listVersionsForUser(db, req.params.id, req.currentUser!.id);
      res.json({ versions });
    } catch (err) {
      next(err);
    }
  });

  router.get('/documents/:id/versions/:versionId', (req: Request, res: Response, next: NextFunction) => {
    try {
      const version = getVersionForUser(db, req.params.id, req.params.versionId, req.currentUser!.id);
      res.json({ version });
    } catch (err) {
      next(err);
    }
  });

  router.post('/documents/:id/versions', (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createVersionSchema.parse(req.body ?? {});
      const version = createCheckpointForUser(
        db,
        req.params.id,
        req.currentUser!.id,
        parsed.reason || 'Saved checkpoint'
      );
      res.status(201).json({ version });
    } catch (err) {
      next(err);
    }
  });

  router.post('/documents/:id/versions/:versionId/restore', (req: Request, res: Response, next: NextFunction) => {
    try {
      const document = restoreVersionForUser(
        db,
        req.params.id,
        req.params.versionId,
        req.currentUser!.id
      );
      res.json({ document });
    } catch (err) {
      next(err);
    }
  });

  // Unknown API route
  router.use((_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Structured error handler (never leaks stack traces or raw SQL errors)
  router.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      res.status(err.status).json({
        error: err.message,
        ...(err.code ? { code: err.code } : {}),
        ...(err.details ?? {}),
      });
      return;
    }

    if (err instanceof ZodError) {
      const firstIssue = err.issues[0];
      res.status(400).json({
        error: firstIssue?.message || 'Invalid request payload.',
      });
      return;
    }

    if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.too.large') {
      res.status(413).json({
        error: 'Uploaded payload exceeds the maximum allowed size (2 MB).',
      });
      return;
    }

    console.error('[Draftspace API Error]', err);
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  return router;
}

export function createExpressApp(db: DatabaseSync) {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use('/api', createApiRouter(db));
  return app;
}
