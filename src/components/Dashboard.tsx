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
    heading: 'All documents',
    subtitle: 'Create, organize, and share drafts with your team.',
  },
  mine: {
    heading: 'My documents',
    subtitle: 'Drafts you own and manage permissions for.',
  },
  shared: {
    heading: 'Shared with me',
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
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-[178px] overflow-hidden rounded-lg border border-[#dadce0] bg-white"
          >
            <div className="h-[108px] border-b border-[#e8eaed] bg-[#f8f9fa] px-4 pt-3">
              <div className="h-full rounded-t-sm border-x border-t border-[#e8eaed] bg-white p-3.5">
                <div className="h-2.5 w-2/3 rounded bg-[#e8eaed]" />
                <div className="mt-2.5 h-2 w-full rounded bg-[#f1f3f4]" />
                <div className="mt-1.5 h-2 w-5/6 rounded bg-[#f1f3f4]" />
              </div>
            </div>
            <div className="space-y-2 px-3.5 py-3">
              <div className="h-3.5 w-3/4 rounded bg-[#e8eaed]" />
              <div className="h-2.5 w-1/2 rounded bg-[#f1f3f4]" />
            </div>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-lg border border-[#dadce0] bg-white">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="flex h-12 items-center justify-between border-b border-[#e8eaed] px-5 last:border-b-0"
          >
            <div className="h-3.5 w-1/3 rounded bg-[#e8eaed]" />
            <div className="hidden h-3 w-20 rounded bg-[#f1f3f4] sm:block" />
            <div className="hidden h-3 w-16 rounded bg-[#f1f3f4] sm:block" />
            <div className="h-3 w-14 rounded bg-[#e8eaed]" />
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
    else if (activeFilter === 'starred')
      scoped = sortDocuments(
        searchedAll.filter((d) => d.isStarred),
        sortOption
      );
    else scoped = sortDocuments(searchedAll, sortOption);

    return {
      recentDocs: byRecency.slice(0, 4),
      myDocs: mine,
      sharedDocs: shared,
      filteredDocs: scoped,
    };
  }, [documents, normalizedQuery, sortOption, activeFilter]);

  const meta = FILTER_META[activeFilter];
  const isDefaultOverview = activeFilter === 'all' && !normalizedQuery;

  const renderTableSection = (title: string, list: DocumentSummary[]) => (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between px-0.5">
        <h2 className="text-[14px] font-medium text-[#202124]">{title}</h2>
        <span className="text-[12px] text-[#5f6368] tabular-nums">
          {list.length} {list.length === 1 ? 'document' : 'documents'}
        </span>
      </div>

      {viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
        <div className="overflow-hidden rounded-lg border border-[#dadce0] bg-white">
          <div className="hidden grid-cols-[minmax(0,2.3fr)_minmax(120px,1fr)_minmax(120px,0.85fr)_minmax(88px,0.6fr)_72px] items-center gap-3 border-b border-[#e8eaed] bg-[#f8f9fa] px-5 py-2.5 text-[12px] font-medium text-[#5f6368] sm:grid">
            <span>Name</span>
            <span>Owner</span>
            <span>Access</span>
            <span className="text-right">Modified</span>
            <span className="sr-only">Actions</span>
          </div>

          <div className="divide-y divide-[#e8eaed]">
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
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#dadce0] bg-white px-6 py-16 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#f1f3f4] text-[#5f6368]">
            <Search className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="mt-4 text-[16px] font-medium text-[#202124]">No matching documents</h3>
          <p className="mt-1.5 max-w-sm text-[13.5px] leading-relaxed text-[#5f6368]">
            No documents matched “{searchQuery}”. Try another title, keyword, or collaborator name.
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="mt-5 inline-flex h-9 items-center justify-center rounded-md border border-[#dadce0] bg-white px-4 text-[13px] font-medium text-[#202124] transition-colors hover:bg-[#f1f3f4]"
          >
            Clear search
          </button>
        </div>
      );
    }

    if (activeFilter === 'shared') {
      return (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#dadce0] bg-white px-6 py-16 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#f1f3f4] text-[#5f6368]">
            <Users className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="mt-4 text-[16px] font-medium text-[#202124]">Nothing shared with you yet</h3>
          <p className="mt-1.5 max-w-sm text-[13.5px] leading-relaxed text-[#5f6368]">
            When another collaborator shares a document with {currentUser.email}, it will appear here.
          </p>
        </div>
      );
    }

    if (activeFilter === 'starred') {
      return (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#dadce0] bg-white px-6 py-16 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#f1f3f4] text-[#5f6368]">
            <Star className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="mt-4 text-[16px] font-medium text-[#202124]">No starred documents</h3>
          <p className="mt-1.5 max-w-sm text-[13.5px] leading-relaxed text-[#5f6368]">
            Star documents you open often to keep them easy to reach here.
          </p>
        </div>
      );
    }

    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#dadce0] bg-white px-6 py-16 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#e8f0fe] text-[#1a73e8]">
          <FileText className="h-5 w-5" aria-hidden="true" />
        </div>
        <h3 className="mt-4 text-[16px] font-medium text-[#202124]">Create your first document</h3>
        <p className="mt-1.5 max-w-sm text-[13.5px] leading-relaxed text-[#5f6368]">
          Start from a blank page or import a Markdown or plain text file.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onCreateDocument}
            disabled={creating}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-[#1a73e8] px-4 text-[13.5px] font-medium text-white transition-colors hover:bg-[#1557b0] disabled:opacity-60"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            <span>New document</span>
          </button>
          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-[#dadce0] bg-white px-4 text-[13.5px] font-medium text-[#202124] transition-colors hover:bg-[#f1f3f4]"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>Import file</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-h-screen min-w-0 flex-1 flex-col bg-[#f8f9fa]">
      {/* Google Docs-style Clean White Top Bar */}
      <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[#e8eaed] bg-white px-4 sm:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#5f6368] transition-colors hover:bg-[#f1f3f4] hover:text-[#202124] lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          {/* Centered Search Bar (Docs Home signature) */}
          <div className="relative w-full max-w-xl">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5f6368]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search documents"
              aria-label="Search documents"
              className="h-10 w-full rounded-full bg-[#f1f3f4] pl-10 pr-20 text-[14px] text-[#202124] placeholder:text-[#5f6368] transition-[background-color,box-shadow] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#dadce0] focus:shadow-[0_1px_3px_rgba(32,33,36,0.16)]"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search query"
                className="absolute right-2.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[#5f6368] hover:bg-[#e8eaed] hover:text-[#202124]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenCommandPalette}
                title="Quick open (Ctrl/Cmd+K)"
                aria-label="Open quick search"
                className="absolute right-2.5 top-1/2 hidden -translate-y-1/2 items-center rounded border border-[#dadce0] bg-white px-1.5 py-0.5 font-[family-name:var(--font-mono)] text-[10.5px] text-[#5f6368] transition-colors hover:border-[#bdc1c6] hover:text-[#202124] md:inline-flex"
              >
                ⌘K
              </button>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md border border-[#dadce0] bg-white px-3 text-[13px] font-medium text-[#202124] whitespace-nowrap transition-colors hover:bg-[#f1f3f4] sm:px-3.5"
          >
            <Upload className="h-3.5 w-3.5 text-[#5f6368]" aria-hidden="true" />
            <span className="hidden sm:inline">Import</span>
          </button>
          <button
            type="button"
            onClick={onCreateDocument}
            disabled={creating}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md bg-[#1a73e8] px-3.5 text-[13px] font-medium text-white whitespace-nowrap transition-colors hover:bg-[#1557b0] disabled:opacity-60 sm:px-4"
          >
            <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{creating ? 'Creating…' : 'New document'}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1160px] flex-1 px-4 py-7 sm:px-8 sm:py-8">
        <motion.div
          key={activeFilter}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-8"
        >
          {/* Heading & Controls Row */}
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#202124] sm:text-[24px]">
                {activeFilter === 'all' ? 'Documents' : meta.heading}
              </h1>
              <p className="mt-1 text-[13.5px] text-[#5f6368]">{meta.subtitle}</p>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <div className="flex items-center gap-1.5">
                <ArrowUpDown className="h-3.5 w-3.5 text-[#5f6368]" aria-hidden="true" />
                <label htmlFor="sort-documents" className="sr-only">
                  Sort documents
                </label>
                <select
                  id="sort-documents"
                  value={sortOption}
                  onChange={(e) => setSortOption(e.target.value as SortOption)}
                  className="h-9 rounded-md border border-[#dadce0] bg-white px-2.5 text-[13px] font-medium text-[#202124] transition-colors hover:border-[#bdc1c6] focus:border-[#1a73e8] focus:outline-none"
                >
                  <option value="updated_desc">Last modified</option>
                  <option value="updated_asc">Oldest modified</option>
                  <option value="title_asc">Title (A–Z)</option>
                  <option value="title_desc">Title (Z–A)</option>
                </select>
              </div>

              <div
                role="group"
                aria-label="Document layout"
                className="inline-flex h-9 items-center gap-0.5 rounded-md border border-[#dadce0] bg-white p-0.5"
              >
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-pressed={viewMode === 'list'}
                  aria-label="List view"
                  title="List view"
                  className={`inline-flex h-7.5 w-7.5 items-center justify-center rounded transition-colors ${
                    viewMode === 'list'
                      ? 'bg-[#e8f0fe] text-[#1a73e8]'
                      : 'text-[#5f6368] hover:text-[#202124]'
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
                  className={`inline-flex h-7.5 w-7.5 items-center justify-center rounded transition-colors ${
                    viewMode === 'grid'
                      ? 'bg-[#e8f0fe] text-[#1a73e8]'
                      : 'text-[#5f6368] hover:text-[#202124]'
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
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#f5c2c0] bg-[#fce8e6] px-4 py-3 text-[13px] text-[#a50e0e]"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex h-8 items-center justify-center rounded-md border border-[#f5c2c0] bg-white px-3 text-[12.5px] font-medium text-[#a50e0e] transition-colors hover:bg-[#fce8e6]"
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
              <div className="space-y-8">
                {/* Recent Documents with miniature sheet previews */}
                <section className="space-y-3">
                  <div className="flex items-baseline justify-between px-0.5">
                    <h2 className="text-[14px] font-medium text-[#202124]">Recent documents</h2>
                    <span className="text-[12px] text-[#5f6368]">Latest activity</span>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
                {myDocs.length > 0 && renderTableSection('My documents', myDocs)}

                {/* Shared With Me */}
                {sharedDocs.length > 0 ? (
                  renderTableSection('Shared with me', sharedDocs)
                ) : (
                  <section className="space-y-2.5">
                    <h2 className="px-0.5 text-[14px] font-medium text-[#202124]">
                      Shared with me
                    </h2>
                    <div className="rounded-lg border border-dashed border-[#dadce0] bg-white px-5 py-6 text-[13.5px] text-[#5f6368]">
                      No documents have been shared with {currentUser.name} yet. Switch accounts or ask a collaborator to share one with{' '}
                      <span className="font-medium text-[#202124]">{currentUser.email}</span>.
                    </div>
                  </section>
                )}
              </div>
            )
          ) : filteredDocs.length === 0 ? (
            renderEmptyState()
          ) : (
            renderTableSection(
              normalizedQuery ? 'Search results' : meta.heading,
              filteredDocs
            )
          )}
        </motion.div>
      </main>
    </div>
  );
}
