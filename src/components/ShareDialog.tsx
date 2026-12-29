import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, Loader2, Trash2, UserPlus, X } from 'lucide-react';
import type { DemoUser, DocumentSummary, ShareRecord, ShareRole } from '../types/domain.ts';
import { api } from '../lib/api.ts';
import { Avatar } from './Avatar.tsx';

interface ShareDialogProps {
  doc: DocumentSummary | null;
  currentUser: DemoUser;
  demoUsers: DemoUser[];
  onClose: () => void;
  onSharesChanged: () => void;
  onNotify: (message: string, tone: 'success' | 'error' | 'info') => void;
}

export function ShareDialog({
  doc,
  currentUser,
  demoUsers,
  onClose,
  onSharesChanged,
  onNotify,
}: ShareDialogProps) {
  const [owner, setOwner] = useState<DemoUser | null>(null);
  const [shares, setShares] = useState<ShareRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<ShareRole>('viewer');
  const [submitting, setSubmitting] = useState(false);
  const [mutatingUserId, setMutatingUserId] = useState<string | null>(null);
  const [pendingRevokeUserId, setPendingRevokeUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!doc) return;
    let active = true;
    setLoading(true);
    setError(null);
    setEmail('');
    setRole('viewer');
    setPendingRevokeUserId(null);

    api
      .getShares(doc.id)
      .then((res) => {
        if (!active) return;
        setOwner(res.owner);
        setShares(res.shares);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load sharing settings.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      active = false;
      window.removeEventListener('keydown', handleKey);
    };
  }, [doc, onClose]);

  const sharedUserIds = new Set(shares.map((s) => s.userId));
  const availableDemoUsers = demoUsers.filter(
    (u) => u.id !== currentUser.id && !sharedUserIds.has(u.id)
  );

  const handleShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doc) return;

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setError('Enter the email address of a registered demo user.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const created = await api.addShare(doc.id, normalizedEmail, role);
      setShares((prev) => [...prev, created]);
      setEmail('');
      onSharesChanged();
      onNotify(`Shared with ${created.user.name} as ${created.role}.`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not share document.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateRole = async (share: ShareRecord, nextRole: ShareRole) => {
    if (!doc || share.role === nextRole) return;
    setMutatingUserId(share.userId);
    setError(null);
    try {
      const updated = await api.updateShare(doc.id, share.userId, nextRole);
      setShares((prev) => prev.map((s) => (s.userId === share.userId ? updated : s)));
      onSharesChanged();
      onNotify(`Updated ${share.user.name} to ${nextRole}.`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update collaborator permission.');
    } finally {
      setMutatingUserId(null);
    }
  };

  const handleRevoke = async (share: ShareRecord) => {
    if (!doc) return;
    setMutatingUserId(share.userId);
    setError(null);
    try {
      await api.revokeShare(doc.id, share.userId);
      setShares((prev) => prev.filter((s) => s.userId !== share.userId));
      onSharesChanged();
      onNotify(`Removed ${share.user.name}'s access.`, 'info');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove access.');
    } finally {
      setMutatingUserId(null);
      setPendingRevokeUserId(null);
    }
  };

  return (
    <AnimatePresence>
      {doc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="share-dialog-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#202124]/30 backdrop-blur-[1px]"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-lg rounded-2xl border border-[#dadce0] bg-white p-6 shadow-[0_24px_48px_-16px_rgba(32,33,36,0.18)]"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2
                  id="share-dialog-title"
                  className="text-[17px] font-semibold tracking-tight text-[#202124]"
                >
                  Share document
                </h2>
                <p className="mt-0.5 truncate text-[13px] text-[#5f6368]">{doc.title}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close sharing dialog"
                className="-mr-1 -mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#5f6368] transition-colors hover:bg-[#f1f3f4] hover:text-[#202124]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Invite Form */}
            <form onSubmit={handleShare} className="mt-5 space-y-3">
              <label htmlFor="share-email-input" className="block text-[13px] font-medium text-[#5f6368]">
                Add demo collaborator
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="share-email-input"
                  type="email"
                  list="draftspace-demo-users"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="jordan@draftspace.demo"
                  className="h-10 min-w-0 flex-1 rounded-lg border border-[#dadce0] bg-white px-3 text-[13.5px] text-[#202124] placeholder:text-[#70757a] focus:border-[#1a73e8] focus:outline-none focus:ring-2 focus:ring-[#1a73e8]/15"
                />
                <datalist id="draftspace-demo-users">
                  {availableDemoUsers.map((u) => (
                    <option key={u.id} value={u.email}>
                      {u.name}
                    </option>
                  ))}
                </datalist>

                <div className="flex items-center gap-2">
                  <label htmlFor="share-role-select" className="sr-only">
                    Permission level
                  </label>
                  <select
                    id="share-role-select"
                    value={role}
                    onChange={(e) => setRole(e.target.value as ShareRole)}
                    className="h-10 rounded-lg border border-[#dadce0] bg-white px-3 text-[13px] font-medium text-[#202124] focus:border-[#1a73e8] focus:outline-none focus:ring-2 focus:ring-[#1a73e8]/15"
                  >
                    <option value="viewer">Viewer</option>
                    <option value="commenter">Commenter</option>
                    <option value="editor">Editor</option>
                  </select>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#1a73e8] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#1557b0] disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {submitting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>Share</span>
                  </button>
                </div>
              </div>

              {availableDemoUsers.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[#5f6368]">
                  <span>Available demo accounts:</span>
                  {availableDemoUsers.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        setEmail(u.email);
                        if (error) setError(null);
                      }}
                      className="font-medium text-[#1a73e8] underline-offset-2 hover:underline"
                    >
                      {u.name}
                    </button>
                  ))}
                </div>
              )}

              <p className="text-[11.5px] leading-snug text-[#5f6368]">
                Viewer: read only · Commenter: read &amp; comment · Editor: edit, comment &amp; restore versions
              </p>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-[#f5c2c0] bg-[#fce8e6] px-3 py-2 text-[12.5px] text-[#a50e0e]"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}
            </form>

            {/* People with access */}
            <div className="mt-6 border-t border-[#e8eaed] pt-4">
              <h3 className="text-[12.5px] font-medium text-[#5f6368]">People with access</h3>

              {loading ? (
                <div className="mt-3 space-y-2.5" aria-busy="true">
                  {[0, 1].map((idx) => (
                    <div key={idx} className="flex h-11 animate-pulse items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="h-8 w-8 rounded-full bg-[#f1f3f4]" />
                        <div className="space-y-1.5">
                          <div className="h-3 w-20 rounded bg-[#f1f3f4]" />
                          <div className="h-2.5 w-32 rounded bg-[#f1f3f4]" />
                        </div>
                      </div>
                      <div className="h-3 w-12 rounded bg-[#f1f3f4]" />
                    </div>
                  ))}
                </div>
              ) : (
                <ul className="mt-2 divide-y divide-[#e8eaed]">
                  {/* Owner */}
                  <li className="flex items-center justify-between gap-3 py-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar
                        name={(owner ?? doc.owner).name}
                        src={(owner ?? doc.owner).avatarUrl}
                        size="md"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-medium text-[#202124]">
                          {(owner ?? doc.owner).name}
                          {(owner ?? doc.owner).id === currentUser.id ? ' (you)' : ''}
                        </p>
                        <p className="truncate text-[12px] text-[#5f6368]">
                          {(owner ?? doc.owner).email}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-[12.5px] font-medium text-[#5f6368]">Owner</span>
                  </li>

                  {/* Collaborators */}
                  {shares.map((share) => {
                    const isBusy = mutatingUserId === share.userId;
                    const confirmingRevoke = pendingRevokeUserId === share.userId;
                    return (
                      <li key={share.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Avatar name={share.user.name} src={share.user.avatarUrl} size="md" />
                          <div className="min-w-0">
                            <p className="truncate text-[13.5px] font-medium text-[#202124]">
                              {share.user.name}
                            </p>
                            <p className="truncate text-[12px] text-[#5f6368]">{share.user.email}</p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {confirmingRevoke ? (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setPendingRevokeUserId(null)}
                                className="inline-flex h-8 items-center justify-center rounded-lg border border-[#dadce0] bg-white px-2.5 text-[12px] font-medium text-[#5f6368] transition-colors hover:bg-[#f1f3f4] disabled:opacity-50"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleRevoke(share)}
                                aria-label={`Confirm removing ${share.user.name}'s access`}
                                className="inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-[#c5221f] px-2.5 text-[12px] font-medium text-white transition-colors hover:bg-[#a50e0e] disabled:opacity-60"
                              >
                                {isBusy && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
                                <span>Remove</span>
                              </button>
                            </>
                          ) : (
                            <>
                              <select
                                aria-label={`Permission for ${share.user.name}`}
                                value={share.role}
                                disabled={isBusy}
                                onChange={(e) => void handleUpdateRole(share, e.target.value as ShareRole)}
                                className="h-8 rounded-lg border border-[#dadce0] bg-white px-2 text-[12.5px] font-medium text-[#202124] transition-colors hover:border-[#bdc1c6] focus:border-[#1a73e8] focus:outline-none disabled:opacity-50"
                              >
                                <option value="viewer">Viewer</option>
                                <option value="commenter">Commenter</option>
                                <option value="editor">Editor</option>
                              </select>

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setPendingRevokeUserId(share.userId)}
                                aria-label={`Remove ${share.user.name}'s access`}
                                title="Remove access"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#5f6368] transition-colors hover:bg-[#fce8e6] hover:text-[#c5221f] disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </>
                          )}
                        </div>
                      </li>
                    );
                  })}

                  {shares.length === 0 && (
                    <li className="py-4 text-[13px] text-[#5f6368]">
                      Not shared with anyone yet. Only you can view or edit this document.
                    </li>
                  )}
                </ul>
              )}
            </div>

            <div className="mt-5 flex justify-end border-t border-[#e8eaed] pt-4">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-9 items-center justify-center rounded-lg border border-[#dadce0] bg-white px-4 text-[13px] font-medium text-[#202124] transition-colors hover:bg-[#f1f3f4]"
              >
                Done
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
