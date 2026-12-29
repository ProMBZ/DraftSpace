import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Loader2, X } from 'lucide-react';
import type { DocumentSummary } from '../types/domain.ts';

interface RenameDialogProps {
  doc: DocumentSummary | null;
  busy: boolean;
  onSave: (doc: DocumentSummary, nextTitle: string) => Promise<string | null>;
  onClose: () => void;
}

export function RenameDialog({ doc, busy, onSave, onClose }: RenameDialogProps) {
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!doc) return;
    setValue(doc.title);
    setError(null);
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', handleKey);
    };
  }, [doc, busy, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doc) return;
    const trimmed = value.trim();
    if (!trimmed) {
      setError('Document title cannot be empty.');
      return;
    }
    if (trimmed.length > 160) {
      setError('Document title must be 160 characters or fewer.');
      return;
    }
    const serverError = await onSave(doc, trimmed);
    if (serverError) {
      setError(serverError);
    }
  };

  return (
    <AnimatePresence>
      {doc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rename-dialog-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => !busy && onClose()}
            className="absolute inset-0 bg-[#202124]/30 backdrop-blur-[1px]"
          />

          <motion.form
            onSubmit={handleSubmit}
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-md rounded-2xl border border-[#dadce0] bg-white p-6 shadow-[0_24px_48px_-16px_rgba(32,33,36,0.18)]"
          >
            <div className="flex items-start justify-between gap-4">
              <h2 id="rename-dialog-title" className="text-[17px] font-semibold tracking-tight text-[#202124]">
                Rename document
              </h2>
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                aria-label="Close dialog"
                className="-mr-1 -mt-1 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#5f6368] hover:bg-[#f1f3f4] hover:text-[#202124] disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4">
              <label htmlFor="rename-input" className="block text-[13px] font-medium text-[#5f6368]">
                Title
              </label>
              <input
                ref={inputRef}
                id="rename-input"
                type="text"
                value={value}
                onChange={(e) => {
                  setValue(e.target.value);
                  if (error) setError(null);
                }}
                maxLength={160}
                placeholder="Untitled Document"
                className="mt-1.5 h-10 w-full rounded-lg border border-[#dadce0] bg-white px-3 text-[14px] text-[#202124] transition-colors focus:border-[#1a73e8] focus:outline-none focus:ring-2 focus:ring-[#1a73e8]/15"
              />
              {error && (
                <p role="alert" className="mt-2 text-[12.5px] text-[#c5221f]">
                  {error}
                </p>
              )}
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-[#dadce0] bg-white px-4 text-[13px] font-medium text-[#202124] transition-colors hover:bg-[#f1f3f4] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#1a73e8] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#1557b0] disabled:opacity-60"
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>Save title</span>
              </button>
            </div>
          </motion.form>
        </div>
      )}
    </AnimatePresence>
  );
}
