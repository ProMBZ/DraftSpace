import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastTone = 'success' | 'error' | 'info';

export interface ToastMessage {
  id: string;
  message: string;
  tone: ToastTone;
}

interface ToastViewportProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

const TONE_STYLES: Record<ToastTone, { icon: typeof CheckCircle2; iconClass: string; borderClass: string }> = {
  success: {
    icon: CheckCircle2,
    iconClass: 'text-[#137333]',
    borderClass: 'border-[#dadce0]',
  },
  error: {
    icon: AlertCircle,
    iconClass: 'text-[#c5221f]',
    borderClass: 'border-[#f5c2c0]',
  },
  info: {
    icon: Info,
    iconClass: 'text-[#1a73e8]',
    borderClass: 'border-[#dadce0]',
  },
};

export function ToastViewport({ toasts, onDismiss }: ToastViewportProps) {
  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2 sm:right-6 sm:bottom-6"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const config = TONE_STYLES[toast.tone];
          const Icon = config.icon;
          return (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              role={toast.tone === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border bg-white px-3.5 py-3 shadow-[0_10px_28px_-12px_rgba(32,33,36,0.18)] ${config.borderClass}`}
            >
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${config.iconClass}`} aria-hidden="true" />
              <p className="min-w-0 flex-1 text-[13px] leading-snug text-[#202124]">{toast.message}</p>
              <button
                type="button"
                onClick={() => onDismiss(toast.id)}
                aria-label="Dismiss notification"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#5f6368] transition-colors hover:bg-[#f1f3f4] hover:text-[#202124]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
