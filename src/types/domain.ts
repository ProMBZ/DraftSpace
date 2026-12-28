export type ShareRole = 'viewer' | 'commenter' | 'editor';
export type DocumentAccessRole = 'owner' | ShareRole;

export type SidebarFilter = 'all' | 'mine' | 'shared' | 'starred';
export type SortOption = 'updated_desc' | 'updated_asc' | 'title_asc' | 'title_desc';

export interface TiptapMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface TiptapNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TiptapNode[];
  marks?: TiptapMark[];
  text?: string;
}

export interface TiptapDocument {
  type: 'doc';
  content: TiptapNode[];
}

export interface DemoUser {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  createdAt: string;
}

export interface ShareRecord {
  id: string;
  documentId: string;
  userId: string;
  role: ShareRole;
  createdAt: string;
  user: DemoUser;
}

export interface PresenceEntry {
  userId: string;
  user: DemoUser;
  mode: 'viewing' | 'editing';
  role: DocumentAccessRole;
  lastSeenAt: string;
}

export interface DocumentComment {
  id: string;
  documentId: string;
  authorId: string;
  author: DemoUser;
  body: string;
  resolved: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentVersionSummary {
  id: string;
  documentId: string;
  version: number;
  title: string;
  authorId: string;
  author: DemoUser;
  reason: string;
  wordCount: number;
  createdAt: string;
}

export interface DocumentVersionDetail extends DocumentVersionSummary {
  content: TiptapDocument;
}

export interface DocumentSummary {
  id: string;
  title: string;
  ownerId: string;
  owner: DemoUser;
  role: DocumentAccessRole;
  isStarred: boolean;
  shareCount: number;
  commentCount?: number;
  previewText: string;
  wordCount: number;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentDetail extends DocumentSummary {
  content: TiptapDocument;
  shares?: ShareRecord[];
}

export interface SessionResponse {
  user: DemoUser;
  demoUsers: DemoUser[];
  token?: string;
}

export interface DocumentConflictPayload {
  error: string;
  code: 'VERSION_CONFLICT';
  latestVersion: number;
  latestUpdatedAt: string;
  latestTitle: string;
}

export const EMPTY_TIPTAP_DOC: TiptapDocument = {
  type: 'doc',
  content: [{ type: 'paragraph' }],
};

export const MAX_IMPORT_BYTES = 2 * 1024 * 1024; // 2 MB
export const ALLOWED_IMPORT_EXTENSIONS = ['.txt', '.md'] as const;
export const ALLOWED_IMPORT_MIME_TYPES = [
  'text/plain',
  'text/markdown',
  'text/x-markdown',
  'application/octet-stream', // browsers sometimes report this for .md
  '',
] as const;
