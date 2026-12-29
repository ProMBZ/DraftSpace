import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Check,
  Loader2,
  MessageSquare,
  RotateCcw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type { DocumentAccessRole, DocumentComment } from '../types/domain.ts';
import { api } from '../lib/api.ts';
import { formatRelativeTime } from '../lib/contentUtils.ts';
import { Avatar } from './Avatar.tsx';

interface CommentsPanelProps {
  open: boolean;
  documentId: string;
  role: DocumentAccessRole;
  currentUserId: string;
  onClose: () => void;
  onCountChanged: (openCount: number) => void;
  onNotify: (message: string, tone: 'success' | 'error' | 'info') => void;
}

export function CommentsPanel({
  open,
  documentId,
  role,
  currentUserId,
  onClose,
  onCountChanged,
  onNotify,
}: CommentsPanelProps) {
  const [comments, setComments] = useState<DocumentComment[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showResolved, setShowResolved] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const canComment = role === 'owner' || role === 'editor' || role === 'commenter';

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setError(null);
    setConfirmDeleteId(null);

    api
      .getComments(documentId)
      .then((list) => {
        if (!active) return;
        setComments(list);
        onCountChanged(list.filter((c) => !c.resolved).length);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load comments.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, documentId, onCountChanged]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || !canComment) return;

    setSubmitting(true);
    setError(null);
    try {
      const created = await api.addComment(documentId, trimmed);
      setComments((prev) => {
        const next = [...prev, created];
        onCountChanged(next.filter((c) => !c.resolved).length);
        return next;
      });
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post comment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleResolve = async (comment: DocumentComment) => {
    setBusyId(comment.id);
    setError(null);
    try {
      const updated = await api.updateComment(documentId, comment.id, {
        resolved: !comment.resolved,
      });
      setComments((prev) => {
        const next = prev.map((c) => (c.id === comment.id ? updated : c));
        onCountChanged(next.filter((c) => !c.resolved).length);
        return next;
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update comment.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (comment: DocumentComment) => {
    setBusyId(comment.id);
    setError(null);
    try {
      await api.deleteComment(documentId, comment.id);
      setComments((prev) => {
        const next = prev.filter((c) => c.id !== comment.id);
        onCountChanged(next.filter((c) => !c.resolved).length);
        return next;
      });
      setConfirmDeleteId(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete comment.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openComments = comments.filter((c) => !c.resolved);
  const resolvedComments = comments.filter((c) => c.resolved);
  const visible = showResolved ? resolvedComments : openComments;

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 24 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          aria-label="Document comments"
          className="no-print fixed inset-y-0 right-0 z-30 flex w-full max-w-[360px] flex-col border-l border-[#dadce0] bg-white shadow-[-12px_0_32px_-20px_rgba(32,33,36,0.18)] lg:top-[120px]"
        >
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between border-b border-[#e8eaed] px-4 py-3.5">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-[#5f6368]" aria-hidden="true" />
              <h2 className="text-[14px] font-semibold text-[#202124]">Comments</h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close comments panel"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#5f6368] transition-colors hover:bg-[#f1f3f4] hover:text-[#202124]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Segmented filter */}
          <div className="shrink-0 border-b border-[#e8eaed] px-4 py-2.5">
            <div className="inline-flex w-full rounded-lg bg-[#f1f3f4] p-1">
              <button
                type="button"
                onClick={() => setShowResolved(false)}
                className={`flex-1 rounded-md py-1.5 text-[12.5px] font-medium transition-colors tabular-nums ${
                  !showResolved
                    ? 'bg-white text-[#202124] shadow-sm'
                    : 'text-[#5f6368] hover:text-[#202124]'
                }`}
              >
                Open ({openComments.length})
              </button>
              <button
                type="button"
                onClick={() => setShowResolved(true)}
                className={`flex-1 rounded-md py-1.5 text-[12.5px] font-medium transition-colors tabular-nums ${
                  showResolved
                    ? 'bg-white text-[#202124] shadow-sm'
                    : 'text-[#5f6368] hover:text-[#202124]'
                }`}
              >
                Resolved ({resolvedComments.length})
              </button>
            </div>
          </div>

          {/* Comments list */}
          <div className="subtle-scroll flex-1 overflow-y-auto px-4 py-3">
            {error && (
              <div
                role="alert"
                className="mb-3 flex items-start gap-2 rounded-lg border border-[#f5c2c0] bg-[#fce8e6] px-3 py-2 text-[12.5px] text-[#a50e0e]"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {loading ? (
              <div className="space-y-3 py-2" aria-busy="true">
                {[0, 1].map((i) => (
                  <div key={i} className="animate-pulse rounded-xl border border-[#e8eaed] p-3.5">
                    <div className="flex items-center gap-2">
                      <div className="h-6 w-6 rounded-full bg-[#f1f3f4]" />
                      <div className="h-3 w-20 rounded bg-[#f1f3f4]" />
                    </div>
                    <div className="mt-3 h-3 w-full rounded bg-[#f1f3f4]" />
                    <div className="mt-1.5 h-3 w-3/4 rounded bg-[#f1f3f4]" />
                  </div>
                ))}
              </div>
            ) : visible.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-[13.5px] font-medium text-[#202124]">
                  {showResolved ? 'No resolved comments' : 'No open comments yet'}
                </p>
                <p className="mt-1 text-[12.5px] text-[#5f6368]">
                  {showResolved
                    ? 'Resolved discussion notes appear here.'
                    : canComment
                      ? 'Leave feedback or suggestions for collaborators below.'
                      : 'Only commenters, editors, and owners can post comments.'}
                </p>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {visible.map((comment) => {
                  const isBusy = busyId === comment.id;
                  const canResolve =
                    role === 'owner' || role === 'editor' || comment.authorId === currentUserId;
                  const canDelete = role === 'owner' || comment.authorId === currentUserId;
                  const confirming = confirmDeleteId === comment.id;

                  return (
                    <li
                      key={comment.id}
                      className="rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <Avatar name={comment.author.name} src={comment.author.avatarUrl} size="xs" />
                          <span className="truncate text-[13px] font-medium text-[#202124]">
                            {comment.author.name}
                          </span>
                          <span className="shrink-0 text-[11.5px] text-[#5f6368] tabular-nums">
                            {formatRelativeTime(comment.createdAt)}
                          </span>
                        </div>
                      </div>

                      <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed text-[#3c4043]">
                        {comment.body}
                      </p>

                      {(canResolve || canDelete) && (
                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#e8eaed] pt-2">
                          {canResolve ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleToggleResolve(comment)}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium text-[#5f6368] transition-colors hover:bg-white hover:text-[#202124] disabled:opacity-50"
                            >
                              {comment.resolved ? (
                                <>
                                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                  <span>Reopen</span>
                                </>
                              ) : (
                                <>
                                  <Check className="h-3 w-3" aria-hidden="true" />
                                  <span>Resolve</span>
                                </>
                              )}
                            </button>
                          ) : (
                            <span />
                          )}

                          {canDelete && (
                            confirming ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="rounded-md px-2 py-1 text-[11.5px] font-medium text-[#5f6368] hover:bg-white"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleDelete(comment)}
                                  className="rounded-md bg-[#c5221f] px-2 py-1 text-[11.5px] font-medium text-white hover:bg-[#a50e0e]"
                                >
                                  Delete
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmDeleteId(comment.id)}
                                aria-label="Delete comment"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#5f6368] transition-colors hover:bg-[#fce8e6] hover:text-[#c5221f] disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Composer */}
          <div className="shrink-0 border-t border-[#e8eaed] bg-white p-3.5">
            {canComment ? (
              <form onSubmit={handleAdd} className="space-y-2">
                <label htmlFor="comment-composer" className="sr-only">
                  Add a comment
                </label>
                <textarea
                  id="comment-composer"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                      e.preventDefault();
                      void handleAdd(e);
                    }
                  }}
                  rows={2}
                  maxLength={2000}
                  placeholder="Write a comment or suggestion…"
                  className="w-full resize-none rounded-lg border border-[#dadce0] bg-[#f8f9fa] px-3 py-2 text-[13px] text-[#202124] placeholder:text-[#70757a] focus:border-[#1a73e8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1a73e8]/15"
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] text-[#5f6368]">Ctrl/⌘ + Enter to post</span>
                  <button
                    type="submit"
                    disabled={submitting || !draft.trim()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1a73e8] px-3 text-[12.5px] font-medium text-white transition-colors hover:bg-[#1557b0] disabled:opacity-50"
                  >
                    {submitting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>Post</span>
                  </button>
                </div>
              </form>
            ) : (
              <p className="text-[12.5px] leading-snug text-[#5f6368]">
                Viewers have read-only access. Ask the owner to upgrade your role to Commenter or Editor to join the discussion.
              </p>
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
