import type {
  DemoUser,
  DocumentComment,
  DocumentDetail,
  DocumentSummary,
  DocumentVersionDetail,
  DocumentVersionSummary,
  PresenceEntry,
  SessionResponse,
  ShareRecord,
  ShareRole,
  TiptapDocument,
} from '../types/domain.ts';
import { localBackend, LocalApiError } from './localBackend.ts';

export class ApiError extends Error {
  status: number;
  code?: string;
  data?: Record<string, unknown>;

  constructor(status: number, message: string, code?: string, data?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

let usingLocalBackend = false;

function runLocal<T>(fn: () => T): Promise<T> {
  try {
    return Promise.resolve(fn());
  } catch (err) {
    if (err instanceof LocalApiError) {
      return Promise.reject(new ApiError(err.status, err.message, err.code, err.data));
    }
    return Promise.reject(err);
  }
}

function isMissingBackendResponse(response: Response, isJson: boolean): boolean {
  if (isJson) return false;
  // Static hosts (Vercel, Netlify, Cloudflare Pages, vite preview) either return
  // non-JSON 404/405/501 for /api/* or serve index.html (text/html) on catch-all rewrites.
  if (response.status === 404 || response.status === 405 || response.status === 501) {
    return true;
  }
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (response.ok && contentType.includes('text/html')) {
    return true;
  }
  return false;
}

async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'Draftspace');
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, {
    ...init,
    headers,
    credentials: 'include',
  });

  let payload: Record<string, unknown> = {};
  let isJson = false;
  try {
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      payload = (await response.json()) as Record<string, unknown>;
      isJson = true;
    }
  } catch {
    // non-JSON response fallback
  }

  if (isMissingBackendResponse(response, isJson)) {
    throw new ApiError(404, 'Backend API not available at this host.', 'BACKEND_UNAVAILABLE');
  }

  if (!response.ok) {
    throw new ApiError(
      response.status,
      typeof payload.error === 'string' ? payload.error : `Request failed (${response.status}).`,
      typeof payload.code === 'string' ? payload.code : undefined,
      payload
    );
  }

  return payload as T;
}

export const api = {
  async getSession(): Promise<SessionResponse> {
    if (usingLocalBackend) {
      return runLocal(() => localBackend.getSession());
    }
    try {
      return await apiRequest<SessionResponse>('/api/auth/session');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'BACKEND_UNAVAILABLE') {
        usingLocalBackend = true;
        return runLocal(() => localBackend.getSession());
      }
      throw err;
    }
  },

  switchDemoUser(email: string): Promise<SessionResponse> {
    if (usingLocalBackend) {
      return runLocal(() => localBackend.switchDemoUser(email));
    }
    return apiRequest<SessionResponse>('/api/auth/session', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  async listDocuments(): Promise<DocumentSummary[]> {
    if (usingLocalBackend) {
      return runLocal(() => localBackend.listDocuments());
    }
    const res = await apiRequest<{ documents: DocumentSummary[] }>('/api/documents');
    return res.documents;
  },

  async getDocument(id: string): Promise<DocumentDetail> {
    if (usingLocalBackend) {
      return runLocal(() => localBackend.getDocument(id));
    }
    const res = await apiRequest<{ document: DocumentDetail }>(`/api/documents/${encodeURIComponent(id)}`);
    return res.document;
  },

  async createDocument(input: { title?: string; content?: TiptapDocument } = {}): Promise<DocumentDetail> {
    if (usingLocalBackend) {
      return runLocal(() => localBackend.createDocument(input));
    }
    const res = await apiRequest<{ document: DocumentDetail }>('/api/documents', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.document;
  },

  async updateDocument(
    id: string,
    input: { title?: string; content?: TiptapDocument; expectedVersion?: number }
  ): Promise<DocumentDetail> {
    if (usingLocalBackend) {
      return runLocal(() => localBackend.updateDocument(id, input));
    }
    const res = await apiRequest<{ document: DocumentDetail }>(`/api/documents/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    return res.document;
  },

  async deleteDocument(id: string): Promise<void> {
    if (usingLocalBackend) {
      return runLocal(() => localBackend.deleteDocument(id));
    }
    await apiRequest(`/api/documents/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async toggleStar(id: string, starred: boolean): Promise<DocumentSummary> {
    if (usingLocalBackend) {
      return runLocal(() => localBackend.toggleStar(id, starred));
    }
    const res = await apiRequest<{ document: DocumentSummary }>(
      `/api/documents/${encodeURIComponent(id)}/star`,
      {
        method: 'PATCH',
        body: JSON.stringify({ starred }),
      }
    );
    return res.document;
  },

  async getShares(documentId: string): Promise<{ owner: DemoUser; shares: ShareRecord[] }> {
    if (usingLocalBackend) {
      return runLocal(() => localBackend.getShares(documentId));
    }
    return apiRequest<{ owner: DemoUser; shares: ShareRecord[] }>(
      `/api/documents/${encodeURIComponent(documentId)}/shares`
    );
  },

  async addShare(documentId: string, email: string, role: ShareRole): Promise<ShareRecord> {
    if (usingLocalBackend) {
      return runLocal(() => localBackend.addShare(documentId, email, role));
    }
    const res = await apiRequest<{ share: ShareRecord }>(
      `/api/documents/${encodeURIComponent(documentId)}/shares`,
      {
        method: 'POST',
        body: JSON.stringify({ email, role }),
      }
    );
    return res.share;
  },

  async updateShare(documentId: string, userId: string, role: ShareRole): Promise<ShareRecord> {
    if (usingLocalBackend) {
      return runLocal(() => localBackend.updateShare(documentId, userId, role));
    }
    const res = await apiRequest<{ share: ShareRecord }>(
      `/api/documents/${encodeURIComponent(documentId)}/shares/${encodeURIComponent(userId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      }
    );
    return res.share;
  },

  async revokeShare(documentId: string, userId: string): Promise<void> {
    if (usingLocalBackend) {
      return runLocal(() => localBackend.revokeShare(documentId, userId));
    }
    await apiRequest(
      `/api/documents/${encodeURIComponent(documentId)}/shares/${encodeURIComponent(userId)}`,
      {
        method: 'DELETE',
      }
    );
  },

  async importDocument(file: {
    filename: string;
    mimeType: string;
    size: number;
    content: string;
  }): Promise<DocumentDetail> {
    if (usingLocalBackend) {
      return runLocal(() => localBackend.importDocument(file));
    }
    const res = await apiRequest<{ document: DocumentDetail }>('/api/documents/import', {
      method: 'POST',
      body: JSON.stringify(file),
    });
    return res.document;
  },

  async sendPresenceHeartbeat(documentId: string, mode: 'viewing' | 'editing'): Promise<PresenceEntry[]> {
    if (usingLocalBackend) {
      return runLocal(() => localBackend.sendPresenceHeartbeat(documentId, mode));
    }
    const res = await apiRequest<{ presence: PresenceEntry[] }>(
      `/api/documents/${encodeURIComponent(documentId)}/presence`,
      {
        method: 'POST',
        body: JSON.stringify({ mode }),
      }
    );
    return res.presence;
  },

  async getComments(documentId: string): Promise<DocumentComment[]> {
    if (usingLocalBackend) {
      return runLocal(() => localBackend.getComments(documentId));
    }
    const res = await apiRequest<{ comments: DocumentComment[] }>(
      `/api/documents/${encodeURIComponent(documentId)}/comments`
    );
    return res.comments;
  },

  async addComment(documentId: string, body: string): Promise<DocumentComment> {
    if (usingLocalBackend) {
      return runLocal(() => localBackend.addComment(documentId, body));
    }
    const res = await apiRequest<{ comment: DocumentComment }>(
      `/api/documents/${encodeURIComponent(documentId)}/comments`,
      {
        method: 'POST',
        body: JSON.stringify({ body }),
      }
    );
    return res.comment;
  },

  async updateComment(
    documentId: string,
    commentId: string,
    input: { body?: string; resolved?: boolean }
  ): Promise<DocumentComment> {
    if (usingLocalBackend) {
      return runLocal(() => localBackend.updateComment(documentId, commentId, input));
    }
    const res = await apiRequest<{ comment: DocumentComment }>(
      `/api/documents/${encodeURIComponent(documentId)}/comments/${encodeURIComponent(commentId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
    return res.comment;
  },

  async deleteComment(documentId: string, commentId: string): Promise<void> {
    if (usingLocalBackend) {
      return runLocal(() => localBackend.deleteComment(documentId, commentId));
    }
    await apiRequest(
      `/api/documents/${encodeURIComponent(documentId)}/comments/${encodeURIComponent(commentId)}`,
      {
        method: 'DELETE',
      }
    );
  },

  async getVersions(documentId: string): Promise<DocumentVersionSummary[]> {
    if (usingLocalBackend) {
      return runLocal(() => localBackend.getVersions(documentId));
    }
    const res = await apiRequest<{ versions: DocumentVersionSummary[] }>(
      `/api/documents/${encodeURIComponent(documentId)}/versions`
    );
    return res.versions;
  },

  async getVersion(documentId: string, versionId: string): Promise<DocumentVersionDetail> {
    if (usingLocalBackend) {
      return runLocal(() => localBackend.getVersion(documentId, versionId));
    }
    const res = await apiRequest<{ version: DocumentVersionDetail }>(
      `/api/documents/${encodeURIComponent(documentId)}/versions/${encodeURIComponent(versionId)}`
    );
    return res.version;
  },

  async createCheckpoint(documentId: string, reason = 'Saved checkpoint'): Promise<DocumentVersionSummary> {
    if (usingLocalBackend) {
      return runLocal(() => localBackend.createCheckpoint(documentId, reason));
    }
    const res = await apiRequest<{ version: DocumentVersionSummary }>(
      `/api/documents/${encodeURIComponent(documentId)}/versions`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }
    );
    return res.version;
  },

  async restoreVersion(documentId: string, versionId: string): Promise<DocumentDetail> {
    if (usingLocalBackend) {
      return runLocal(() => localBackend.restoreVersion(documentId, versionId));
    }
    const res = await apiRequest<{ document: DocumentDetail }>(
      `/api/documents/${encodeURIComponent(documentId)}/versions/${encodeURIComponent(versionId)}/restore`,
      {
        method: 'POST',
      }
    );
    return res.document;
  },
};
