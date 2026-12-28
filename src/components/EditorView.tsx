import { useCallback, useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Cloud,
  Download,
  History,
  Loader2,
  Lock,
  MessageSquare,
  MoreHorizontal,
  Printer,
  RefreshCw,
  Share2,
  Star,
  Trash2,
} from 'lucide-react';
import type { DocumentDetail, PresenceEntry, TiptapDocument } from '../types/domain.ts';
import { api, ApiError } from '../lib/api.ts';
import { countWords, formatReadingTime, formatRelativeTime } from '../lib/contentUtils.ts';
import { downloadDocumentAsMarkdown } from '../lib/exportMarkdown.ts';
import { Avatar } from './Avatar.tsx';
import { EditorToolbar } from './EditorToolbar.tsx';
import { PresenceStrip } from './PresenceStrip.tsx';
import { CommentsPanel } from './CommentsPanel.tsx';
import { VersionHistoryPanel } from './VersionHistoryPanel.tsx';

type SaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error' | 'conflict';

interface EditorViewProps {
  document: DocumentDetail;
  currentUserId: string;
  reloadNonce: number;
  onBack: () => void;
  onDocumentUpdated: (doc: DocumentDetail) => void;
  onDocumentRestored: (doc: DocumentDetail) => void;
  onReloadDocument: (id: string) => Promise<void>;
  onToggleStar: (doc: DocumentDetail) => void;
  onOpenShare: (doc: DocumentDetail) => void;
  onRequestDelete: (doc: DocumentDetail) => void;
  onNotify: (message: string, tone: 'success' | 'error' | 'info') => void;
}

const AUTOSAVE_DELAY_MS = 750;
const PRESENCE_INTERVAL_MS = 12_000;

export function EditorView({
  document: initialDoc,
  currentUserId,
  reloadNonce,
  onBack,
  onDocumentUpdated,
  onDocumentRestored,
  onReloadDocument,
  onToggleStar,
  onOpenShare,
  onRequestDelete,
  onNotify,
}: EditorViewProps) {
  const [title, setTitle] = useState(initialDoc.title);
  const [version, setVersion] = useState(initialDoc.version);
  const [lastSavedAt, setLastSavedAt] = useState(initialDoc.updatedAt);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [wordCount, setWordCount] = useState(initialDoc.wordCount);
  const [accessLost, setAccessLost] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sidePanel, setSidePanel] = useState<'none' | 'comments' | 'history'>('none');
  const [openCommentCount, setOpenCommentCount] = useState(initialDoc.commentCount ?? 0);
  const [presence, setPresence] = useState<PresenceEntry[]>([]);
  const [, setSelectionTick] = useState(0);

  const readOnly =
    initialDoc.role === 'viewer' || initialDoc.role === 'commenter' || accessLost;
  const isOwner = initialDoc.role === 'owner' && !accessLost;

  // Refs prevent stale closures inside debounced timers and in-flight save reconciliation
  const docIdRef = useRef(initialDoc.id);
  const versionRef = useRef(initialDoc.version);
  const lastPersistedTitleRef = useRef(initialDoc.title);
  const lastPersistedContentRef = useRef(JSON.stringify(initialDoc.content));
  const pendingTitleRef = useRef(initialDoc.title);
  const pendingContentRef = useRef<TiptapDocument>(initialDoc.content);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveInFlightRef = useRef(false);
  const queuedSaveRef = useRef(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Real-time collaboration presence heartbeat
  useEffect(() => {
    if (accessLost) return;
    let active = true;
    const mode: 'viewing' | 'editing' = readOnly ? 'viewing' : 'editing';

    const ping = () => {
      api
        .sendPresenceHeartbeat(initialDoc.id, mode)
        .then((list) => {
          if (active) setPresence(list);
        })
        .catch(() => {
          // Silently ignore transient heartbeat errors
        });
    };

    ping();
    const timer = setInterval(ping, PRESENCE_INTERVAL_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [initialDoc.id, readOnly, accessLost]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2] },
        link: false,
      }),
      Placeholder.configure({
        placeholder: readOnly
          ? 'This document is empty.'
          : 'Start writing, or use the toolbar above to format headings and lists…',
      }),
    ],
    content: initialDoc.content,
    editable: !readOnly,
    immediatelyRender: false,
    onSelectionUpdate: () => {
      // Force toolbar active states to stay perfectly synced as cursor moves
      setSelectionTick((tick) => tick + 1);
    },
    onTransaction: () => {
      setSelectionTick((tick) => tick + 1);
    },
    onUpdate: ({ editor: activeEditor }) => {
      if (readOnly) return;
      const json = activeEditor.getJSON() as TiptapDocument;
      pendingContentRef.current = json;
      setWordCount(countWords(json));
      scheduleSave();
    },
  });

  // Update editable flag if role/access changes
  useEffect(() => {
    if (editor && editor.isEditable !== !readOnly) {
      editor.setEditable(!readOnly);
    }
  }, [editor, readOnly]);

  // Sync when opening a different document or after an explicit reload
  useEffect(() => {
    docIdRef.current = initialDoc.id;
    versionRef.current = initialDoc.version;
    lastPersistedTitleRef.current = initialDoc.title;
    lastPersistedContentRef.current = JSON.stringify(initialDoc.content);
    pendingTitleRef.current = initialDoc.title;
    pendingContentRef.current = initialDoc.content;

    setTitle(initialDoc.title);
    setVersion(initialDoc.version);
    setLastSavedAt(initialDoc.updatedAt);
    setWordCount(initialDoc.wordCount);
    setSaveStatus('saved');
    setSaveError(null);
    setAccessLost(false);

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    if (editor) {
      const currentEditorJson = JSON.stringify(editor.getJSON());
      if (currentEditorJson !== JSON.stringify(initialDoc.content)) {
        editor.commands.setContent(initialDoc.content, { emitUpdate: false });
      }
    }
    // Only reset editor content when opening a different document or explicitly reloading.
    // Never reset on autosave version bumps so typing and cursor position remain uninterrupted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDoc.id, reloadNonce, editor]);

  const executeSave = useCallback(async (): Promise<boolean> => {
    if (readOnly) return true;

    const targetId = docIdRef.current;
    const nextTitle = pendingTitleRef.current.trim() || 'Untitled Document';
    const nextContent = pendingContentRef.current;
    const nextContentSerialized = JSON.stringify(nextContent);

    const titleChanged = nextTitle !== lastPersistedTitleRef.current;
    const contentChanged = nextContentSerialized !== lastPersistedContentRef.current;

    if (!titleChanged && !contentChanged) {
      if (mountedRef.current) {
        setSaveStatus('saved');
        setSaveError(null);
      }
      return true;
    }

    if (saveInFlightRef.current) {
      queuedSaveRef.current = true;
      return false;
    }

    saveInFlightRef.current = true;
    if (mountedRef.current) {
      setSaveStatus('saving');
      setSaveError(null);
    }

    try {
      const payload: {
        title?: string;
        content?: TiptapDocument;
        expectedVersion: number;
      } = {
        expectedVersion: versionRef.current,
      };
      if (titleChanged) payload.title = nextTitle;
      if (contentChanged) payload.content = nextContent;

      const updated = await api.updateDocument(targetId, payload);

      // Update persisted baseline strictly after database confirmation
      versionRef.current = updated.version;
      lastPersistedTitleRef.current = updated.title;
      lastPersistedContentRef.current = nextContentSerialized;

      if (mountedRef.current) {
        setVersion(updated.version);
        setLastSavedAt(updated.updatedAt);
        onDocumentUpdated(updated);
      }

      // Check if user kept typing while the save request was in flight
      const stillDirty =
        (pendingTitleRef.current.trim() || 'Untitled Document') !== lastPersistedTitleRef.current ||
        JSON.stringify(pendingContentRef.current) !== lastPersistedContentRef.current;

      saveInFlightRef.current = false;

      if (queuedSaveRef.current || stillDirty) {
        queuedSaveRef.current = false;
        return executeSave();
      }

      if (mountedRef.current) {
        setSaveStatus('saved');
      }
      return true;
    } catch (err) {
      saveInFlightRef.current = false;
      queuedSaveRef.current = false;

      if (!mountedRef.current) return false;

      if (err instanceof ApiError && err.code === 'VERSION_CONFLICT') {
        setSaveStatus('conflict');
        setSaveError(err.message);
        return false;
      }

      if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
        setAccessLost(true);
        setSaveStatus('error');
        setSaveError(err.message);
        onNotify(err.message, 'error');
        return false;
      }

      setSaveStatus('error');
      setSaveError(err instanceof Error ? err.message : 'Unable to save changes.');
      return false;
    }
  }, [readOnly, onDocumentUpdated, onNotify]);

  const scheduleSave = useCallback(() => {
    if (readOnly) return;
    setSaveStatus((prev) => (prev === 'conflict' ? prev : 'dirty'));
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      void executeSave();
    }, AUTOSAVE_DELAY_MS);
  }, [readOnly, executeSave]);

  const handleTitleChange = (value: string) => {
    setTitle(value);
    pendingTitleRef.current = value;
    scheduleSave();
  };

  const handleTitleBlur = () => {
    const trimmed = title.trim();
    if (!trimmed) {
      setTitle('Untitled Document');
      pendingTitleRef.current = 'Untitled Document';
    }
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
      void executeSave();
    }
  };

  // Cmd/Ctrl+S manual save shortcut
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (readOnly) return;
        if (debounceTimerRef.current) {
          clearTimeout(debounceTimerRef.current);
          debounceTimerRef.current = null;
        }
        void executeSave();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [executeSave, readOnly]);

  // Warn before closing browser tab if unsaved changes exist
  useEffect(() => {
    const hasUnsaved = saveStatus === 'dirty' || saveStatus === 'saving' || saveStatus === 'error';
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (hasUnsaved && !readOnly) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [saveStatus, readOnly]);

  // Close actions menu on outside click / Escape
  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [menuOpen]);

  // Cleanup debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const handleBack = async () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
      if (!readOnly && saveStatus !== 'conflict') {
        const ok = await executeSave();
        if (!ok) {
          onNotify('Some changes could not be saved before leaving.', 'error');
        }
      }
    }
    onBack();
  };

  const renderSaveIndicator = () => {
    if (readOnly) {
      return (
        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#52524e] whitespace-nowrap">
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{initialDoc.role === 'commenter' ? 'Can comment' : 'View only'}</span>
        </span>
      );
    }

    switch (saveStatus) {
      case 'saving':
        return (
          <span
            aria-live="polite"
            className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#52524e] whitespace-nowrap"
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#3730a3]" aria-hidden="true" />
            <span>Saving…</span>
          </span>
        );
      case 'dirty':
        return (
          <span
            aria-live="polite"
            className="inline-flex items-center gap-1.5 text-[12.5px] text-[#767670] whitespace-nowrap"
          >
            <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Unsaved changes</span>
          </span>
        );
      case 'error':
      case 'conflict':
        return (
          <button
            type="button"
            onClick={() => {
              if (saveStatus === 'conflict') {
                void onReloadDocument(initialDoc.id);
              } else {
                void executeSave();
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12.5px] font-medium text-[#b91c1c] transition-colors hover:bg-[#fef2f2] whitespace-nowrap"
          >
            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{saveStatus === 'conflict' ? 'Out of date · Reload' : 'Not saved · Retry'}</span>
          </button>
        );
      case 'saved':
      default:
        return (
          <span
            aria-live="polite"
            className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#15803d] whitespace-nowrap"
            title={`Saved ${formatRelativeTime(lastSavedAt)} (revision ${version})`}
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Saved</span>
          </span>
        );
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#f7f7f5]">
      {/* Sticky Editor Header + Formatting Toolbar */}
      <div className="no-print sticky top-0 z-20 bg-white shadow-[0_1px_0_#e4e4df]">
        <header className="relative flex h-16 items-center justify-between gap-3 border-b border-[#ecece7] px-3 sm:px-5">
          {saveStatus === 'saving' && (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-[2px] animate-pulse bg-[#3730a3]/65"
            />
          )}
          {/* Left: Back + Editable Title */}
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => void handleBack()}
              aria-label="Back to workspace"
              title="Back to workspace"
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-[#52524e] transition-colors hover:bg-[#f3f3f0] hover:text-[#171717] sm:px-2.5"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span className="hidden md:inline">Workspace</span>
            </button>

            <span aria-hidden="true" className="h-5 w-px shrink-0 bg-[#e4e4df]" />

            <input
              type="text"
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              onBlur={handleTitleBlur}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                  editor?.commands.focus();
                }
              }}
              readOnly={readOnly}
              aria-label="Document title"
              placeholder="Untitled Document"
              maxLength={160}
              className={`min-w-0 flex-1 truncate rounded-md bg-transparent px-2 py-1 font-[family-name:var(--font-display)] text-[15px] font-semibold tracking-[-0.015em] text-[#171717] transition-colors sm:text-[16px] ${
                readOnly
                  ? 'cursor-default text-[#333330]'
                  : 'hover:bg-[#f7f7f5] focus:bg-[#f7f7f5] focus:outline-none focus:ring-2 focus:ring-[#3730a3]/20'
              }`}
            />
          </div>

          {/* Right: Presence + Save Status + Comments + History + Share + Actions */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <PresenceStrip entries={presence} currentUserId={currentUserId} />

            <div className="hidden sm:flex">{renderSaveIndicator()}</div>

            <button
              type="button"
              onClick={() => setSidePanel((p) => (p === 'comments' ? 'none' : 'comments'))}
              aria-pressed={sidePanel === 'comments'}
              aria-label="Toggle comments panel"
              title="Comments"
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-medium transition-colors ${
                sidePanel === 'comments'
                  ? 'bg-[#eef2ff] text-[#3730a3] ring-1 ring-[#c7d2fe]'
                  : 'text-[#52524e] hover:bg-[#f3f3f0] hover:text-[#171717]'
              }`}
            >
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
              {openCommentCount > 0 && (
                <span className="tabular-nums text-[12px]">{openCommentCount}</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSidePanel((p) => (p === 'history' ? 'none' : 'history'))}
              aria-pressed={sidePanel === 'history'}
              aria-label="Toggle version history"
              title="Version history"
              className={`inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
                sidePanel === 'history'
                  ? 'bg-[#eef2ff] text-[#3730a3] ring-1 ring-[#c7d2fe]'
                  : 'text-[#52524e] hover:bg-[#f3f3f0] hover:text-[#171717]'
              }`}
            >
              <History className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onToggleStar(initialDoc)}
              aria-label={initialDoc.isStarred ? 'Unstar document' : 'Star document'}
              title={initialDoc.isStarred ? 'Remove star' : 'Star document'}
              className="hidden h-9 w-9 items-center justify-center rounded-lg text-[#767670] transition-colors hover:bg-[#f3f3f0] hover:text-[#171717] sm:inline-flex"
            >
              <Star
                className={`h-4 w-4 ${initialDoc.isStarred ? 'fill-[#d97706] text-[#d97706]' : ''}`}
              />
            </button>

            {isOwner && (
              <button
                type="button"
                onClick={() => onOpenShare(initialDoc)}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#3730a3] px-3 text-[13px] font-medium text-white transition-colors hover:bg-[#312e81] whitespace-nowrap shrink-0 sm:px-3.5"
              >
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Share</span>
              </button>
            )}

            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-label="Document options"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#52524e] transition-colors hover:bg-[#f3f3f0] hover:text-[#171717]"
              >
                <MoreHorizontal className="h-4.5 w-4.5" />
              </button>

              <AnimatePresence>
                {menuOpen && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96, y: 4 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96, y: 4 }}
                    transition={{ duration: 0.14 }}
                    role="menu"
                    className="absolute right-0 top-full z-30 mt-1.5 w-52 rounded-xl border border-[#e4e4df] bg-white p-1 shadow-[0_14px_30px_-10px_rgba(23,23,23,0.18)]"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        const json = (editor?.getJSON() as TiptapDocument | undefined) ?? initialDoc.content;
                        downloadDocumentAsMarkdown(pendingTitleRef.current || initialDoc.title, json);
                        onNotify('Downloaded Markdown copy.', 'success');
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] text-[#171717] transition-colors hover:bg-[#f3f3f0]"
                    >
                      <Download className="h-3.5 w-3.5 text-[#767670]" aria-hidden="true" />
                      <span>Download as .md</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        window.print();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] text-[#171717] transition-colors hover:bg-[#f3f3f0]"
                    >
                      <Printer className="h-3.5 w-3.5 text-[#767670]" aria-hidden="true" />
                      <span>Export PDF (Print)</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        void onReloadDocument(initialDoc.id);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] text-[#171717] transition-colors hover:bg-[#f3f3f0]"
                    >
                      <RefreshCw className="h-3.5 w-3.5 text-[#767670]" aria-hidden="true" />
                      <span>Reload latest</span>
                    </button>

                    {isOwner && (
                      <>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false);
                            onOpenShare(initialDoc);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] text-[#171717] transition-colors hover:bg-[#f3f3f0]"
                        >
                          <Share2 className="h-3.5 w-3.5 text-[#767670]" aria-hidden="true" />
                          <span>Manage sharing</span>
                        </button>
                        <div className="my-1 border-t border-[#ecece7]" />
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false);
                            onRequestDelete(initialDoc);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] text-[#b91c1c] transition-colors hover:bg-[#fef2f2]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Delete document</span>
                        </button>
                      </>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        <EditorToolbar editor={editor} readOnly={readOnly} />
      </div>

      {/* Contextual banners */}
      {(readOnly || saveStatus === 'error' || saveStatus === 'conflict') && (
        <div className="no-print mx-auto w-full max-w-[780px] px-4 pt-4 sm:px-6">
          {saveStatus === 'conflict' ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-[13px] text-[#991b1b]"
            >
              <span>{saveError || 'A newer version of this document exists on the server.'}</span>
              <button
                type="button"
                onClick={() => void onReloadDocument(initialDoc.id)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#fca5a5] bg-white px-3 text-[12.5px] font-medium text-[#991b1b] hover:bg-[#fef2f2]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reload latest</span>
              </button>
            </div>
          ) : saveStatus === 'error' ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-[13px] text-[#991b1b]"
            >
              <span>{saveError || 'Your latest changes have not been saved.'}</span>
              {!accessLost && (
                <button
                  type="button"
                  onClick={() => void executeSave()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#fca5a5] bg-white px-3 text-[12.5px] font-medium text-[#991b1b] hover:bg-[#fef2f2]"
                >
                  Retry save
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#e4e4df] bg-[#fafaf8] px-4 py-2.5 text-[13px] text-[#52524e]">
              <span className="inline-flex items-center gap-2">
                <Lock className="h-3.5 w-3.5 text-[#767670]" aria-hidden="true" />
                <span>
                  {accessLost
                    ? 'Your access to this document was changed or revoked.'
                    : initialDoc.role === 'commenter'
                      ? `Commenter access · Shared by ${initialDoc.owner.name} — read-only body, comments enabled`
                      : `Read-only access · Shared by ${initialDoc.owner.name} as Viewer`}
                </span>
              </span>
            </div>
          )}
        </div>
      )}

      {/* Mobile compact save indicator */}
      <div className="no-print flex items-center justify-between px-4 pt-3 text-[12px] text-[#767670] sm:hidden">
        {renderSaveIndicator()}
        <span className="tabular-nums">{wordCount} {wordCount === 1 ? 'word' : 'words'}</span>
      </div>

      {/* Distraction-free Document Paper Canvas */}
      <main
        className={`print-doc-shell mx-auto w-full max-w-[780px] flex-1 px-4 py-5 transition-[margin] duration-200 sm:px-6 sm:py-9 ${
          sidePanel !== 'none' ? 'lg:mr-[392px]' : ''
        }`}
      >
        <motion.article
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="print-doc-sheet draftspace-editor rounded-2xl border border-[#e4e4df] bg-white px-6 py-9 shadow-[0_1px_3px_rgba(23,23,23,0.03)] sm:px-14 sm:py-14"
        >
          <EditorContent editor={editor} />

          {/* Subtle document footer metadata */}
          <footer className="no-print mt-14 flex flex-wrap items-center justify-between gap-3 border-t border-[#f0f0eb] pt-4 text-[12px] text-[#767670]">
            <div className="flex items-center gap-2">
              <Avatar name={initialDoc.owner.name} src={initialDoc.owner.avatarUrl} size="xs" />
              <span>Owner: {initialDoc.owner.name}</span>
              <span aria-hidden="true">·</span>
              <span>
                {initialDoc.role === 'owner'
                  ? 'Full access'
                  : initialDoc.role === 'editor'
                    ? 'Editor access'
                    : initialDoc.role === 'commenter'
                      ? 'Commenter access'
                      : 'Viewer access'}
              </span>
            </div>
            <div className="flex items-center gap-2 tabular-nums">
              <span>{wordCount} {wordCount === 1 ? 'word' : 'words'}</span>
              <span aria-hidden="true">·</span>
              <span>{formatReadingTime(wordCount)}</span>
              <span aria-hidden="true">·</span>
              <span>Updated {formatRelativeTime(lastSavedAt)}</span>
            </div>
          </footer>
        </motion.article>
      </main>

      <CommentsPanel
        open={sidePanel === 'comments'}
        documentId={initialDoc.id}
        role={initialDoc.role}
        currentUserId={currentUserId}
        onClose={() => setSidePanel('none')}
        onCountChanged={setOpenCommentCount}
        onNotify={onNotify}
      />

      <VersionHistoryPanel
        open={sidePanel === 'history'}
        documentId={initialDoc.id}
        role={initialDoc.role}
        currentVersion={version}
        onClose={() => setSidePanel('none')}
        onRestored={(restored) => {
          onDocumentRestored(restored);
        }}
        onNotify={onNotify}
      />
    </div>
  );
}
