import { useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  FileText,
  MoreVertical,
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
    return doc.shareCount > 0 ? `Owner · ${doc.shareCount} shared` : 'Owner';
  }
  if (doc.role === 'editor') return 'Editor';
  if (doc.role === 'commenter') return 'Commenter';
  return 'Viewer';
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
    <div ref={menuRef} className="relative flex shrink-0 items-center gap-0.5">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleStar(doc);
        }}
        aria-label={doc.isStarred ? `Unstar ${doc.title}` : `Star ${doc.title}`}
        title={doc.isStarred ? 'Remove star' : 'Star document'}
        className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
          doc.isStarred
            ? 'text-[#b06000] hover:bg-[#f1f3f4]'
            : 'text-[#5f6368] hover:bg-[#f1f3f4] hover:text-[#202124]'
        }`}
      >
        <Star className={`h-4 w-4 ${doc.isStarred ? 'fill-[#fbbc04] text-[#b06000]' : ''}`} />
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
        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#5f6368] transition-colors hover:bg-[#f1f3f4] hover:text-[#202124]"
      >
        <MoreVertical className="h-4 w-4" />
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
            className="absolute right-0 top-full z-30 mt-1 w-44 rounded-lg border border-[#dadce0] bg-white p-1 shadow-[0_8px_24px_-4px_rgba(32,33,36,0.16)]"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onOpen(doc.id);
              }}
              className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] text-[#202124] transition-colors hover:bg-[#f1f3f4]"
            >
              <FileText className="h-3.5 w-3.5 text-[#5f6368]" aria-hidden="true" />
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
                className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] text-[#202124] transition-colors hover:bg-[#f1f3f4]"
              >
                <Pencil className="h-3.5 w-3.5 text-[#5f6368]" aria-hidden="true" />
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
                className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] text-[#202124] transition-colors hover:bg-[#f1f3f4]"
              >
                <Share2 className="h-3.5 w-3.5 text-[#5f6368]" aria-hidden="true" />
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
              className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] text-[#202124] transition-colors hover:bg-[#f1f3f4]"
            >
              <Star className="h-3.5 w-3.5 text-[#5f6368]" aria-hidden="true" />
              <span>{doc.isStarred ? 'Unstar' : 'Star'}</span>
            </button>

            {canDelete && (
              <>
                <div className="my-1 border-t border-[#e8eaed]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onRequestDelete(doc);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] text-[#c5221f] transition-colors hover:bg-[#fce8e6]"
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
        className="group flex h-full cursor-pointer flex-col overflow-hidden rounded-lg border border-[#dadce0] bg-white transition-colors duration-150 hover:border-[#1a73e8]"
      >
        {/* Crisp miniature page preview (real document excerpt, Google Docs style) */}
        <div className="h-[108px] overflow-hidden border-b border-[#e8eaed] bg-[#f8f9fa] px-4 pt-3">
          <div className="h-full rounded-t-sm border-x border-t border-[#e8eaed] bg-white px-3.5 pt-3">
            <p className="truncate text-[11px] font-semibold text-[#202124]">
              {doc.title}
            </p>
            <p className="mt-1.5 line-clamp-3 text-[10.5px] leading-[1.55] text-[#5f6368]">
              {doc.previewText}
            </p>
          </div>
        </div>

        {/* Metadata footer */}
        <div className="flex items-start justify-between gap-2 px-3.5 py-3">
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-[13.5px] font-medium text-[#202124] transition-colors group-hover:text-[#1a73e8]">
              {doc.title}
            </h3>
            <div className="mt-1 flex min-w-0 items-center gap-1.5 text-[12px] text-[#5f6368]">
              <FileText className="h-3.5 w-3.5 shrink-0 text-[#1a73e8]" aria-hidden="true" />
              <span className="truncate">
                {getRoleLabel(doc)}
                {doc.wordCount > 0 ? ` · ${formatReadingTime(doc.wordCount)}` : ''}
                {` · ${formatRelativeTime(doc.updatedAt)}`}
              </span>
            </div>
          </div>
          {actionsMenu}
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
      className="group grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5 transition-colors duration-150 hover:bg-[#f1f3f4]/75 sm:grid-cols-[minmax(0,2.3fr)_minmax(120px,1fr)_minmax(120px,0.85fr)_minmax(88px,0.6fr)_auto] sm:px-5"
    >
      <div className="flex min-w-0 items-center gap-3">
        <FileText className="h-4.5 w-4.5 shrink-0 text-[#1a73e8]" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13.5px] font-medium text-[#202124] transition-colors group-hover:text-[#1a73e8]">
            {doc.title}
          </p>
          <p className="mt-0.5 truncate text-[12px] text-[#5f6368] sm:hidden">
            {doc.owner.name} · {getRoleLabel(doc)} · {formatRelativeTime(doc.updatedAt)}
          </p>
        </div>
      </div>

      <div className="hidden min-w-0 items-center gap-2 sm:flex">
        <Avatar name={doc.owner.name} src={doc.owner.avatarUrl} size="xs" />
        <span className="truncate text-[13px] text-[#5f6368]">{doc.owner.name}</span>
      </div>

      <div className="hidden truncate text-[12.5px] text-[#5f6368] sm:block">
        {getRoleLabel(doc)}
      </div>

      <div className="hidden text-right text-[12.5px] text-[#5f6368] tabular-nums sm:block">
        {formatRelativeTime(doc.updatedAt)}
      </div>

      {actionsMenu}
    </div>
  );
}
