import React from 'react';
import { cn } from '../../../utils/cn';

export const getInitials = (name: string): string =>
  name
    .replace(/\(.*?\)/g, '')
    .trim()
    .split(/\s+/)
    .map((word) => word[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase() || '?';

// Full class strings so Tailwind picks them up
const AVATAR_GRADIENTS = [
  'from-brand-400 to-brand-700',
  'from-sky-400 to-blue-600',
  'from-emerald-400 to-teal-600',
  'from-amber-400 to-orange-500',
  'from-rose-400 to-pink-600',
  'from-fuchsia-400 to-purple-600',
  'from-cyan-400 to-sky-600',
];

/** Same person → same colour, every time. */
export const avatarGradient = (seed: string) => {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length];
};

export interface ChatAvatarProps {
  name: string;
  isOnline?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZES = {
  sm: 'w-7 h-7 text-[10px]',
  md: 'w-11 h-11 text-[13px]',
  lg: 'w-12 h-12 text-[14px]',
};

export const ChatAvatar: React.FC<ChatAvatarProps> = ({ name, isOnline, size = 'md', className }) => (
  <span
    className={cn(
      'relative rounded-full bg-linear-to-br text-white flex items-center justify-center font-bold shrink-0 shadow-xs',
      avatarGradient(name),
      SIZES[size],
      className
    )}
  >
    {getInitials(name)}
    {isOnline !== undefined && size !== 'sm' && (
      <span
        className={cn(
          'absolute -right-0.5 -bottom-0.5 w-3.5 h-3.5 rounded-full border-[2.5px] border-white',
          isOnline ? 'bg-[#1E8E5A] animate-soft-pulse' : 'bg-subtle'
        )}
        aria-label={isOnline ? 'Online' : 'Offline'}
      />
    )}
  </span>
);

/** Small role label colours, keyed by lower-case role */
export const ROLE_CHIP: Record<string, string> = {
  admin: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
  manager: 'bg-sky-50 text-sky-700 ring-sky-100',
  agent: 'bg-amber-50 text-amber-700 ring-amber-100',
  customer: 'bg-brand-50 text-brand-700 ring-brand-100',
};

export const RoleChip: React.FC<{ role: string; label?: string }> = ({ role, label }) => (
  <span
    className={cn(
      'inline-flex items-center rounded-md px-1.5 py-px text-[10px] font-bold uppercase tracking-wide ring-1 ring-inset shrink-0',
      ROLE_CHIP[role.toLowerCase()] ?? ROLE_CHIP.agent
    )}
  >
    {label ?? role}
  </span>
);
