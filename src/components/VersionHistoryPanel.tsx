import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, BookmarkPlus, History, Loader2, RotateCcw, X } from 'lucide-react';
import type {
  DocumentAccessRole,
  DocumentDetail,
  DocumentVersionDetail,
  DocumentVersionSummary,
} from '../types/domain.ts';
import { api } from '../lib/api.ts';
import { extractPlainText, formatRelativeTime } from '../lib/contentUtils.ts';
import { Avatar } from './Avatar.tsx';

interface VersionHistoryPanelProps {
  open: boolean;
  documentId: string;
  role: DocumentAccessRole;
  currentVersion: number;
  onClose: () => void;
  onRestored: (doc: DocumentDetail) => void;
  onNotify: (message: string, tone: 'success' | 'error' | 'info') => void;
}

export function VersionHistoryPanel({
  open,
  documentId,
  role,
  currentVersion,
  onClose,
  onRestored,
  onNotify,
}: VersionHistoryPanelProps) {
  const [versions, setVersions] = useState<DocumentVersionSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<DocumentVersionDetail | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [savingCheckpoint, setSavingCheckpoint] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const canEdit = role === 'owner' || role === 'editor';

  const loadVersions = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await api.getVersions(documentId);
      setVersions(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load version history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setSelected(null);
    void loadVersions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, documentId, currentVersion]);

  const handlePreview = async (summary: DocumentVersionSummary) => {
    setPreviewLoading(true);
    setError(null);
    try {
      const detail = await api.getVersion(documentId, summary.id);
      setSelected(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load snapshot preview.');
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleSaveCheckpoint = async () => {
    setSavingCheckpoint(true);
    setError(null);
    try {
      await api.createCheckpoint(documentId, 'Manual checkpoint');
      await loadVersions();
      onNotify('Saved version checkpoint.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save checkpoint.');
    } finally {
      setSavingCheckpoint(false);
    }
  };

  const handleRestore = async (version: DocumentVersionSummary) => {
    setRestoringId(version.id);
    setError(null);
    try {
      const updated = await api.restoreVersion(documentId, version.id);
      setSelected(null);
      onRestored(updated);
      await loadVersions();
      onNotify(`Restored revision v${version.version}.`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not restore version.');
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 24 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          aria-label="Document version history"
          className="no-print fixed inset-y-0 right-0 z-30 flex w-full max-w-[380px] flex-col border-l border-[#e4e4df] bg-white shadow-[-12px_0_32px_-20px_rgba(23,23,23,0.18)] lg:top-[113px]"
        >
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between border-b border-[#ecece7] px-4 py-3.5">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-[#52524e]" aria-hidden="true" />
              <h2 className="text-[14px] font-semibold text-[#171717]">Version history</h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close version history"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#767670] transition-colors hover:bg-[#f3f3f0] hover:text-[#171717]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {canEdit && (
            <div className="shrink-0 border-b border-[#ecece7] px-4 py-2.5">
              <button
                type="button"
                disabled={savingCheckpoint}
                onClick={() => void handleSaveCheckpoint()}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[#e4e4df] bg-[#fafaf8] px-3 text-[12.5px] font-medium text-[#171717] transition-colors hover:bg-[#f3f3f0] disabled:opacity-60"
              >
                {savingCheckpoint ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <BookmarkPlus className="h-3.5 w-3.5 text-[#3730a3]" aria-hidden="true" />
                )}
                <span>Save checkpoint</span>
              </button>
            </div>
          )}

          {/* Body */}
          <div className="subtle-scroll flex-1 overflow-y-auto px-4 py-3">
            {error && (
              <div
                role="alert"
                className="mb-3 flex items-start gap-2 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-[12.5px] text-[#991b1b]"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {selected && (
              <div className="mb-4 rounded-xl border border-[#c7d2fe] bg-[#eef2ff]/50 p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[12px] font-semibold text-[#3730a3] tabular-nums">
                      Preview · v{selected.version} ({selected.reason})
                    </p>
                    <p className="mt-0.5 truncate text-[13.5px] font-medium text-[#171717]">
                      {selected.title}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    aria-label="Close preview"
                    className="inline-flex h-6 w-6 items-center justify-center rounded text-[#52524e] hover:bg-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <p className="mt-2.5 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg border border-[#e4e4df] bg-white p-2.5 text-[12.5px] leading-relaxed text-[#333330]">
                  {extractPlainText(selected.content) || 'Empty document'}
                </p>

                {canEdit && (
                  <button
                    type="button"
                    disabled={restoringId === selected.id}
                    onClick={() => void handleRestore(selected)}
                    className="mt-3 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-[#3730a3] px-3 text-[12.5px] font-medium text-white transition-colors hover:bg-[#312e81] disabled:opacity-60"
                  >
                    {restoringId === selected.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>Restore this version</span>
                  </button>
                )}
              </div>
            )}

            {loading ? (
              <div className="space-y-2.5" aria-busy="true">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-16 animate-pulse rounded-xl border border-[#ecece7] bg-[#fafaf8]" />
                ))}
              </div>
            ) : versions.length === 0 ? (
              <p className="py-10 text-center text-[13px] text-[#767670]">
                No saved versions yet.
              </p>
            ) : (
              <ul className="space-y-2">
                {versions.map((ver, idx) => {
                  const isSelected = selected?.id === ver.id;
                  return (
                    <li key={ver.id}>
                      <button
                        type="button"
                        disabled={previewLoading}
                        onClick={() => void handlePreview(ver)}
                        className={`w-full rounded-xl border p-3 text-left transition-colors ${
                          isSelected
                            ? 'border-[#3730a3] bg-[#eef2ff]/40'
                            : 'border-[#e4e4df] bg-white hover:border-[#c9c9c2] hover:bg-[#fafaf8]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12.5px] font-semibold text-[#171717] tabular-nums">
                            v{ver.version} · {idx === 0 ? 'Latest' : ver.reason}
                          </span>
                          <span className="shrink-0 text-[11.5px] text-[#767670] tabular-nums">
                            {formatRelativeTime(ver.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-[12.5px] text-[#52524e]">{ver.title}</p>
                        <div className="mt-2 flex items-center gap-2 text-[11.5px] text-[#767670]">
                          <Avatar name={ver.author.name} src={ver.author.avatarUrl} size="xs" />
                          <span>{ver.author.name}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{ver.wordCount} words</span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
