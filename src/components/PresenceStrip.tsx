import type { PresenceEntry } from '../types/domain.ts';
import { Avatar } from './Avatar.tsx';

interface PresenceStripProps {
  entries: PresenceEntry[];
  currentUserId: string;
}

export function PresenceStrip({ entries, currentUserId }: PresenceStripProps) {
  const others = entries.filter((e) => e.userId !== currentUserId);
  const visible = others.slice(0, 3);
  const overflow = Math.max(0, others.length - visible.length);

  if (others.length === 0) {
    return null;
  }

  return (
    <div
      className="hidden items-center gap-2 md:flex"
      aria-label={`${others.length} ${others.length === 1 ? 'collaborator' : 'collaborators'} active`}
    >
      <div className="flex -space-x-2">
        {visible.map((entry) => (
          <div
            key={entry.userId}
            title={`${entry.user.name} · ${entry.mode === 'editing' ? 'Editing' : 'Viewing'} (${entry.role})`}
            className="rounded-full ring-2 ring-white"
          >
            <Avatar name={entry.user.name} src={entry.user.avatarUrl} size="sm" />
          </div>
        ))}
        {overflow > 0 && (
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#f1f3f4] text-[11px] font-semibold text-[#5f6368] ring-2 ring-white tabular-nums">
            +{overflow}
          </span>
        )}
      </div>
      <span className="text-[12px] text-[#5f6368] whitespace-nowrap">
        {others.length === 1
          ? `${others[0].user.name} ${others[0].mode === 'editing' ? 'editing' : 'viewing'}`
          : `${others.length} active`}
      </span>
    </div>
  );
}
