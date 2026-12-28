import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowUpDown,
  FilePlus2,
  FileText,
  LayoutGrid,
  List,
  Menu,
  Search,
  Star,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type { DemoUser, DocumentSummary, SidebarFilter, SortOption } from '../types/domain.ts';
import { DocumentRow } from './DocumentRow.tsx';

interface DashboardProps {
  documents: DocumentSummary[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  activeFilter: SidebarFilter;
  currentUser: DemoUser;
  onOpenDocument: (id: string) => void;
  onCreateDocument: () => void;
  creating: boolean;
  onOpenImport: () => void;
  onOpenCommandPalette: () => void;
  onToggleStar: (doc: DocumentSummary) => void;
  onRequestRename: (doc: DocumentSummary) => void;
  onRequestShare: (doc: DocumentSummary) => void;
  onRequestDelete: (doc: DocumentSummary) => void;
  onOpenMobileMenu: () => void;
}

const FILTER_META: Record<SidebarFilter, { heading: string; subtitle: string }> = {
  all: {
    heading: 'Your workspace for better ideas',
    subtitle: 'Create, organize, and share drafts with your team.',
  },
  mine: {
    heading: 'My Documents',
    subtitle: 'Drafts you own and manage sharing permissions for.',
  },
  shared: {
    heading: 'Shared With Me',
    subtitle: 'Documents collaborators have shared with your account.',
  },
  starred: {
    heading: 'Starred',
    subtitle: 'Quick access to documents you keep close at hand.',
  },
};

function sortDocuments(list: DocumentSummary[], sort: SortOption): DocumentSummary[] {
  const copy = [...list];
  copy.sort((a, b) => {
    switch (sort) {
      case 'updated_asc':
        return new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
      case 'title_asc':
        return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
      case 'title_desc':
        return b.title.localeCompare(a.title, undefined, { sensitivity: 'base' });
      case 'updated_desc':
      default:
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    }
  });
  return copy;
}

function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading documents" className="space-y-8">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="h-[146px] animate-pulse rounded-xl border border-[#e4e4df] bg-white p-5"
          >
            <div className="h-4 w-2/3 rounded bg-[#efefec]" />
            <div className="mt-3 h-3 w-full rounded bg-[#f3f3f0]" />
            <div className="mt-2 h-3 w-4/5 rounded bg-[#f3f3f0]" />
            <div className="mt-8 flex items-center justify-between border-t border-[#f0f0eb] pt-3">
              <div className="h-3 w-24 rounded bg-[#efefec]" />
              <div className="h-3 w-12 rounded bg-[#efefec]" />
            </div>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-[#e4e4df] bg-white">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="flex h-[54px] animate-pulse items-center justify-between border-b border-[#f0f0eb] px-5 last:border-b-0"
          >
            <div className="h-4 w-1/3 rounded bg-[#efefec]" />
            <div className="hidden h-3 w-20 rounded bg-[#f3f3f0] sm:block" />
            <div className="hidden h-3 w-16 rounded bg-[#f3f3f0] sm:block" />
            <div className="h-3 w-14 rounded bg-[#efefec]" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function Dashboard({
  documents,
  loading,
  error,
  onRetry,
  activeFilter,
  currentUser,
  onOpenDocument,
  onCreateDocument,
  creating,
  onOpenImport,
  onOpenCommandPalette,
  onToggleStar,
  onRequestRename,
  onRequestShare,
  onRequestDelete,
  onOpenMobileMenu,
}: DashboardProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOption, setSortOption] = useState<SortOption>('updated_desc');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchesSearch = (doc: DocumentSummary) => {
    if (!normalizedQuery) return true;
    return (
      doc.title.toLowerCase().includes(normalizedQuery) ||
      doc.owner.name.toLowerCase().includes(normalizedQuery) ||
      doc.previewText.toLowerCase().includes(normalizedQuery)
    );
  };

  const { recentDocs, myDocs, sharedDocs, filteredDocs } = useMemo(() => {
    const byRecency = sortDocuments(documents, 'updated_desc');
    const searchedAll = byRecency.filter(matchesSearch);

    const mine = sortDocuments(
      searchedAll.filter((d) => d.role === 'owner'),
      sortOption
    );
    const shared = sortDocuments(
      searchedAll.filter((d) => d.role !== 'owner'),
      sortOption
    );

    let scoped = searchedAll;
    if (activeFilter === 'mine') scoped = mine;
    else if (activeFilter === 'shared') scoped = shared;
    else if (activeFilter === 'starred') scoped = sortDocuments(searchedAll.filter((d) => d.isStarred), sortOption);
    else scoped = sortDocuments(searchedAll, sortOption);

    return {
      recentDocs: byRecency.slice(0, 3),
      myDocs: mine,
      sharedDocs: shared,
      filteredDocs: scoped,
    };
  }, [documents, normalizedQuery, sortOption, activeFilter]);

  const meta = FILTER_META[activeFilter];
  const isDefaultOverview = activeFilter === 'all' && !normalizedQuery;

  const renderTableSection = (title: string, list: DocumentSummary[]) => (
    <section className="space-y-2.5">
      <div className="flex items-baseline justify-between px-0.5">
        <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#171717]">{title}</h2>
        <span className="text-[12px] text-[#767670] tabular-nums">
          {list.length} {list.length === 1 ? 'document' : 'documents'}
        </span>
      </div>

      {viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((doc) => (
            <DocumentRow
              key={doc.id}
              doc={doc}
              variant="card"
              onOpen={onOpenDocument}
              onToggleStar={onToggleStar}
              onRequestRename={onRequestRename}
              onRequestShare={onRequestShare}
              onRequestDelete={onRequestDelete}
            />
          ))}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#e4e4df] bg-white">
          <div className="hidden grid-cols-[minmax(0,2.2fr)_minmax(110px,1fr)_minmax(120px,0.9fr)_minmax(80px,0.6fr)_68px] items-center gap-3 border-b border-[#ecece7] bg-[#fafaf8] px-5 py-2.5 text-[12px] font-medium text-[#767670] sm:grid">
            <span>Title</span>
            <span>Owner</span>
            <span>Access</span>
            <span className="text-right">Modified</span>
            <span className="sr-only">Actions</span>
          </div>

          <div className="divide-y divide-[#f0f0eb]">
            {list.map((doc) => (
              <DocumentRow
                key={doc.id}
                doc={doc}
                variant="row"
                onOpen={onOpenDocument}
                onToggleStar={onToggleStar}
                onRequestRename={onRequestRename}
                onRequestShare={onRequestShare}
                onRequestDelete={onRequestDelete}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  );

  const renderEmptyState = () => {
    if (normalizedQuery) {
      return (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#d4d4ce] bg-white px-6 py-16 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#f3f3f0] text-[#52524e]">
            <Search className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="mt-4 text-[16px] font-semibold text-[#171717]">No matching documents</h3>
          <p className="mt-1.5 max-w-sm text-[13.5px] leading-relaxed text-[#6b6b65]">
            No documents matched “{searchQuery}”. Try another title, keyword, or collaborator name.
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="mt-5 inline-flex h-10 items-center justify-center rounded-lg border border-[#e4e4df] bg-white px-4 text-[13px] font-medium text-[#171717] transition-colors hover:bg-[#f3f3f0]"
          >
            Clear search
          </button>
        </div>
      );
    }

    if (activeFilter === 'shared') {
      return (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#d4d4ce] bg-white px-6 py-16 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#f3f3f0] text-[#52524e]">
            <Users className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="mt-4 text-[16px] font-semibold text-[#171717]">Nothing shared with you yet</h3>
          <p className="mt-1.5 max-w-sm text-[13.5px] leading-relaxed text-[#6b6b65]">
            When another team member shares a document with {currentUser.email}, it will appear here automatically.
          </p>
        </div>
      );
    }

    if (activeFilter === 'starred') {
      return (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#d4d4ce] bg-white px-6 py-16 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#f3f3f0] text-[#52524e]">
            <Star className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="mt-4 text-[16px] font-semibold text-[#171717]">No starred documents</h3>
          <p className="mt-1.5 max-w-sm text-[13.5px] leading-relaxed text-[#6b6b65]">
            Star documents you open often to keep them easy to reach from the sidebar.
          </p>
        </div>
      );
    }

    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#d4d4ce] bg-white px-6 py-16 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#eef2ff] text-[#3730a3]">
          <FileText className="h-5 w-5" aria-hidden="true" />
        </div>
        <h3 className="mt-4 text-[16px] font-semibold text-[#171717]">Create your first document</h3>
        <p className="mt-1.5 max-w-sm text-[13.5px] leading-relaxed text-[#6b6b65]">
          Start from a blank canvas or import an existing Markdown or plain text file to get moving.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onCreateDocument}
            disabled={creating}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#3730a3] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#312e81] disabled:opacity-60"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            <span>New Document</span>
          </button>
          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#e4e4df] bg-white px-4 text-[13px] font-medium text-[#171717] transition-colors hover:bg-[#f3f3f0]"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>Import File</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-h-screen min-w-0 flex-1 flex-col">
      {/* Compact Top Bar */}
      <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[#e4e4df] bg-[#f7f7f5]/95 px-4 backdrop-blur-sm sm:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#52524e] transition-colors hover:bg-[#efefec] hover:text-[#171717] lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="truncate text-[13px] font-medium text-[#52524e]">
            Draftspace <span className="mx-1.5 text-[#a1a19a]" aria-hidden="true">/</span>{' '}
            <span className="text-[#171717]">
              {activeFilter === 'all' ? 'All Documents' : meta.heading}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label="Open quick search"
            title="Quick open (Ctrl/Cmd+K)"
            className="hidden h-9 items-center gap-2 rounded-lg border border-[#e4e4df] bg-white px-3 text-[12.5px] text-[#6b6b65] transition-colors hover:border-[#c9c9c2] hover:text-[#171717] md:inline-flex whitespace-nowrap shrink-0"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Quick open</span>
            <kbd className="ml-1 rounded border border-[#e4e4df] bg-[#f7f7f5] px-1.5 py-0.5 font-[family-name:var(--font-mono)] text-[10.5px] text-[#767670]">
              ⌘K
            </kbd>
          </button>
          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#e4e4df] bg-white px-3 text-[13px] font-medium text-[#171717] transition-colors hover:bg-[#f3f3f0] whitespace-nowrap shrink-0 sm:px-3.5"
          >
            <Upload className="h-3.5 w-3.5 text-[#52524e]" aria-hidden="true" />
            <span className="hidden sm:inline">Import Document</span>
            <span className="sm:hidden">Import</span>
          </button>
          <button
            type="button"
            onClick={onCreateDocument}
            disabled={creating}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#3730a3] px-3.5 text-[13px] font-medium text-white transition-colors hover:bg-[#312e81] disabled:opacity-60 whitespace-nowrap shrink-0 sm:px-4"
          >
            <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{creating ? 'Creating…' : 'New Document'}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1160px] flex-1 px-4 py-8 sm:px-8 sm:py-10">
        <motion.div
          key={activeFilter}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-8"
        >
          {/* Heading + Supporting line */}
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h1 className="text-[clamp(1.5rem,2.4vw,1.95rem)] font-bold tracking-[-0.028em] text-[#171717]">
                {activeFilter === 'all' ? `Welcome back, ${currentUser.name}` : meta.heading}
              </h1>
              <p className="mt-1.5 text-[14.5px] text-[#6b6b65]">
                {meta.subtitle}
              </p>
            </div>
          </div>

          {/* Search & Sort Controls */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-md">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8e8e87]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search documents by title, text, or owner…"
                aria-label="Search documents"
                className="h-10 w-full rounded-lg border border-[#e4e4df] bg-white pl-9 pr-9 text-[13.5px] text-[#171717] placeholder:text-[#8e8e87] transition-colors focus:border-[#3730a3] focus:outline-none focus:ring-2 focus:ring-[#3730a3]/15"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search query"
                  className="absolute right-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-[#767670] hover:bg-[#f3f3f0] hover:text-[#171717]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <div className="flex items-center gap-2">
                <ArrowUpDown className="h-3.5 w-3.5 text-[#767670]" aria-hidden="true" />
                <label htmlFor="sort-documents" className="sr-only">
                  Sort documents
                </label>
                <select
                  id="sort-documents"
                  value={sortOption}
                  onChange={(e) => setSortOption(e.target.value as SortOption)}
                  className="h-10 rounded-lg border border-[#e4e4df] bg-white px-3 text-[13px] font-medium text-[#171717] transition-colors hover:border-[#c9c9c2] focus:border-[#3730a3] focus:outline-none focus:ring-2 focus:ring-[#3730a3]/15"
                >
                  <option value="updated_desc">Last modified (newest)</option>
                  <option value="updated_asc">Last modified (oldest)</option>
                  <option value="title_asc">Title (A–Z)</option>
                  <option value="title_desc">Title (Z–A)</option>
                </select>
              </div>

              <div
                role="group"
                aria-label="Document layout"
                className="inline-flex h-10 items-center gap-0.5 rounded-lg border border-[#e4e4df] bg-white p-1"
              >
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-pressed={viewMode === 'list'}
                  aria-label="List view"
                  title="List view"
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                    viewMode === 'list'
                      ? 'bg-[#f3f3f0] text-[#171717]'
                      : 'text-[#767670] hover:text-[#171717]'
                  }`}
                >
                  <List className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-pressed={viewMode === 'grid'}
                  aria-label="Grid view"
                  title="Grid view"
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                    viewMode === 'grid'
                      ? 'bg-[#f3f3f0] text-[#171717]'
                      : 'text-[#767670] hover:text-[#171717]'
                  }`}
                >
                  <LayoutGrid className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          {/* Error state */}
          {error && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#fecaca] bg-[#fef2f2] px-4 py-3.5 text-[13.5px] text-[#991b1b]"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex h-8 items-center justify-center rounded-lg border border-[#fca5a5] bg-white px-3 text-[12.5px] font-medium text-[#991b1b] transition-colors hover:bg-[#fef2f2]"
              >
                Try again
              </button>
            </div>
          )}

          {/* Body Content */}
          {loading ? (
            <DashboardSkeleton />
          ) : isDefaultOverview ? (
            documents.length === 0 ? (
              renderEmptyState()
            ) : (
              <div className="space-y-9">
                {/* Recent Documents */}
                <section className="space-y-3">
                  <div className="flex items-baseline justify-between px-0.5">
                    <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#171717]">
                      Recent Documents
                    </h2>
                    <span className="text-[12px] text-[#767670]">Latest activity</span>
                  </div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {recentDocs.map((doc) => (
                      <DocumentRow
                        key={doc.id}
                        doc={doc}
                        variant="card"
                        onOpen={onOpenDocument}
                        onToggleStar={onToggleStar}
                        onRequestRename={onRequestRename}
                        onRequestShare={onRequestShare}
                        onRequestDelete={onRequestDelete}
                      />
                    ))}
                  </div>
                </section>

                {/* My Documents */}
                {myDocs.length > 0 && renderTableSection('My Documents', myDocs)}

                {/* Shared With Me */}
                {sharedDocs.length > 0 ? (
                  renderTableSection('Shared With Me', sharedDocs)
                ) : (
                  <section className="space-y-2.5">
                    <h2 className="px-0.5 text-[14px] font-semibold tracking-[-0.01em] text-[#171717]">
                      Shared With Me
                    </h2>
                    <div className="rounded-xl border border-dashed border-[#d4d4ce] bg-white/70 px-5 py-6 text-[13.5px] text-[#6b6b65]">
                      No documents have been shared with {currentUser.name} yet. Switch accounts or ask a collaborator to share one with{' '}
                      <span className="font-medium text-[#171717]">{currentUser.email}</span>.
                    </div>
                  </section>
                )}
              </div>
            )
          ) : filteredDocs.length === 0 ? (
            renderEmptyState()
          ) : (
            renderTableSection(
              normalizedQuery ? 'Search Results' : meta.heading,
              filteredDocs
            )
          )}
        </motion.div>
      </main>
    </div>
  );
}
