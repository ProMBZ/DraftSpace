/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { ArrowLeft, FileWarning, Loader2 } from 'lucide-react';
import type {
  DemoUser,
  DocumentDetail,
  DocumentSummary,
  SidebarFilter,
} from './types/domain.ts';
import { api, ApiError } from './lib/api.ts';
import { Sidebar, DraftspaceMark } from './components/Sidebar.tsx';
import { Dashboard } from './components/Dashboard.tsx';
import { EditorView } from './components/EditorView.tsx';
import { ShareDialog } from './components/ShareDialog.tsx';
import { ImportDialog } from './components/ImportDialog.tsx';
import { RenameDialog } from './components/RenameDialog.tsx';
import { ConfirmDialog } from './components/ConfirmDialog.tsx';
import { CommandPalette } from './components/CommandPalette.tsx';
import { ToastViewport, type ToastMessage, type ToastTone } from './components/Toast.tsx';

function getDocIdFromHash(): string | null {
  const match = window.location.hash.match(/^#\/doc\/([^/?#]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function setHashForDoc(id: string | null) {
  const target = id ? `#/doc/${encodeURIComponent(id)}` : '#/';
  if (window.location.hash !== target) {
    window.history.pushState(null, '', target);
  }
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);

  const [currentUser, setCurrentUser] = useState<DemoUser | null>(null);
  const [demoUsers, setDemoUsers] = useState<DemoUser[]>([]);
  const [switchingUser, setSwitchingUser] = useState(false);

  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [docsLoading, setDocsLoading] = useState(false);
  const [docsError, setDocsError] = useState<string | null>(null);

  const [activeFilter, setActiveFilter] = useState<SidebarFilter>('all');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [activeDocId, setActiveDocId] = useState<string | null>(() => getDocIdFromHash());
  const [activeDoc, setActiveDoc] = useState<DocumentDetail | null>(null);
  const [docLoading, setDocLoading] = useState(false);
  const [docError, setDocError] = useState<{ status: number; message: string } | null>(null);

  const [creatingDoc, setCreatingDoc] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [shareTarget, setShareTarget] = useState<DocumentSummary | null>(null);
  const [renameTarget, setRenameTarget] = useState<DocumentSummary | null>(null);
  const [renameBusy, setRenameBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DocumentSummary | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((message: string, tone: ToastTone = 'info') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, tone === 'error' ? 5200 : 3400);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshDocuments = useCallback(async () => {
    setDocsLoading(true);
    setDocsError(null);
    try {
      const list = await api.listDocuments();
      setDocuments(list);
    } catch (err) {
      setDocsError(err instanceof Error ? err.message : 'Unable to load documents.');
    } finally {
      setDocsLoading(false);
    }
  }, []);

  const loadDocument = useCallback(async (id: string, isManualReload = false) => {
    setDocLoading(true);
    setDocError(null);
    try {
      const doc = await api.getDocument(id);
      setActiveDoc(doc);
      if (isManualReload) {
        setReloadNonce((n) => n + 1);
      }
    } catch (err) {
      setActiveDoc(null);
      const status = err instanceof ApiError ? err.status : 500;
      const message =
        err instanceof Error ? err.message : 'Unable to open the requested document.';
      setDocError({ status, message });
    } finally {
      setDocLoading(false);
    }
  }, []);

  // Bootstrap active demo session on initial mount
  const bootstrapSession = useCallback(async () => {
    setBooting(true);
    setBootError(null);
    try {
      const session = await api.getSession();
      setCurrentUser(session.user);
      setDemoUsers(session.demoUsers);
      await refreshDocuments();
      const initialId = getDocIdFromHash();
      if (initialId) {
        setActiveDocId(initialId);
        await loadDocument(initialId);
      }
    } catch (err) {
      setBootError(
        err instanceof Error ? err.message : 'Could not connect to Draftspace server.'
      );
    } finally {
      setBooting(false);
    }
  }, [refreshDocuments, loadDocument]);

  useEffect(() => {
    void bootstrapSession();
  }, [bootstrapSession]);

  // Global Cmd/Ctrl+K shortcut to launch the quick open command palette
  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  // Listen to browser Back/Forward hash navigation
  useEffect(() => {
    const handleHashChange = () => {
      const nextId = getDocIdFromHash();
      setActiveDocId(nextId);
      if (nextId) {
        void loadDocument(nextId);
      } else {
        setActiveDoc(null);
        setDocError(null);
      }
    };
    window.addEventListener('popstate', handleHashChange);
    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('popstate', handleHashChange);
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, [loadDocument]);

  const handleOpenDocument = useCallback(
    (id: string) => {
      setActiveDocId(id);
      setHashForDoc(id);
      void loadDocument(id);
    },
    [loadDocument]
  );

  const handleBackToWorkspace = useCallback(() => {
    setActiveDocId(null);
    setActiveDoc(null);
    setDocError(null);
    setHashForDoc(null);
    void refreshDocuments();
  }, [refreshDocuments]);

  const handleSwitchUser = useCallback(
    async (email: string) => {
      setSwitchingUser(true);
      try {
        const session = await api.switchDemoUser(email);
        setCurrentUser(session.user);
        setDemoUsers(session.demoUsers);
        setShareTarget(null);
        setRenameTarget(null);
        setDeleteTarget(null);
        setMobileMenuOpen(false);

        const list = await api.listDocuments();
        setDocuments(list);

        if (activeDocId) {
          await loadDocument(activeDocId);
        } else {
          setActiveFilter('all');
        }

        notify(`Switched to ${session.user.name} (${session.user.email}).`, 'info');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Unable to switch demo account.', 'error');
      } finally {
        setSwitchingUser(false);
      }
    },
    [activeDocId, loadDocument, notify]
  );

  const handleCreateDocument = useCallback(async () => {
    setCreatingDoc(true);
    try {
      const created = await api.createDocument({ title: 'Untitled Document' });
      setDocuments((prev) => [created, ...prev]);
      setActiveDocId(created.id);
      setActiveDoc(created);
      setDocError(null);
      setHashForDoc(created.id);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to create document.', 'error');
    } finally {
      setCreatingDoc(false);
    }
  }, [notify]);

  const handleImported = useCallback(
    (created: DocumentDetail) => {
      setImportOpen(false);
      setDocuments((prev) => [created, ...prev]);
      setActiveDocId(created.id);
      setActiveDoc(created);
      setDocError(null);
      setHashForDoc(created.id);
      notify(`Imported “${created.title}”.`, 'success');
    },
    [notify]
  );

  const handleDocumentUpdated = useCallback((updated: DocumentDetail) => {
    setDocuments((prev) => {
      const exists = prev.some((d) => d.id === updated.id);
      if (!exists) return [updated, ...prev];
      return prev.map((d) => (d.id === updated.id ? { ...d, ...updated } : d));
    });
    setActiveDoc((prev) => (prev && prev.id === updated.id ? updated : prev));
  }, []);

  const handleToggleStar = useCallback(
    async (doc: DocumentSummary) => {
      const nextStarred = !doc.isStarred;
      try {
        const updated = await api.toggleStar(doc.id, nextStarred);
        setDocuments((prev) => prev.map((d) => (d.id === doc.id ? updated : d)));
        setActiveDoc((prev) =>
          prev && prev.id === doc.id ? { ...prev, isStarred: updated.isStarred } : prev
        );
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not update star status.', 'error');
      }
    },
    [notify]
  );

  const handleRenameSubmit = useCallback(
    async (doc: DocumentSummary, nextTitle: string): Promise<string | null> => {
      setRenameBusy(true);
      try {
        const updated = await api.updateDocument(doc.id, { title: nextTitle });
        handleDocumentUpdated(updated);
        setRenameTarget(null);
        notify(`Renamed to “${updated.title}”.`, 'success');
        return null;
      } catch (err) {
        return err instanceof Error ? err.message : 'Failed to rename document.';
      } finally {
        setRenameBusy(false);
      }
    },
    [handleDocumentUpdated, notify]
  );

  const handleDeleteConfirm = useCallback(async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      await api.deleteDocument(deleteTarget.id);
      const removedTitle = deleteTarget.title;
      const removedId = deleteTarget.id;
      setDocuments((prev) => prev.filter((d) => d.id !== removedId));
      setDeleteTarget(null);
      if (activeDocId === removedId) {
        setActiveDocId(null);
        setActiveDoc(null);
        setHashForDoc(null);
      }
      notify(`Deleted “${removedTitle}”.`, 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete document.', 'error');
    } finally {
      setDeleteBusy(false);
    }
  }, [deleteTarget, activeDocId, notify]);

  const counts = useMemo(() => {
    return {
      all: documents.length,
      mine: documents.filter((d) => d.role === 'owner').length,
      shared: documents.filter((d) => d.role !== 'owner').length,
      starred: documents.filter((d) => d.isStarred).length,
    };
  }, [documents]);

  if (booting) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f8f9fa] px-4">
        <DraftspaceMark className="h-9 w-9" />
        <div className="mt-4 flex items-center gap-2 text-[13.5px] text-[#5f6368]">
          <Loader2 className="h-4 w-4 animate-spin text-[#1a73e8]" aria-hidden="true" />
          <span>Loading Draftspace…</span>
        </div>
      </div>
    );
  }

  if (bootError || !currentUser) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f8f9fa] px-4 text-center">
        <DraftspaceMark className="h-9 w-9" />
        <h1 className="mt-5 text-[20px] font-semibold tracking-tight text-[#202124]">
          Unable to open Draftspace
        </h1>
        <p className="mt-2 max-w-md text-[14px] leading-relaxed text-[#5f6368]">
          {bootError || 'The local server could not initialize your demo workspace.'}
        </p>
        <button
          type="button"
          onClick={() => void bootstrapSession()}
          className="mt-6 inline-flex h-10 items-center justify-center rounded-md bg-[#1a73e8] px-5 text-[13.5px] font-medium text-white transition-colors hover:bg-[#1557b0]"
        >
          Retry connection
        </button>
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#f8f9fa] text-[#202124]">
        {activeDocId ? (
          docLoading ? (
            <div className="flex min-h-screen flex-col items-center justify-center bg-[#f8f9fa] px-4">
              <Loader2 className="h-5 w-5 animate-spin text-[#1a73e8]" aria-hidden="true" />
              <p className="mt-3 text-[13.5px] text-[#5f6368]">Opening document…</p>
            </div>
          ) : docError || !activeDoc ? (
            <div className="flex min-h-screen flex-col items-center justify-center bg-[#f8f9fa] px-4 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#dadce0] bg-white text-[#5f6368]">
                <FileWarning className="h-6 w-6" aria-hidden="true" />
              </div>
              <h1 className="mt-4 text-[20px] font-semibold tracking-tight text-[#202124]">
                {docError?.status === 403 ? 'Access restricted' : 'Document unavailable'}
              </h1>
              <p className="mt-2 max-w-md text-[14px] leading-relaxed text-[#5f6368]">
                {docError?.message ||
                  'This document may have been deleted or removed from your shared workspace.'}
              </p>
              <button
                type="button"
                onClick={handleBackToWorkspace}
                className="mt-6 inline-flex h-10 items-center justify-center gap-2 rounded-md bg-[#1a73e8] px-4 text-[13.5px] font-medium text-white transition-colors hover:bg-[#1557b0]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Back to workspace</span>
              </button>
            </div>
          ) : (
            <EditorView
              key={`${activeDoc.id}_${currentUser.id}`}
              document={activeDoc}
              currentUserId={currentUser.id}
              reloadNonce={reloadNonce}
              onBack={handleBackToWorkspace}
              onDocumentUpdated={handleDocumentUpdated}
              onDocumentRestored={(restored) => {
                handleDocumentUpdated(restored);
                setReloadNonce((n) => n + 1);
              }}
              onReloadDocument={(id) => loadDocument(id, true)}
              onToggleStar={(doc) => void handleToggleStar(doc)}
              onOpenShare={(doc) => setShareTarget(doc)}
              onRequestDelete={(doc) => setDeleteTarget(doc)}
              onNotify={notify}
            />
          )
        ) : (
          <div className="flex min-h-screen">
            <Sidebar
              activeFilter={activeFilter}
              onSelectFilter={setActiveFilter}
              counts={counts}
              currentUser={currentUser}
              demoUsers={demoUsers}
              onSwitchUser={(email) => void handleSwitchUser(email)}
              switchingUser={switchingUser}
              collapsed={sidebarCollapsed}
              onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
              mobileOpen={mobileMenuOpen}
              onCloseMobile={() => setMobileMenuOpen(false)}
            />

            <Dashboard
              documents={documents}
              loading={docsLoading}
              error={docsError}
              onRetry={() => void refreshDocuments()}
              activeFilter={activeFilter}
              currentUser={currentUser}
              onOpenDocument={handleOpenDocument}
              onCreateDocument={() => void handleCreateDocument()}
              creating={creatingDoc}
              onOpenImport={() => setImportOpen(true)}
              onOpenCommandPalette={() => setCommandOpen(true)}
              onToggleStar={(doc) => void handleToggleStar(doc)}
              onRequestRename={(doc) => setRenameTarget(doc)}
              onRequestShare={(doc) => setShareTarget(doc)}
              onRequestDelete={(doc) => setDeleteTarget(doc)}
              onOpenMobileMenu={() => setMobileMenuOpen(true)}
            />
          </div>
        )}

        {/* Modals */}
        <ShareDialog
          doc={shareTarget}
          currentUser={currentUser}
          demoUsers={demoUsers}
          onClose={() => setShareTarget(null)}
          onSharesChanged={() => void refreshDocuments()}
          onNotify={notify}
        />

        <ImportDialog
          open={importOpen}
          onClose={() => setImportOpen(false)}
          onImported={handleImported}
        />

        <RenameDialog
          doc={renameTarget}
          busy={renameBusy}
          onSave={handleRenameSubmit}
          onClose={() => setRenameTarget(null)}
        />

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          title="Delete document?"
          description={`“${deleteTarget?.title ?? ''}” and its sharing permissions will be permanently deleted. This action cannot be undone.`}
          confirmLabel="Delete document"
          destructive={true}
          busy={deleteBusy}
          onConfirm={() => void handleDeleteConfirm()}
          onCancel={() => setDeleteTarget(null)}
        />

        <CommandPalette
          open={commandOpen}
          onClose={() => setCommandOpen(false)}
          documents={documents}
          currentUser={currentUser}
          demoUsers={demoUsers}
          onOpenDocument={handleOpenDocument}
          onCreateDocument={() => void handleCreateDocument()}
          onOpenImport={() => setImportOpen(true)}
          onSelectFilter={(filter) => {
            setActiveFilter(filter);
            if (activeDocId) {
              handleBackToWorkspace();
            }
          }}
          onSwitchUser={(email) => void handleSwitchUser(email)}
        />

        <ToastViewport toasts={toasts} onDismiss={dismissToast} />
      </div>
    </MotionConfig>
  );
}
