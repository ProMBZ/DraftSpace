import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, FileText, Loader2, Upload, X } from 'lucide-react';
import type { DocumentDetail } from '../types/domain.ts';
import { MAX_IMPORT_BYTES } from '../types/domain.ts';
import { validateImportFileMeta } from '../lib/validation.ts';
import { api } from '../lib/api.ts';

interface ImportDialogProps {
  open: boolean;
  onClose: () => void;
  onImported: (doc: DocumentDetail) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ImportDialog({ open, onClose, onImported }: ImportDialogProps) {
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setDragging(false);
    setUploading(false);
    setSelectedName(null);
    setError(null);

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !uploading) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, uploading, onClose]);

  const processFile = async (file: File) => {
    setError(null);
    setSelectedName(`${file.name} (${formatBytes(file.size)})`);

    const validationError = validateImportFileMeta(file.name, file.type, file.size);
    if (validationError) {
      setError(validationError);
      return;
    }

    setUploading(true);
    try {
      const content = await file.text();
      if (!content.trim()) {
        setError('The selected file contains no readable text.');
        setUploading(false);
        return;
      }

      const created = await api.importDocument({
        filename: file.name,
        mimeType: file.type,
        size: file.size,
        content,
      });

      onImported(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to import this file.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (uploading) return;
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-dialog-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => !uploading && onClose()}
            className="absolute inset-0 bg-[#202124]/30 backdrop-blur-[1px]"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-lg rounded-2xl border border-[#dadce0] bg-white p-6 shadow-[0_24px_48px_-16px_rgba(32,33,36,0.18)]"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="import-dialog-title"
                  className="text-[17px] font-semibold tracking-tight text-[#202124]"
                >
                  Import document
                </h2>
                <p className="mt-0.5 text-[13px] text-[#5f6368]">
                  Convert a Markdown or plain text file directly into an editable draft.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={uploading}
                aria-label="Close import dialog"
                className="-mr-1 -mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#5f6368] transition-colors hover:bg-[#f1f3f4] hover:text-[#202124] disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Drop zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (!uploading) setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              onClick={() => !uploading && fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && !uploading) {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              role="button"
              tabIndex={0}
              aria-label="Upload a .txt or .md file"
              className={`mt-5 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-6 py-10 text-center transition-colors ${
                dragging
                  ? 'border-[#1a73e8] bg-[#e8f0fe]/60'
                  : 'border-[#dadce0] bg-[#f8f9fa] hover:border-[#80868b] hover:bg-[#f1f3f4]'
              } ${uploading ? 'pointer-events-none opacity-75' : ''}`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,text/plain,text/markdown"
                onChange={handleFileChange}
                className="sr-only"
              />

              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#dadce0] bg-white text-[#1a73e8] shadow-[0_1px_2px_rgba(32,33,36,0.04)]">
                {uploading ? (
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="h-5 w-5" aria-hidden="true" />
                )}
              </div>

              <p className="mt-4 text-[14px] font-medium text-[#202124]">
                {uploading
                  ? 'Converting and saving document…'
                  : 'Drop your file here, or click to browse'}
              </p>

              <p className="mt-1.5 text-[12.5px] text-[#5f6368]">
                Supported formats: .md (Markdown) and .txt (Plain text) · Max {formatBytes(MAX_IMPORT_BYTES)}
              </p>

              {selectedName && !error && !uploading && (
                <p className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#5f6368]">
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{selectedName}</span>
                </p>
              )}
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-lg border border-[#f5c2c0] bg-[#fce8e6] px-3.5 py-2.5 text-[13px] text-[#a50e0e]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <p className="mt-4 text-[12px] leading-relaxed text-[#5f6368]">
              Markdown headings, paragraphs, bold, italic, bulleted lists, numbered lists, and code blocks are preserved automatically.
            </p>

            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={uploading}
                className="inline-flex h-9 items-center justify-center rounded-lg border border-[#dadce0] bg-white px-4 text-[13px] font-medium text-[#202124] transition-colors hover:bg-[#f1f3f4] disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
