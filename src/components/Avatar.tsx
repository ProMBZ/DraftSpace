import { useState } from 'react';
import { getInitials } from '../lib/contentUtils.ts';

interface AvatarProps {
  name: string;
  src?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-5 w-5 text-[10px]',
  sm: 'h-7 w-7 text-[11px]',
  md: 'h-8 w-8 text-xs',
  lg: 'h-10 w-10 text-sm',
};

const TONE_BY_INITIAL: Record<string, string> = {
  A: 'bg-[#e8f0fe] text-[#1557b0]',
  J: 'bg-[#e6f4ea] text-[#14532d]',
  S: 'bg-[#f1f5f9] text-[#334155]',
};

export function Avatar({ name, src, size = 'sm', className = '' }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const initials = getInitials(name);
  const fallbackTone = TONE_BY_INITIAL[initials[0]] ?? 'bg-[#f1f3f4] text-[#3c4043]';

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={`${name}'s portrait`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${SIZE_CLASSES[size]} shrink-0 rounded-full object-cover object-top ring-1 ring-black/8 ${className}`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${SIZE_CLASSES[size]} ${fallbackTone} inline-flex shrink-0 items-center justify-center rounded-full font-semibold ring-1 ring-black/6 ${className}`}
    >
      {initials}
    </span>
  );
}
