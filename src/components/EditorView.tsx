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
import { DraftspaceMark } from './Sidebar.tsx';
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
        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#5f6368] whitespace-nowrap">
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
            className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#5f6368] whitespace-nowrap"
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1a73e8]" aria-hidden="true" />
            <span>Saving…</span>
          </span>
        );
      case 'dirty':
        return (
          <span
            aria-live="polite"
            className="inline-flex items-center gap-1.5 text-[12.5px] text-[#5f6368] whitespace-nowrap"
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
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12.5px] font-medium text-[#c5221f] transition-colors hover:bg-[#fce8e6] whitespace-nowrap"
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
            className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#137333] whitespace-nowrap"
            title={`Saved ${formatRelativeTime(lastSavedAt)} (revision ${version})`}
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Saved</span>
          </span>
        );
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#f8f9fa]">
      {/* Sticky Google Docs-style Header + Floating Toolbar */}
      <div className="no-print sticky top-0 z-20 bg-[#f8f9fa]">
        <header className="relative flex h-16 items-center justify-between gap-3 border-b border-[#e8eaed] bg-white px-3 sm:px-4">
          {saveStatus === 'saving' && (
            <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[2px] overflow-hidden bg-[#e8f0fe]">
              <span className="saving-progress-bar block h-full w-1/3 bg-[#1a73e8]" />
            </span>
          )}

          {/* Left: Brand icon (Back) + Title + Star */}
          <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => void handleBack()}
              aria-label="Back to workspace"
              title="Back to Draftspace Home"
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1 rounded-lg px-1.5 text-[#5f6368] transition-colors hover:bg-[#f1f3f4] hover:text-[#202124]"
            >
              <DraftspaceMark className="h-7 w-7 shrink-0" />
              <ArrowLeft className="h-3.5 w-3.5 md:hidden" aria-hidden="true" />
            </button>

            <div className="flex min-w-0 flex-1 flex-col">
              <div className="flex min-w-0 items-center gap-1">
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
                  className={`min-w-0 max-w-md flex-1 truncate rounded bg-transparent px-1.5 py-0.5 font-[family-name:var(--font-display)] text-[15.5px] font-medium tracking-[-0.01em] text-[#202124] transition-colors sm:text-[17px] ${
                    readOnly
                      ? 'cursor-default text-[#3c4043]'
                      : 'border border-transparent hover:border-[#dadce0] focus:border-[#1a73e8] focus:bg-white focus:outline-none'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => onToggleStar(initialDoc)}
                  aria-label={initialDoc.isStarred ? 'Unstar document' : 'Star document'}
                  title={initialDoc.isStarred ? 'Remove star' : 'Star document'}
                  className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#5f6368] transition-colors hover:bg-[#f1f3f4] hover:text-[#202124] sm:inline-flex"
                >
                  <Star
                    className={`h-4 w-4 ${initialDoc.isStarred ? 'fill-[#fbbc04] text-[#b06000]' : ''}`}
                  />
                </button>
              </div>
              <div className="hidden items-center gap-2 px-1.5 text-[11.5px] text-[#5f6368] sm:flex">
                <button
                  type="button"
                  onClick={() => void handleBack()}
                  className="hover:text-[#1a73e8] hover:underline"
                >
                  Workspace
                </button>
                <span aria-hidden="true">·</span>
                {renderSaveIndicator()}
              </div>
            </div>
          </div>

          {/* Right: Presence + Comments + History + Share + Options */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <PresenceStrip entries={presence} currentUserId={currentUserId} />

            <button
              type="button"
              onClick={() => setSidePanel((p) => (p === 'comments' ? 'none' : 'comments'))}
              aria-pressed={sidePanel === 'comments'}
              aria-label="Toggle comments panel"
              title="Comments"
              className={`inline-flex h-9 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-medium transition-colors ${
                sidePanel === 'comments'
                  ? 'bg-[#e8f0fe] text-[#174ea6]'
                  : 'text-[#444746] hover:bg-[#f1f3f4] hover:text-[#202124]'
              }`}
            >
              <MessageSquare className="h-4.5 w-4.5" aria-hidden="true" />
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
              className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                sidePanel === 'history'
                  ? 'bg-[#e8f0fe] text-[#174ea6]'
                  : 'text-[#444746] hover:bg-[#f1f3f4] hover:text-[#202124]'
              }`}
            >
              <History className="h-4.5 w-4.5" aria-hidden="true" />
            </button>

            {isOwner && (
              <button
                type="button"
                onClick={() => onOpenShare(initialDoc)}
                className="ml-0.5 inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#c2e7ff] px-3.5 text-[13.5px] font-medium text-[#001d35] whitespace-nowrap transition-colors hover:bg-[#a8d8ff] sm:px-4"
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
                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#444746] transition-colors hover:bg-[#f1f3f4] hover:text-[#202124]"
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
                    className="absolute right-0 top-full z-30 mt-1.5 w-52 rounded-lg border border-[#dadce0] bg-white p-1 shadow-[0_8px_24px_-4px_rgba(32,33,36,0.16)]"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        const json =
                          (editor?.getJSON() as TiptapDocument | undefined) ?? initialDoc.content;
                        downloadDocumentAsMarkdown(pendingTitleRef.current || initialDoc.title, json);
                        onNotify('Downloaded Markdown copy.', 'success');
                      }}
                      className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] text-[#202124] transition-colors hover:bg-[#f1f3f4]"
                    >
                      <Download className="h-3.5 w-3.5 text-[#5f6368]" aria-hidden="true" />
                      <span>Download as .md</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        window.print();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] text-[#202124] transition-colors hover:bg-[#f1f3f4]"
                    >
                      <Printer className="h-3.5 w-3.5 text-[#5f6368]" aria-hidden="true" />
                      <span>Export PDF (Print)</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        void onReloadDocument(initialDoc.id);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] text-[#202124] transition-colors hover:bg-[#f1f3f4]"
                    >
                      <RefreshCw className="h-3.5 w-3.5 text-[#5f6368]" aria-hidden="true" />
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
                          className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] text-[#202124] transition-colors hover:bg-[#f1f3f4]"
                        >
                          <Share2 className="h-3.5 w-3.5 text-[#5f6368]" aria-hidden="true" />
                          <span>Manage sharing</span>
                        </button>
                        <div className="my-1 border-t border-[#e8eaed]" />
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false);
                            onRequestDelete(initialDoc);
                          }}
                          className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] text-[#c5221f] transition-colors hover:bg-[#fce8e6]"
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
        <div className="no-print mx-auto w-full max-w-[816px] px-4 pt-3 sm:px-6">
          {saveStatus === 'conflict' ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#f5c2c0] bg-[#fce8e6] px-4 py-2.5 text-[13px] text-[#a50e0e]"
            >
              <span>{saveError || 'A newer version of this document exists on the server.'}</span>
              <button
                type="button"
                onClick={() => void onReloadDocument(initialDoc.id)}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#f5c2c0] bg-white px-3 text-[12.5px] font-medium text-[#a50e0e] hover:bg-[#fce8e6]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reload latest</span>
              </button>
            </div>
          ) : saveStatus === 'error' ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#f5c2c0] bg-[#fce8e6] px-4 py-2.5 text-[13px] text-[#a50e0e]"
            >
              <span>{saveError || 'Your latest changes have not been saved.'}</span>
              {!accessLost && (
                <button
                  type="button"
                  onClick={() => void executeSave()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#f5c2c0] bg-white px-3 text-[12.5px] font-medium text-[#a50e0e] hover:bg-[#fce8e6]"
                >
                  Retry save
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-[#dadce0] bg-white px-4 py-2 text-[13px] text-[#5f6368]">
              <span className="inline-flex items-center gap-2">
                <Lock className="h-3.5 w-3.5 text-[#5f6368]" aria-hidden="true" />
                <span>
                  {accessLost
                    ? 'Your access to this document was changed or revoked.'
                    : initialDoc.role === 'commenter'
                      ? `Commenter access · Shared by ${initialDoc.owner.name} — read-only body, comments enabled`
                      : `View only · Shared by ${initialDoc.owner.name}`}
                </span>
              </span>
            </div>
          )}
        </div>
      )}

      {/* Mobile compact save indicator */}
      <div className="no-print flex items-center justify-between px-4 pt-3 text-[12px] text-[#5f6368] sm:hidden">
        {renderSaveIndicator()}
        <span className="tabular-nums">
          {wordCount} {wordCount === 1 ? 'word' : 'words'}
        </span>
      </div>

      {/* US Letter-proportioned Document Paper Canvas */}
      <main
        className={`print-doc-shell mx-auto w-full max-w-[816px] flex-1 px-4 py-4 transition-[margin] duration-200 sm:px-6 sm:py-6 ${
          sidePanel !== 'none' ? 'lg:mr-[392px]' : ''
        }`}
      >
        <motion.article
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="print-doc-sheet draftspace-editor rounded-sm border border-[#dadce0] bg-white px-7 py-10 shadow-[0_1px_3px_rgba(32,33,36,0.06)] sm:px-16 sm:py-16"
        >
          <EditorContent editor={editor} />

          {/* Subtle document footer metadata */}
          <footer className="no-print mt-16 flex flex-wrap items-center justify-between gap-3 border-t border-[#e8eaed] pt-4 text-[12px] text-[#5f6368]">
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
              <span>
                {wordCount} {wordCount === 1 ? 'word' : 'words'}
              </span>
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
