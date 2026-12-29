import { useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronsUpDown,
  FileText,
  FolderOpen,
  PanelLeftClose,
  PanelLeftOpen,
  Star,
  Users,
  X,
} from 'lucide-react';
import type { DemoUser, SidebarFilter } from '../types/domain.ts';
import { Avatar } from './Avatar.tsx';

interface SidebarProps {
  activeFilter: SidebarFilter;
  onSelectFilter: (filter: SidebarFilter) => void;
  counts: {
    all: number;
    mine: number;
    shared: number;
    starred: number;
  };
  currentUser: DemoUser;
  demoUsers: DemoUser[];
  onSwitchUser: (email: string) => void;
  switchingUser: boolean;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: SidebarFilter;
  label: string;
  icon: typeof FileText;
}> = [
  { id: 'all', label: 'All documents', icon: FileText },
  { id: 'mine', label: 'My documents', icon: FolderOpen },
  { id: 'shared', label: 'Shared with me', icon: Users },
  { id: 'starred', label: 'Starred', icon: Star },
];

export function DraftspaceMark({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect width="32" height="32" rx="7" fill="#1a73e8" />
      <path
        d="M9.5 7.5h8.25l4.75 4.75V23.5a1.25 1.25 0 0 1-1.25 1.25H9.5A1.25 1.25 0 0 1 8.25 23.5V8.75A1.25 1.25 0 0 1 9.5 7.5Z"
        fill="#ffffff"
      />
      <path d="M17.75 7.5v3.75a1 1 0 0 0 1 1h3.75" fill="#d2e3fc" />
      <path
        d="M11.75 16h8.5M11.75 19.5h8.5M11.75 22.5h5"
        stroke="#1a73e8"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function SidebarContent({
  activeFilter,
  onSelectFilter,
  counts,
  currentUser,
  demoUsers,
  onSwitchUser,
  switchingUser,
  collapsed,
  onToggleCollapse,
  isMobile,
  onCloseMobile,
}: SidebarProps & { isMobile: boolean }) {
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!switcherOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(event.target as Node)) {
        setSwitcherOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSwitcherOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [switcherOpen]);

  const showLabels = isMobile || !collapsed;

  return (
    <div className="flex h-full flex-col border-r border-[#e8eaed] bg-[#f8f9fa]">
      {/* Brand Header */}
      <div
        className={`flex h-16 shrink-0 items-center ${
          showLabels ? 'justify-between px-4' : 'justify-center px-2'
        }`}
      >
        {showLabels ? (
          <button
            type="button"
            onClick={() => {
              onSelectFilter('all');
              if (isMobile) onCloseMobile();
            }}
            className="flex shrink-0 items-center gap-2.5 rounded-lg py-1 pr-2 text-left whitespace-nowrap transition-opacity hover:opacity-85"
          >
            <DraftspaceMark className="h-7 w-7 shrink-0" />
            <span className="font-[family-name:var(--font-display)] text-[17px] font-semibold tracking-[-0.018em] text-[#202124]">
              Draftspace
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Expand sidebar"
            aria-label="Expand sidebar"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#5f6368] transition-colors hover:bg-[#e8eaed] hover:text-[#202124]"
          >
            <PanelLeftOpen className="h-4.5 w-4.5" />
          </button>
        )}

        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#5f6368] transition-colors hover:bg-[#e8eaed] hover:text-[#202124]"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          showLabels && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#5f6368] transition-colors hover:bg-[#e8eaed] hover:text-[#202124]"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )
        )}
      </div>

      {/* Navigation */}
      <nav aria-label="Workspace navigation" className="flex-1 overflow-y-auto px-2.5 pt-2">
        <ul className="space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeFilter === item.id;
            const count = counts[item.id];
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => {
                    onSelectFilter(item.id);
                    if (isMobile) onCloseMobile();
                  }}
                  title={!showLabels ? item.label : undefined}
                  aria-current={active ? 'page' : undefined}
                  className={`group flex w-full items-center rounded-lg whitespace-nowrap transition-colors duration-150 ${
                    showLabels ? 'h-10 justify-between px-3 text-[13.5px]' : 'h-10 justify-center px-0'
                  } ${
                    active
                      ? 'bg-[#e8f0fe] font-medium text-[#174ea6]'
                      : 'text-[#3c4043] hover:bg-[#e8eaed]/75 hover:text-[#202124]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-[#1a73e8]' : 'text-[#5f6368] group-hover:text-[#202124]'
                      }`}
                      aria-hidden="true"
                    />
                    {showLabels && <span className="truncate">{item.label}</span>}
                  </span>
                  {showLabels && (
                    <span
                      className={`ml-2 text-[12px] tabular-nums ${
                        active ? 'font-medium text-[#174ea6]' : 'text-[#5f6368]'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Account Switcher (Demo Auth) */}
      <div ref={switcherRef} className="relative shrink-0 border-t border-[#e8eaed] p-2.5">
        <AnimatePresence>
          {switcherOpen && (
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4, scale: 0.98 }}
              transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
              role="menu"
              aria-label="Switch demo account"
              className={`absolute bottom-full mb-2 rounded-xl border border-[#dadce0] bg-white p-1.5 shadow-[0_8px_24px_-4px_rgba(32,33,36,0.16)] ${
                showLabels ? 'left-2.5 right-2.5' : 'left-2.5 w-60'
              }`}
            >
              <div className="mb-1 border-b border-[#e8eaed] px-2.5 pt-1.5 pb-2">
                <p className="text-[12px] font-semibold text-[#202124]">Switch account</p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-[#5f6368]">
                  Demo accounts for testing sharing permissions.
                </p>
              </div>
              {demoUsers.map((account) => {
                const isSelected = account.id === currentUser.id;
                return (
                  <button
                    key={account.id}
                    type="button"
                    role="menuitem"
                    disabled={switchingUser}
                    onClick={() => {
                      setSwitcherOpen(false);
                      if (!isSelected) {
                        onSwitchUser(account.email);
                      }
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                      isSelected ? 'bg-[#e8f0fe] text-[#174ea6]' : 'text-[#202124] hover:bg-[#f1f3f4]'
                    }`}
                  >
                    <Avatar name={account.name} src={account.avatarUrl} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium leading-tight">{account.name}</p>
                      <p className="truncate text-[11.5px] leading-tight text-[#5f6368]">
                        {account.email}
                      </p>
                    </div>
                    {isSelected && (
                      <Check className="h-4 w-4 shrink-0 text-[#1a73e8]" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>

        <button
          type="button"
          onClick={() => setSwitcherOpen((open) => !open)}
          aria-expanded={switcherOpen}
          aria-haspopup="menu"
          disabled={switchingUser}
          title={!showLabels ? `${currentUser.name} (${currentUser.email})` : undefined}
          className={`flex w-full items-center rounded-lg transition-colors duration-150 hover:bg-[#e8eaed]/75 ${
            showLabels ? 'gap-2.5 px-2.5 py-2 text-left' : 'justify-center py-2'
          }`}
        >
          <Avatar name={currentUser.name} src={currentUser.avatarUrl} size="md" />
          {showLabels && (
            <>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium leading-tight text-[#202124]">
                  {currentUser.name}
                </p>
                <p className="truncate text-[11.5px] leading-tight text-[#5f6368]">
                  Demo account
                </p>
              </div>
              <ChevronsUpDown className="h-4 w-4 shrink-0 text-[#5f6368]" aria-hidden="true" />
            </>
          )}
        </button>
      </div>
    </div>
  );
}

export function Sidebar(props: SidebarProps) {
  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside
        className={`hidden shrink-0 transition-[width] duration-200 ease-out lg:block ${
          props.collapsed ? 'w-[68px]' : 'w-[248px]'
        }`}
      >
        <div className="sticky top-0 h-screen">
          <SidebarContent {...props} isMobile={false} />
        </div>
      </aside>

      {/* Mobile / Tablet Slide-over Drawer */}
      <AnimatePresence>
        {props.mobileOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={props.onCloseMobile}
              className="absolute inset-0 bg-[#202124]/30 backdrop-blur-[1px]"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 h-full w-[272px] max-w-[85vw] shadow-xl"
            >
              <SidebarContent {...props} isMobile={true} />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
