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
  { id: 'all', label: 'All Documents', icon: FileText },
  { id: 'mine', label: 'My Documents', icon: FolderOpen },
  { id: 'shared', label: 'Shared With Me', icon: Users },
  { id: 'starred', label: 'Starred', icon: Star },
];

export function DraftspaceMark({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect width="28" height="28" rx="7" fill="#3730a3" />
      <path
        d="M8.5 7.75h7.25l3.75 3.75v8.75a1 1 0 0 1-1 1h-10a1 1 0 0 1-1-1V8.75a1 1 0 0 1 1-1Z"
        fill="#ffffff"
        fillOpacity="0.96"
      />
      <path d="M15.75 7.75v3.25a.75.75 0 0 0 .75.75h3" stroke="#3730a3" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M10.5 14.25h7M10.5 17.5h4.75" stroke="#3730a3" strokeWidth="1.5" strokeLinecap="round" />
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
    <div className="flex h-full flex-col bg-[#efefec] border-r border-[#e4e4df]">
      {/* Brand Header */}
      <div className={`flex h-16 shrink-0 items-center ${showLabels ? 'justify-between px-4' : 'justify-center px-2'}`}>
        {showLabels ? (
          <button
            type="button"
            onClick={() => {
              onSelectFilter('all');
              if (isMobile) onCloseMobile();
            }}
            className="flex items-center gap-2.5 rounded-lg py-1 pr-2 text-left transition-opacity hover:opacity-85 whitespace-nowrap shrink-0"
          >
            <DraftspaceMark className="h-6 w-6 shrink-0" />
            <span className="font-[family-name:var(--font-display)] text-[16px] font-bold tracking-[-0.02em] text-[#171717]">
              Draftspace
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Expand sidebar"
            aria-label="Expand sidebar"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#52524e] transition-colors hover:bg-[#e4e4df]/70 hover:text-[#171717]"
          >
            <PanelLeftOpen className="h-4.5 w-4.5" />
          </button>
        )}

        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#52524e] transition-colors hover:bg-[#e4e4df]/70 hover:text-[#171717]"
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
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#767670] transition-colors hover:bg-[#e4e4df]/70 hover:text-[#171717]"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )
        )}
      </div>

      {/* Navigation */}
      <nav aria-label="Workspace navigation" className="flex-1 overflow-y-auto px-2.5 pt-2">
        {showLabels && (
          <p className="px-2.5 pb-1.5 text-[12px] font-medium text-[#767670]">
            Workspace
          </p>
        )}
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
                  className={`group flex w-full items-center rounded-lg transition-colors duration-150 whitespace-nowrap ${
                    showLabels ? 'h-10 justify-between px-2.5 text-[13.5px]' : 'h-10 justify-center px-0'
                  } ${
                    active
                      ? 'bg-white font-medium text-[#171717] shadow-[0_1px_2px_rgba(23,23,23,0.06)] ring-1 ring-[#e4e4df]'
                      : 'text-[#52524e] hover:bg-[#e4e4df]/60 hover:text-[#171717]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-[#3730a3]' : 'text-[#767670] group-hover:text-[#52524e]'
                      }`}
                      aria-hidden="true"
                    />
                    {showLabels && <span className="truncate">{item.label}</span>}
                  </span>
                  {showLabels && (
                    <span
                      className={`ml-2 text-[12px] tabular-nums ${
                        active ? 'text-[#52524e]' : 'text-[#767670]'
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
      <div ref={switcherRef} className="relative shrink-0 border-t border-[#e4e4df] p-2.5">
        <AnimatePresence>
          {switcherOpen && (
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4, scale: 0.98 }}
              transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
              role="menu"
              aria-label="Switch demo account"
              className={`absolute bottom-full mb-2 rounded-xl border border-[#e4e4df] bg-white p-1.5 shadow-[0_18px_36px_-12px_rgba(23,23,23,0.18)] ${
                showLabels ? 'left-2.5 right-2.5' : 'left-2.5 w-60'
              }`}
            >
              <div className="px-2.5 pt-1.5 pb-2 border-b border-[#ecece7] mb-1">
                <p className="text-[12px] font-semibold text-[#171717]">Switch demo account</p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-[#767670]">
                  Demo authentication for testing sharing roles locally.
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
                      isSelected ? 'bg-[#eef2ff] text-[#171717]' : 'hover:bg-[#f3f3f0] text-[#171717]'
                    }`}
                  >
                    <Avatar name={account.name} src={account.avatarUrl} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium leading-tight">{account.name}</p>
                      <p className="truncate text-[11.5px] text-[#767670] leading-tight">{account.email}</p>
                    </div>
                    {isSelected && (
                      <Check className="h-4 w-4 shrink-0 text-[#3730a3]" aria-hidden="true" />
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
          className={`flex w-full items-center rounded-xl transition-colors duration-150 hover:bg-[#e4e4df]/70 ${
            showLabels ? 'gap-2.5 px-2 py-2 text-left' : 'justify-center py-2'
          }`}
        >
          <Avatar name={currentUser.name} src={currentUser.avatarUrl} size="md" />
          {showLabels && (
            <>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold leading-tight text-[#171717]">
                  {currentUser.name}
                </p>
                <p className="truncate text-[11.5px] leading-tight text-[#767670]">
                  Demo account · Switch
                </p>
              </div>
              <ChevronsUpDown className="h-4 w-4 shrink-0 text-[#767670]" aria-hidden="true" />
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
          props.collapsed ? 'w-[68px]' : 'w-[252px]'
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
              className="absolute inset-0 bg-[#171717]/30 backdrop-blur-[1px]"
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
