import { useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  FileText,
  MoreHorizontal,
  Pencil,
  Share2,
  Star,
  Trash2,
} from 'lucide-react';
import type { DocumentSummary } from '../types/domain.ts';
import { formatReadingTime, formatRelativeTime } from '../lib/contentUtils.ts';
import { Avatar } from './Avatar.tsx';

interface DocumentRowProps {
  doc: DocumentSummary;
  variant: 'card' | 'row';
  onOpen: (id: string) => void;
  onToggleStar: (doc: DocumentSummary) => void;
  onRequestRename: (doc: DocumentSummary) => void;
  onRequestShare: (doc: DocumentSummary) => void;
  onRequestDelete: (doc: DocumentSummary) => void;
}

function getRoleLabel(doc: DocumentSummary): string {
  if (doc.role === 'owner') {
    return doc.shareCount > 0 ? `Owned · Shared (${doc.shareCount})` : 'Owned';
  }
  if (doc.role === 'editor') return 'Shared · Editor';
  if (doc.role === 'commenter') return 'Shared · Commenter';
  return 'Shared · Viewer';
}

export function DocumentRow({
  doc,
  variant,
  onOpen,
  onToggleStar,
  onRequestRename,
  onRequestShare,
  onRequestDelete,
}: DocumentRowProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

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

  const canRename = doc.role === 'owner' || doc.role === 'editor';
  const canShare = doc.role === 'owner';
  const canDelete = doc.role === 'owner';

  const actionsMenu = (
    <div ref={menuRef} className="relative flex items-center gap-0.5 shrink-0">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleStar(doc);
        }}
        aria-label={doc.isStarred ? `Unstar ${doc.title}` : `Star ${doc.title}`}
        title={doc.isStarred ? 'Remove star' : 'Star document'}
        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
          doc.isStarred
            ? 'text-[#b45309] hover:bg-[#f3f3f0]'
            : 'text-[#8e8e87] hover:bg-[#f3f3f0] hover:text-[#171717]'
        }`}
      >
        <Star className={`h-4 w-4 ${doc.isStarred ? 'fill-[#d97706] text-[#d97706]' : ''}`} />
      </button>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setMenuOpen((prev) => !prev);
        }}
        aria-label={`More actions for ${doc.title}`}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#767670] transition-colors hover:bg-[#f3f3f0] hover:text-[#171717]"
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 4 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            role="menu"
            onClick={(e) => e.stopPropagation()}
            className="absolute right-0 top-full z-30 mt-1 w-44 rounded-xl border border-[#e4e4df] bg-white p-1 shadow-[0_14px_30px_-10px_rgba(23,23,23,0.18)]"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onOpen(doc.id);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] text-[#171717] transition-colors hover:bg-[#f3f3f0]"
            >
              <FileText className="h-3.5 w-3.5 text-[#767670]" aria-hidden="true" />
              <span>Open</span>
            </button>

            {canRename && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onRequestRename(doc);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] text-[#171717] transition-colors hover:bg-[#f3f3f0]"
              >
                <Pencil className="h-3.5 w-3.5 text-[#767670]" aria-hidden="true" />
                <span>Rename</span>
              </button>
            )}

            {canShare && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onRequestShare(doc);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] text-[#171717] transition-colors hover:bg-[#f3f3f0]"
              >
                <Share2 className="h-3.5 w-3.5 text-[#767670]" aria-hidden="true" />
                <span>Share</span>
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onToggleStar(doc);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] text-[#171717] transition-colors hover:bg-[#f3f3f0]"
            >
              <Star className="h-3.5 w-3.5 text-[#767670]" aria-hidden="true" />
              <span>{doc.isStarred ? 'Unstar' : 'Star'}</span>
            </button>

            {canDelete && (
              <>
                <div className="my-1 border-t border-[#ecece7]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onRequestDelete(doc);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] text-[#b91c1c] transition-colors hover:bg-[#fef2f2]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Delete</span>
                </button>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  if (variant === 'card') {
    return (
      <article
        onClick={() => onOpen(doc.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpen(doc.id);
          }
        }}
        role="button"
        tabIndex={0}
        className="group flex h-full cursor-pointer flex-col justify-between rounded-xl border border-[#e4e4df] bg-white p-5 transition-[transform,border-color,box-shadow] duration-150 hover:-translate-y-0.5 hover:border-[#c9c9c2] hover:shadow-[0_10px_24px_-16px_rgba(23,23,23,0.18)]"
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <h3 className="min-w-0 flex-1 truncate text-[15px] font-semibold tracking-[-0.01em] text-[#171717] group-hover:text-[#3730a3] transition-colors">
              {doc.title}
            </h3>
            {actionsMenu}
          </div>

          <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-[#6b6b65]">
            {doc.previewText}
          </p>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 pt-3 border-t border-[#f0f0eb] text-[12px] text-[#767670]">
          <div className="flex min-w-0 items-center gap-2">
            <Avatar name={doc.owner.name} src={doc.owner.avatarUrl} size="xs" />
            <span className="truncate font-medium text-[#52524e]">{doc.owner.name}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{getRoleLabel(doc)}</span>
          </div>
          <span className="shrink-0 tabular-nums">
            {doc.wordCount > 0 ? `${formatReadingTime(doc.wordCount)} · ` : ''}
            {formatRelativeTime(doc.updatedAt)}
          </span>
        </div>
      </article>
    );
  }

  return (
    <div
      onClick={() => onOpen(doc.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(doc.id);
        }
      }}
      role="button"
      tabIndex={0}
      className="group grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3.5 transition-colors duration-150 hover:bg-[#fafaf8] sm:grid-cols-[minmax(0,2.2fr)_minmax(110px,1fr)_minmax(120px,0.9fr)_minmax(80px,0.6fr)_auto] sm:px-5"
    >
      <div className="flex min-w-0 items-center gap-3">
        <FileText className="h-4 w-4 shrink-0 text-[#767670] group-hover:text-[#3730a3] transition-colors" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-medium text-[#171717] group-hover:text-[#3730a3] transition-colors">
            {doc.title}
          </p>
          <p className="mt-0.5 truncate text-[12px] text-[#767670] sm:hidden">
            {doc.owner.name} · {getRoleLabel(doc)} · {formatRelativeTime(doc.updatedAt)}
          </p>
        </div>
      </div>

      <div className="hidden min-w-0 items-center gap-2 sm:flex">
        <Avatar name={doc.owner.name} src={doc.owner.avatarUrl} size="xs" />
        <span className="truncate text-[13px] text-[#52524e]">{doc.owner.name}</span>
      </div>

      <div className="hidden truncate text-[12.5px] text-[#6b6b65] sm:block">
        {getRoleLabel(doc)}
      </div>

      <div className="hidden text-right text-[12.5px] text-[#767670] tabular-nums sm:block">
        {formatRelativeTime(doc.updatedAt)}
      </div>

      {actionsMenu}
    </div>
  );
}
