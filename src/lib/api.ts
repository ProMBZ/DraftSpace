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

  if (!response.ok) {
    const fallbackMessage =
      response.status === 404 && !isJson
        ? 'The Draftspace backend API was not found at this host. Run the Express server (npm start) or deploy with Node.js 22+ support.'
        : `Request failed (${response.status}).`;
    throw new ApiError(
      response.status,
      typeof payload.error === 'string' ? payload.error : fallbackMessage,
      typeof payload.code === 'string' ? payload.code : undefined,
      payload
    );
  }

  return payload as T;
}

export const api = {
  getSession(): Promise<SessionResponse> {
    return apiRequest<SessionResponse>('/api/auth/session');
  },

  switchDemoUser(email: string): Promise<SessionResponse> {
    return apiRequest<SessionResponse>('/api/auth/session', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  async listDocuments(): Promise<DocumentSummary[]> {
    const res = await apiRequest<{ documents: DocumentSummary[] }>('/api/documents');
    return res.documents;
  },

  async getDocument(id: string): Promise<DocumentDetail> {
    const res = await apiRequest<{ document: DocumentDetail }>(`/api/documents/${encodeURIComponent(id)}`);
    return res.document;
  },

  async createDocument(input: { title?: string; content?: TiptapDocument } = {}): Promise<DocumentDetail> {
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
    const res = await apiRequest<{ document: DocumentDetail }>(`/api/documents/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    return res.document;
  },

  async deleteDocument(id: string): Promise<void> {
    await apiRequest(`/api/documents/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async toggleStar(id: string, starred: boolean): Promise<DocumentSummary> {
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
    return apiRequest<{ owner: DemoUser; shares: ShareRecord[] }>(
      `/api/documents/${encodeURIComponent(documentId)}/shares`
    );
  },

  async addShare(documentId: string, email: string, role: ShareRole): Promise<ShareRecord> {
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
    const res = await apiRequest<{ document: DocumentDetail }>('/api/documents/import', {
      method: 'POST',
      body: JSON.stringify(file),
    });
    return res.document;
  },

  async sendPresenceHeartbeat(documentId: string, mode: 'viewing' | 'editing'): Promise<PresenceEntry[]> {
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
    const res = await apiRequest<{ comments: DocumentComment[] }>(
      `/api/documents/${encodeURIComponent(documentId)}/comments`
    );
    return res.comments;
  },

  async addComment(documentId: string, body: string): Promise<DocumentComment> {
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
    await apiRequest(
      `/api/documents/${encodeURIComponent(documentId)}/comments/${encodeURIComponent(commentId)}`,
      {
        method: 'DELETE',
      }
    );
  },

  async getVersions(documentId: string): Promise<DocumentVersionSummary[]> {
    const res = await apiRequest<{ versions: DocumentVersionSummary[] }>(
      `/api/documents/${encodeURIComponent(documentId)}/versions`
    );
    return res.versions;
  },

  async getVersion(documentId: string, versionId: string): Promise<DocumentVersionDetail> {
    const res = await apiRequest<{ version: DocumentVersionDetail }>(
      `/api/documents/${encodeURIComponent(documentId)}/versions/${encodeURIComponent(versionId)}`
    );
    return res.version;
  },

  async createCheckpoint(documentId: string, reason = 'Saved checkpoint'): Promise<DocumentVersionSummary> {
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
    const res = await apiRequest<{ document: DocumentDetail }>(
      `/api/documents/${encodeURIComponent(documentId)}/versions/${encodeURIComponent(versionId)}/restore`,
      {
        method: 'POST',
      }
    );
    return res.document;
  },
};
