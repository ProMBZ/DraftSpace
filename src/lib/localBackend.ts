import type {
  DemoUser,
  DocumentAccessRole,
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
import { EMPTY_TIPTAP_DOC } from '../types/domain.ts';
import { countWords, getPreviewText } from './contentUtils.ts';
import { parseImportedFile } from './markdownImport.ts';
import { validateImportFileMeta } from './validation.ts';

export class LocalApiError extends Error {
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

interface StoredShare {
  id: string;
  documentId: string;
  userId: string;
  role: ShareRole;
  createdAt: string;
}

interface StoredComment {
  id: string;
  documentId: string;
  authorId: string;
  body: string;
  resolved: boolean;
  createdAt: string;
  updatedAt: string;
}

interface StoredVersion {
  id: string;
  documentId: string;
  version: number;
  title: string;
  content: TiptapDocument;
  authorId: string;
  reason: string;
  createdAt: string;
}

interface StoredPresence {
  documentId: string;
  userId: string;
  mode: 'viewing' | 'editing';
  lastSeenAt: string;
}

interface StoredDocument {
  id: string;
  title: string;
  content: TiptapDocument;
  ownerId: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

interface LocalWorkspaceState {
  activeUserId: string;
  users: DemoUser[];
  documents: StoredDocument[];
  shares: StoredShare[];
  stars: Array<{ documentId: string; userId: string }>;
  comments: StoredComment[];
  versions: StoredVersion[];
  presence: StoredPresence[];
}

const STORAGE_KEY = 'draftspace_local_workspace_v1';
const PRESENCE_WINDOW_MS = 35_000;
const AUTO_SNAPSHOT_WINDOW_MS = 45_000;
const MAX_VERSIONS_PER_DOC = 40;

let memoryFallbackState: LocalWorkspaceState | null = null;

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

function isoHoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

function createInitialState(): LocalWorkspaceState {
  const now = new Date().toISOString();
  const users: DemoUser[] = [
    {
      id: 'user_alex',
      name: 'Alex',
      email: 'alex@draftspace.demo',
      avatarUrl: '/src/assets/images/avatar_alex_1798482609923.jpg',
      createdAt: now,
    },
    {
      id: 'user_jordan',
      name: 'Jordan',
      email: 'jordan@draftspace.demo',
      avatarUrl: '/src/assets/images/avatar_jordan_1798482612690.jpg',
      createdAt: now,
    },
    {
      id: 'user_sam',
      name: 'Sam',
      email: 'sam@draftspace.demo',
      avatarUrl: '/src/assets/images/avatar_sam_1798482610928.jpg',
      createdAt: now,
    },
  ];

  const briefContent: TiptapDocument = {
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
                  { type: 'text', text: ' Confirm every edit before marking a document saved.' },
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
                  { type: 'text', text: ' Enforce Viewer, Commenter, and Editor access rules on every action.' },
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
  };

  const apiNotesContent: TiptapDocument = {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Backend Storage & Permissions' }] },
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'Every document stores its rich-text structure as validated ProseMirror JSON. Ownership and role permissions are checked consistently on every operation.',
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
  };

  const researchContent: TiptapDocument = {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Customer Interview Synthesis' }] },
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Across twelve conversations this month, writers consistently asked for ' },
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
              { type: 'paragraph', content: [{ type: 'text', text: 'Teams want confidence that edits are saved before closing a laptop tab.' }] },
            ],
          },
          {
            type: 'listItem',
            content: [
              { type: 'paragraph', content: [{ type: 'text', text: 'Clear separation between Owned drafts and Shared documents saves time during standups.' }] },
            ],
          },
        ],
      },
    ],
  };

  const checklistContent: TiptapDocument = {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Launch Readiness Checklist' }] },
      {
        type: 'paragraph',
        content: [{ type: 'text', text: 'Private working draft before sharing with the broader team.' }],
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
  };

  const styleContent: TiptapDocument = {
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
  };

  const documents: StoredDocument[] = [
    {
      id: 'doc_product_brief',
      title: 'Q1 Product Direction Brief',
      content: briefContent,
      ownerId: 'user_alex',
      version: 1,
      createdAt: isoHoursAgo(2),
      updatedAt: isoHoursAgo(2),
    },
    {
      id: 'doc_api_notes',
      title: 'Backend Storage & Permissions Notes',
      content: apiNotesContent,
      ownerId: 'user_jordan',
      version: 1,
      createdAt: isoHoursAgo(7),
      updatedAt: isoHoursAgo(7),
    },
    {
      id: 'doc_research_synthesis',
      title: 'Customer Interview Synthesis',
      content: researchContent,
      ownerId: 'user_sam',
      version: 1,
      createdAt: isoHoursAgo(26),
      updatedAt: isoHoursAgo(26),
    },
    {
      id: 'doc_release_checklist',
      title: 'Launch Readiness Checklist',
      content: checklistContent,
      ownerId: 'user_alex',
      version: 1,
      createdAt: isoHoursAgo(52),
      updatedAt: isoHoursAgo(52),
    },
    {
      id: 'doc_editorial_style',
      title: 'Editorial Style Guide',
      content: styleContent,
      ownerId: 'user_alex',
      version: 1,
      createdAt: isoHoursAgo(98),
      updatedAt: isoHoursAgo(98),
    },
  ];

  const shares: StoredShare[] = [
    { id: 'share_brief_jordan', documentId: 'doc_product_brief', userId: 'user_jordan', role: 'editor', createdAt: isoHoursAgo(2) },
    { id: 'share_brief_sam', documentId: 'doc_product_brief', userId: 'user_sam', role: 'viewer', createdAt: isoHoursAgo(2) },
    { id: 'share_api_alex', documentId: 'doc_api_notes', userId: 'user_alex', role: 'editor', createdAt: isoHoursAgo(7) },
    { id: 'share_research_alex', documentId: 'doc_research_synthesis', userId: 'user_alex', role: 'viewer', createdAt: isoHoursAgo(26) },
    { id: 'share_style_sam', documentId: 'doc_editorial_style', userId: 'user_sam', role: 'editor', createdAt: isoHoursAgo(98) },
  ];

  const stars = [
    { documentId: 'doc_product_brief', userId: 'user_alex' },
    { documentId: 'doc_product_brief', userId: 'user_jordan' },
    { documentId: 'doc_api_notes', userId: 'user_jordan' },
    { documentId: 'doc_research_synthesis', userId: 'user_sam' },
    { documentId: 'doc_research_synthesis', userId: 'user_alex' },
    { documentId: 'doc_editorial_style', userId: 'user_alex' },
  ];

  const versions: StoredVersion[] = documents.map((d) => ({
    id: `ver_${d.id}_init`,
    documentId: d.id,
    version: d.version,
    title: d.title,
    content: structuredClone(d.content),
    authorId: d.ownerId,
    reason: 'Initial version',
    createdAt: d.createdAt,
  }));

  const comments: StoredComment[] = [
    {
      id: 'cmt_seed_brief_1',
      documentId: 'doc_product_brief',
      authorId: 'user_jordan',
      body: 'Optimistic version checks prevent stale autosaves from overwriting newer edits safely.',
      resolved: false,
      createdAt: isoHoursAgo(1.5),
      updatedAt: isoHoursAgo(1.5),
    },
    {
      id: 'cmt_seed_brief_2',
      documentId: 'doc_product_brief',
      authorId: 'user_sam',
      body: 'Ready to review the mobile toolbar spacing once we sign off on the priority list.',
      resolved: false,
      createdAt: isoHoursAgo(0.75),
      updatedAt: isoHoursAgo(0.75),
    },
  ];

  return {
    activeUserId: 'user_alex',
    users,
    documents,
    shares,
    stars,
    comments,
    versions,
    presence: [],
  };
}

function loadState(): LocalWorkspaceState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as LocalWorkspaceState;
        if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.documents)) {
          return parsed;
        }
      }
      const seeded = createInitialState();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
  } catch {
    // Fallback to in-memory store when storage is restricted
  }

  if (!memoryFallbackState) {
    memoryFallbackState = createInitialState();
  }
  return memoryFallbackState;
}

function saveState(state: LocalWorkspaceState): void {
  memoryFallbackState = state;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // Ignore storage quota / privacy mode failures
  }
}

function getUserOrThrow(state: LocalWorkspaceState, userId: string): DemoUser {
  const user = state.users.find((u) => u.id === userId);
  if (!user) throw new LocalApiError(401, 'Active demo session required.');
  return user;
}

function getActiveUser(state: LocalWorkspaceState): DemoUser {
  return state.users.find((u) => u.id === state.activeUserId) ?? state.users[0];
}

function getAccess(
  state: LocalWorkspaceState,
  documentId: string,
  userId: string
): { doc: StoredDocument; role: DocumentAccessRole } {
  const doc = state.documents.find((d) => d.id === documentId);
  if (!doc) {
    throw new LocalApiError(404, 'Document not found.');
  }
  if (doc.ownerId === userId) {
    return { doc, role: 'owner' };
  }
  const share = state.shares.find((s) => s.documentId === documentId && s.userId === userId);
  if (!share) {
    throw new LocalApiError(403, 'You do not have permission to access this document.');
  }
  return { doc, role: share.role };
}

function toSummary(state: LocalWorkspaceState, doc: StoredDocument, userId: string): DocumentSummary {
  const owner = getUserOrThrow(state, doc.ownerId);
  const role: DocumentAccessRole =
    doc.ownerId === userId
      ? 'owner'
      : state.shares.find((s) => s.documentId === doc.id && s.userId === userId)?.role ?? 'viewer';
  const isStarred = state.stars.some((s) => s.documentId === doc.id && s.userId === userId);
  const shareCount = state.shares.filter((s) => s.documentId === doc.id).length;
  const commentCount = state.comments.filter((c) => c.documentId === doc.id && !c.resolved).length;

  return {
    id: doc.id,
    title: doc.title,
    ownerId: doc.ownerId,
    owner,
    role,
    isStarred,
    shareCount,
    commentCount,
    previewText: getPreviewText(doc.content),
    wordCount: countWords(doc.content),
    version: doc.version,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function toDetail(state: LocalWorkspaceState, doc: StoredDocument, userId: string): DocumentDetail {
  return {
    ...toSummary(state, doc, userId),
    content: structuredClone(doc.content),
  };
}

function pushVersionSnapshot(
  state: LocalWorkspaceState,
  doc: StoredDocument,
  authorId: string,
  reason: string,
  force = false
): StoredVersion {
  const now = new Date();
  const docVersions = state.versions
    .filter((v) => v.documentId === doc.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  if (!force && reason === 'Autosave' && docVersions.length > 0) {
    const latest = docVersions[0];
    const ageMs = now.getTime() - new Date(latest.createdAt).getTime();
    if (latest.reason === 'Autosave' && latest.authorId === authorId && ageMs < AUTO_SNAPSHOT_WINDOW_MS) {
      latest.version = doc.version;
      latest.title = doc.title;
      latest.content = structuredClone(doc.content);
      latest.createdAt = now.toISOString();
      return latest;
    }
  }

  const created: StoredVersion = {
    id: createId('ver'),
    documentId: doc.id,
    version: doc.version,
    title: doc.title,
    content: structuredClone(doc.content),
    authorId,
    reason,
    createdAt: now.toISOString(),
  };

  state.versions.push(created);

  const overflow = state.versions
    .filter((v) => v.documentId === doc.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(MAX_VERSIONS_PER_DOC);

  if (overflow.length > 0) {
    const removeIds = new Set(overflow.map((v) => v.id));
    state.versions = state.versions.filter((v) => !removeIds.has(v.id));
  }

  return created;
}

function toVersionSummary(state: LocalWorkspaceState, v: StoredVersion): DocumentVersionSummary {
  return {
    id: v.id,
    documentId: v.documentId,
    version: v.version,
    title: v.title,
    authorId: v.authorId,
    author: getUserOrThrow(state, v.authorId),
    reason: v.reason,
    wordCount: countWords(v.content),
    createdAt: v.createdAt,
  };
}

function listPresence(state: LocalWorkspaceState, documentId: string): PresenceEntry[] {
  const doc = state.documents.find((d) => d.id === documentId);
  if (!doc) return [];
  const cutoff = Date.now() - PRESENCE_WINDOW_MS;
  state.presence = state.presence.filter((p) => new Date(p.lastSeenAt).getTime() >= cutoff);

  return state.presence
    .filter((p) => p.documentId === documentId)
    .map((p) => {
      const user = state.users.find((u) => u.id === p.userId);
      if (!user) return null;
      const role: DocumentAccessRole =
        doc.ownerId === p.userId
          ? 'owner'
          : state.shares.find((s) => s.documentId === documentId && s.userId === p.userId)?.role ?? 'viewer';
      return {
        userId: p.userId,
        user,
        mode: role === 'owner' || role === 'editor' ? p.mode : 'viewing',
        role,
        lastSeenAt: p.lastSeenAt,
      } satisfies PresenceEntry;
    })
    .filter((e): e is PresenceEntry => e !== null);
}

export const localBackend = {
  getSession(): SessionResponse {
    const state = loadState();
    return {
      user: getActiveUser(state),
      demoUsers: state.users,
    };
  },

  switchDemoUser(email: string): SessionResponse {
    const state = loadState();
    const target = state.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!target) {
      throw new LocalApiError(404, 'Selected demo account was not found.');
    }
    state.activeUserId = target.id;
    saveState(state);
    return {
      user: target,
      demoUsers: state.users,
    };
  },

  listDocuments(): DocumentSummary[] {
    const state = loadState();
    const user = getActiveUser(state);
    return state.documents
      .filter(
        (d) =>
          d.ownerId === user.id ||
          state.shares.some((s) => s.documentId === d.id && s.userId === user.id)
      )
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((d) => toSummary(state, d, user.id));
  },

  getDocument(id: string): DocumentDetail {
    const state = loadState();
    const user = getActiveUser(state);
    const { doc } = getAccess(state, id, user.id);
    return toDetail(state, doc, user.id);
  },

  createDocument(input: { title?: string; content?: TiptapDocument } = {}): DocumentDetail {
    const state = loadState();
    const user = getActiveUser(state);
    const now = new Date().toISOString();
    const doc: StoredDocument = {
      id: createId('doc'),
      title: input.title?.trim() || 'Untitled Document',
      content: input.content ? structuredClone(input.content) : structuredClone(EMPTY_TIPTAP_DOC),
      ownerId: user.id,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    state.documents.unshift(doc);
    pushVersionSnapshot(state, doc, user.id, 'Initial version', true);
    saveState(state);
    return toDetail(state, doc, user.id);
  },

  updateDocument(
    id: string,
    input: { title?: string; content?: TiptapDocument; expectedVersion?: number }
  ): DocumentDetail {
    const state = loadState();
    const user = getActiveUser(state);
    const { doc, role } = getAccess(state, id, user.id);

    if (role !== 'owner' && role !== 'editor') {
      throw new LocalApiError(403, 'You have read-only access to this document.');
    }

    if (input.expectedVersion !== undefined && doc.version !== input.expectedVersion) {
      throw new LocalApiError(
        409,
        'This document was updated in another session. Reload to get the latest version before editing.',
        'VERSION_CONFLICT',
        {
          latestVersion: doc.version,
          latestUpdatedAt: doc.updatedAt,
          latestTitle: doc.title,
        }
      );
    }

    if (input.title !== undefined) {
      doc.title = input.title.trim() || 'Untitled Document';
    }
    if (input.content !== undefined) {
      doc.content = structuredClone(input.content);
    }
    doc.version += 1;
    doc.updatedAt = new Date().toISOString();

    pushVersionSnapshot(state, doc, user.id, 'Autosave', false);
    saveState(state);
    return toDetail(state, doc, user.id);
  },

  deleteDocument(id: string): void {
    const state = loadState();
    const user = getActiveUser(state);
    const { role } = getAccess(state, id, user.id);
    if (role !== 'owner') {
      throw new LocalApiError(403, 'Only the document owner can delete this document.');
    }
    state.documents = state.documents.filter((d) => d.id !== id);
    state.shares = state.shares.filter((s) => s.documentId !== id);
    state.stars = state.stars.filter((s) => s.documentId !== id);
    state.comments = state.comments.filter((c) => c.documentId !== id);
    state.versions = state.versions.filter((v) => v.documentId !== id);
    state.presence = state.presence.filter((p) => p.documentId !== id);
    saveState(state);
  },

  toggleStar(id: string, starred: boolean): DocumentSummary {
    const state = loadState();
    const user = getActiveUser(state);
    const { doc } = getAccess(state, id, user.id);

    state.stars = state.stars.filter((s) => !(s.documentId === id && s.userId === user.id));
    if (starred) {
      state.stars.push({ documentId: id, userId: user.id });
    }
    saveState(state);
    return toSummary(state, doc, user.id);
  },

  getShares(documentId: string): { owner: DemoUser; shares: ShareRecord[] } {
    const state = loadState();
    const user = getActiveUser(state);
    const { doc, role } = getAccess(state, documentId, user.id);
    if (role !== 'owner') {
      throw new LocalApiError(403, 'Only the document owner can manage sharing settings.');
    }
    const owner = getUserOrThrow(state, doc.ownerId);
    const shares = state.shares
      .filter((s) => s.documentId === documentId)
      .map((s) => ({
        ...s,
        user: getUserOrThrow(state, s.userId),
      }));
    return { owner, shares };
  },

  addShare(documentId: string, email: string, role: ShareRole): ShareRecord {
    const state = loadState();
    const user = getActiveUser(state);
    const { doc, role: callerRole } = getAccess(state, documentId, user.id);
    if (callerRole !== 'owner') {
      throw new LocalApiError(403, 'Only the document owner can share this document.');
    }

    const normalized = email.trim().toLowerCase();
    const target = state.users.find((u) => u.email.toLowerCase() === normalized);
    if (!target) {
      throw new LocalApiError(404, 'No demo account matches that email address.');
    }
    if (target.id === doc.ownerId) {
      throw new LocalApiError(400, 'You already own this document.');
    }
    if (state.shares.some((s) => s.documentId === documentId && s.userId === target.id)) {
      throw new LocalApiError(409, `${target.name} already has access to this document.`);
    }

    const record: StoredShare = {
      id: createId('share'),
      documentId,
      userId: target.id,
      role,
      createdAt: new Date().toISOString(),
    };
    state.shares.push(record);
    saveState(state);
    return { ...record, user: target };
  },

  updateShare(documentId: string, userId: string, role: ShareRole): ShareRecord {
    const state = loadState();
    const user = getActiveUser(state);
    const { role: callerRole } = getAccess(state, documentId, user.id);
    if (callerRole !== 'owner') {
      throw new LocalApiError(403, 'Only the document owner can update permissions.');
    }

    const share = state.shares.find((s) => s.documentId === documentId && s.userId === userId);
    if (!share) {
      throw new LocalApiError(404, 'Collaborator share record not found.');
    }
    share.role = role;
    saveState(state);
    return { ...share, user: getUserOrThrow(state, share.userId) };
  },

  revokeShare(documentId: string, userId: string): void {
    const state = loadState();
    const user = getActiveUser(state);
    const { role: callerRole } = getAccess(state, documentId, user.id);
    if (callerRole !== 'owner') {
      throw new LocalApiError(403, 'Only the document owner can revoke access.');
    }

    state.shares = state.shares.filter((s) => !(s.documentId === documentId && s.userId === userId));
    state.stars = state.stars.filter((s) => !(s.documentId === documentId && s.userId === userId));
    state.presence = state.presence.filter((p) => !(p.documentId === documentId && p.userId === userId));
    saveState(state);
  },

  importDocument(file: {
    filename: string;
    mimeType: string;
    size: number;
    content: string;
  }): DocumentDetail {
    const metaError = validateImportFileMeta(file.filename, file.mimeType, file.size);
    if (metaError) {
      throw new LocalApiError(400, metaError);
    }
    let parsed: { title: string; content: TiptapDocument };
    try {
      parsed = parseImportedFile(file.filename, file.content);
    } catch (err) {
      throw new LocalApiError(400, err instanceof Error ? err.message : 'Unable to parse uploaded file.');
    }
    return this.createDocument({ title: parsed.title, content: parsed.content });
  },

  sendPresenceHeartbeat(documentId: string, mode: 'viewing' | 'editing'): PresenceEntry[] {
    const state = loadState();
    const user = getActiveUser(state);
    const { role } = getAccess(state, documentId, user.id);
    const effectiveMode: 'viewing' | 'editing' =
      role === 'owner' || role === 'editor' ? mode : 'viewing';

    const existing = state.presence.find(
      (p) => p.documentId === documentId && p.userId === user.id
    );
    const now = new Date().toISOString();
    if (existing) {
      existing.mode = effectiveMode;
      existing.lastSeenAt = now;
    } else {
      state.presence.push({
        documentId,
        userId: user.id,
        mode: effectiveMode,
        lastSeenAt: now,
      });
    }

    const active = listPresence(state, documentId);
    saveState(state);
    return active;
  },

  getComments(documentId: string): DocumentComment[] {
    const state = loadState();
    const user = getActiveUser(state);
    getAccess(state, documentId, user.id);
    return state.comments
      .filter((c) => c.documentId === documentId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((c) => ({
        ...c,
        author: getUserOrThrow(state, c.authorId),
      }));
  },

  addComment(documentId: string, body: string): DocumentComment {
    const state = loadState();
    const user = getActiveUser(state);
    const { role } = getAccess(state, documentId, user.id);
    if (role === 'viewer') {
      throw new LocalApiError(403, 'Viewers cannot add comments. Ask the owner for Commenter or Editor access.');
    }
    const trimmed = body.trim();
    if (!trimmed) {
      throw new LocalApiError(400, 'Comment cannot be empty.');
    }
    const now = new Date().toISOString();
    const comment: StoredComment = {
      id: createId('cmt'),
      documentId,
      authorId: user.id,
      body: trimmed,
      resolved: false,
      createdAt: now,
      updatedAt: now,
    };
    state.comments.push(comment);
    saveState(state);
    return { ...comment, author: user };
  },

  updateComment(
    documentId: string,
    commentId: string,
    input: { body?: string; resolved?: boolean }
  ): DocumentComment {
    const state = loadState();
    const user = getActiveUser(state);
    const { role } = getAccess(state, documentId, user.id);
    const comment = state.comments.find((c) => c.documentId === documentId && c.id === commentId);
    if (!comment) {
      throw new LocalApiError(404, 'Comment not found.');
    }

    if (input.body !== undefined) {
      if (comment.authorId !== user.id) {
        throw new LocalApiError(403, 'You can only edit your own comments.');
      }
      comment.body = input.body.trim();
    }
    if (input.resolved !== undefined) {
      const canResolve = role === 'owner' || role === 'editor' || comment.authorId === user.id;
      if (!canResolve) {
        throw new LocalApiError(403, 'You do not have permission to resolve this comment.');
      }
      comment.resolved = input.resolved;
    }
    comment.updatedAt = new Date().toISOString();
    saveState(state);
    return { ...comment, author: getUserOrThrow(state, comment.authorId) };
  },

  deleteComment(documentId: string, commentId: string): void {
    const state = loadState();
    const user = getActiveUser(state);
    const { role } = getAccess(state, documentId, user.id);
    const comment = state.comments.find((c) => c.documentId === documentId && c.id === commentId);
    if (!comment) {
      throw new LocalApiError(404, 'Comment not found.');
    }
    if (role !== 'owner' && comment.authorId !== user.id) {
      throw new LocalApiError(403, 'You can only delete your own comments.');
    }
    state.comments = state.comments.filter((c) => c.id !== commentId);
    saveState(state);
  },

  getVersions(documentId: string): DocumentVersionSummary[] {
    const state = loadState();
    const user = getActiveUser(state);
    getAccess(state, documentId, user.id);
    return state.versions
      .filter((v) => v.documentId === documentId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((v) => toVersionSummary(state, v));
  },

  getVersion(documentId: string, versionId: string): DocumentVersionDetail {
    const state = loadState();
    const user = getActiveUser(state);
    getAccess(state, documentId, user.id);
    const version = state.versions.find((v) => v.documentId === documentId && v.id === versionId);
    if (!version) {
      throw new LocalApiError(404, 'Version snapshot not found.');
    }
    return {
      ...toVersionSummary(state, version),
      content: structuredClone(version.content),
    };
  },

  createCheckpoint(documentId: string, reason = 'Manual checkpoint'): DocumentVersionSummary {
    const state = loadState();
    const user = getActiveUser(state);
    const { doc, role } = getAccess(state, documentId, user.id);
    if (role !== 'owner' && role !== 'editor') {
      throw new LocalApiError(403, 'Only owners and editors can save version checkpoints.');
    }
    const created = pushVersionSnapshot(state, doc, user.id, reason.trim() || 'Manual checkpoint', true);
    saveState(state);
    return toVersionSummary(state, created);
  },

  restoreVersion(documentId: string, versionId: string): DocumentDetail {
    const state = loadState();
    const user = getActiveUser(state);
    const { doc, role } = getAccess(state, documentId, user.id);
    if (role !== 'owner' && role !== 'editor') {
      throw new LocalApiError(403, 'Only owners and editors can restore earlier versions.');
    }
    const target = state.versions.find((v) => v.documentId === documentId && v.id === versionId);
    if (!target) {
      throw new LocalApiError(404, 'Version snapshot not found.');
    }

    pushVersionSnapshot(state, doc, user.id, 'Before restore', true);
    doc.title = target.title;
    doc.content = structuredClone(target.content);
    doc.version += 1;
    doc.updatedAt = new Date().toISOString();
    pushVersionSnapshot(state, doc, user.id, `Restored v${target.version}`, true);
    saveState(state);
    return toDetail(state, doc, user.id);
  },
};
