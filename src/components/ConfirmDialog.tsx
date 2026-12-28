import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Loader2, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    cancelBtnRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, busy, onCancel]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
          aria-describedby="confirm-dialog-description"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => !busy && onCancel()}
            className="absolute inset-0 bg-[#171717]/30 backdrop-blur-[1px]"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-md rounded-2xl border border-[#e4e4df] bg-white p-6 shadow-[0_24px_48px_-16px_rgba(23,23,23,0.18)]"
          >
            <div className="flex items-start justify-between gap-4">
              <h2
                id="confirm-dialog-title"
                className="text-[17px] font-semibold tracking-tight text-[#171717]"
              >
                {title}
              </h2>
              <button
                type="button"
                onClick={onCancel}
                disabled={busy}
                aria-label="Close dialog"
                className="-mr-1 -mt-1 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#767670] transition-colors hover:bg-[#f3f3f0] hover:text-[#171717] disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p id="confirm-dialog-description" className="mt-2.5 text-[14px] leading-relaxed text-[#52524e]">
              {description}
            </p>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                ref={cancelBtnRef}
                type="button"
                onClick={onCancel}
                disabled={busy}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-[#e4e4df] bg-white px-4 text-[13px] font-medium text-[#171717] transition-colors hover:bg-[#f3f3f0] disabled:opacity-50"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                onClick={onConfirm}
                disabled={busy}
                className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-[13px] font-medium text-white transition-colors disabled:opacity-60 ${
                  destructive
                    ? 'bg-[#b91c1c] hover:bg-[#991b1b]'
                    : 'bg-[#3730a3] hover:bg-[#312e81]'
                }`}
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>{confirmLabel}</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
