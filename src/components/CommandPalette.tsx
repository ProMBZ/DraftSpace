import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  FilePlus2,
  FileText,
  FolderOpen,
  Search,
  Star,
  Upload,
  Users,
} from 'lucide-react';
import type { DemoUser, DocumentSummary, SidebarFilter } from '../types/domain.ts';
import { formatRelativeTime } from '../lib/contentUtils.ts';
import { Avatar } from './Avatar.tsx';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  documents: DocumentSummary[];
  currentUser: DemoUser;
  demoUsers: DemoUser[];
  onOpenDocument: (id: string) => void;
  onCreateDocument: () => void;
  onOpenImport: () => void;
  onSelectFilter: (filter: SidebarFilter) => void;
  onSwitchUser: (email: string) => void;
}

interface PaletteItem {
  id: string;
  section: string;
  label: string;
  sublabel?: string;
  icon: React.ReactNode;
  action: () => void;
}

export function CommandPalette({
  open,
  onClose,
  documents,
  currentUser,
  demoUsers,
  onOpenDocument,
  onCreateDocument,
  onOpenImport,
  onSelectFilter,
  onSwitchUser,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIndex(0);
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();

    const quickActions: PaletteItem[] = [
      {
        id: 'action_new',
        section: 'Actions',
        label: 'New Document',
        sublabel: 'Create a blank draft',
        icon: <FilePlus2 className="h-4 w-4 text-[#1a73e8]" aria-hidden="true" />,
        action: () => {
          onClose();
          onCreateDocument();
        },
      },
      {
        id: 'action_import',
        section: 'Actions',
        label: 'Import Document',
        sublabel: 'Upload .md or .txt file',
        icon: <Upload className="h-4 w-4 text-[#5f6368]" aria-hidden="true" />,
        action: () => {
          onClose();
          onOpenImport();
        },
      },
    ];

    const navActions: PaletteItem[] = [
      {
        id: 'nav_all',
        section: 'Go to',
        label: 'All Documents',
        icon: <FileText className="h-4 w-4 text-[#5f6368]" aria-hidden="true" />,
        action: () => {
          onClose();
          onSelectFilter('all');
        },
      },
      {
        id: 'nav_mine',
        section: 'Go to',
        label: 'My Documents',
        icon: <FolderOpen className="h-4 w-4 text-[#5f6368]" aria-hidden="true" />,
        action: () => {
          onClose();
          onSelectFilter('mine');
        },
      },
      {
        id: 'nav_shared',
        section: 'Go to',
        label: 'Shared With Me',
        icon: <Users className="h-4 w-4 text-[#5f6368]" aria-hidden="true" />,
        action: () => {
          onClose();
          onSelectFilter('shared');
        },
      },
      {
        id: 'nav_starred',
        section: 'Go to',
        label: 'Starred',
        icon: <Star className="h-4 w-4 text-[#5f6368]" aria-hidden="true" />,
        action: () => {
          onClose();
          onSelectFilter('starred');
        },
      },
    ];

    const docItems: PaletteItem[] = documents.slice(0, q ? 20 : 6).map((doc) => ({
      id: `doc_${doc.id}`,
      section: 'Documents',
      label: doc.title,
      sublabel: `${doc.owner.name} · ${formatRelativeTime(doc.updatedAt)}`,
      icon: <FileText className="h-4 w-4 text-[#5f6368]" aria-hidden="true" />,
      action: () => {
        onClose();
        onOpenDocument(doc.id);
      },
    }));

    const accountItems: PaletteItem[] = demoUsers
      .filter((u) => u.id !== currentUser.id)
      .map((u) => ({
        id: `user_${u.id}`,
        section: 'Switch demo account',
        label: `Switch to ${u.name}`,
        sublabel: u.email,
        icon: <Avatar name={u.name} src={u.avatarUrl} size="xs" />,
        action: () => {
          onClose();
          onSwitchUser(u.email);
        },
      }));

    const combined = [...quickActions, ...docItems, ...navActions, ...accountItems];
    if (!q) return combined;

    return combined.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.sublabel?.toLowerCase().includes(q) ?? false) ||
        item.section.toLowerCase().includes(q)
    );
  }, [
    query,
    documents,
    currentUser.id,
    demoUsers,
    onClose,
    onCreateDocument,
    onOpenImport,
    onSelectFilter,
    onOpenDocument,
    onSwitchUser,
  ]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
      } else if (e.key === 'Enter' && items[selectedIndex]) {
        e.preventDefault();
        items[selectedIndex].action();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, items, selectedIndex, onClose]);

  const sections = useMemo(() => {
    const map = new Map<string, Array<{ item: PaletteItem; flatIndex: number }>>();
    items.forEach((item, flatIndex) => {
      const group = map.get(item.section) ?? [];
      group.push({ item, flatIndex });
      map.set(item.section, group);
    });
    return Array.from(map.entries());
  }, [items]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]"
          role="dialog"
          aria-modal="true"
          aria-label="Quick open command palette"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#202124]/30 backdrop-blur-[1px]"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-[#dadce0] bg-white shadow-[0_28px_60px_-20px_rgba(32,33,36,0.24)]"
          >
            {/* Search Input */}
            <div className="flex items-center gap-3 border-b border-[#e8eaed] px-4 py-3">
              <Search className="h-4.5 w-4.5 shrink-0 text-[#5f6368]" aria-hidden="true" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to a document, action, or demo account…"
                className="min-w-0 flex-1 bg-transparent text-[14.5px] text-[#202124] placeholder:text-[#70757a] focus:outline-none"
              />
              <kbd className="hidden rounded-md border border-[#dadce0] bg-[#f8f9fa] px-1.5 py-0.5 font-[family-name:var(--font-mono)] text-[11px] text-[#5f6368] sm:inline-block">
                Esc
              </kbd>
            </div>

            {/* Results */}
            <div className="subtle-scroll max-h-[52vh] overflow-y-auto p-2">
              {sections.length === 0 ? (
                <div className="px-4 py-10 text-center text-[13.5px] text-[#5f6368]">
                  No commands or documents matched “{query}”.
                </div>
              ) : (
                sections.map(([sectionTitle, entries]) => (
                  <div key={sectionTitle} className="mb-2 last:mb-0">
                    <p className="px-2.5 pb-1 pt-1.5 text-[11.5px] font-medium text-[#5f6368]">
                      {sectionTitle}
                    </p>
                    <ul role="listbox">
                      {entries.map(({ item, flatIndex }) => {
                        const active = flatIndex === selectedIndex;
                        return (
                          <li key={item.id} role="option" aria-selected={active}>
                            <button
                              type="button"
                              onMouseEnter={() => setSelectedIndex(flatIndex)}
                              onClick={item.action}
                              className={`flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2.5 text-left transition-colors ${
                                active ? 'bg-[#e8f0fe] text-[#202124]' : 'text-[#202124] hover:bg-[#f1f3f4]'
                              }`}
                            >
                              <span className="flex min-w-0 items-center gap-2.5">
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center">
                                  {item.icon}
                                </span>
                                <span className="min-w-0">
                                  <span className="block truncate text-[13.5px] font-medium leading-tight">
                                    {item.label}
                                  </span>
                                  {item.sublabel && (
                                    <span className="mt-0.5 block truncate text-[12px] text-[#5f6368] leading-tight">
                                      {item.sublabel}
                                    </span>
                                  )}
                                </span>
                              </span>
                              {active && (
                                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#1a73e8]" aria-hidden="true" />
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))
              )}
            </div>

            {/* Subtle footer hints */}
            <div className="flex items-center justify-between border-t border-[#e8eaed] bg-[#f8f9fa] px-4 py-2 text-[11.5px] text-[#5f6368]">
              <span>Use ↑ ↓ to navigate · Enter to select</span>
              <span className="font-[family-name:var(--font-mono)]">Ctrl/⌘ + K</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
