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

// Solid avatar fills from the design palette (dark initials on top). Full class strings so Tailwind picks them up.
const AVATAR_FILLS = [
  'bg-[#C8F05A]',
  'bg-[#7CC4FF]',
  'bg-[#B9A5FF]',
  'bg-[#FFB570]',
  'bg-[#7EE0C3]',
  'bg-[#FF8F8F]',
];

/** Same person → same colour, every time. */
export const avatarFill = (seed: string) => {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return AVATAR_FILLS[Math.abs(hash) % AVATAR_FILLS.length];
};

export interface ChatAvatarProps {
  name: string;
  isOnline?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZES = {
  sm: 'w-7 h-7 text-[10px]',
  md: 'w-[40px] h-[40px] text-[13px]',
  lg: 'w-[42px] h-[42px] text-[14px]',
};

export const ChatAvatar: React.FC<ChatAvatarProps> = ({ name, isOnline, size = 'md', className }) => (
  <span
    className={cn(
      'relative rounded-full text-on-brand flex items-center justify-center font-semibold shrink-0',
      avatarFill(name),
      SIZES[size],
      className
    )}
  >
    {getInitials(name)}
    {isOnline && size !== 'sm' && (
      <span className="absolute right-0 bottom-0 w-[11px] h-[11px] rounded-full bg-lime border-2 border-surface animate-pop">
        <span className="sr-only">Online</span>
      </span>
    )}
  </span>
);

/** Human label for a participant type */
export const ROLE_LABEL: Record<string, string> = {
  admin: 'Admin',
  manager: 'Manager',
  agent: 'Delivery agent',
  customer: 'Customer',
};

/** Small role label colours, keyed by lower-case role */
export const ROLE_CHIP: Record<string, string> = {
  admin: 'bg-[rgb(167_139_250/0.16)] text-violet-ink',
  manager: 'bg-[rgb(90_180_255/0.14)] text-info-ink',
  agent: 'bg-[rgb(200_240_90/0.12)] text-lime',
  customer: 'bg-[rgb(255_159_67/0.15)] text-warn-ink',
};

/** Text colour for the one-line role tag under a name in the chat list */
export const ROLE_TAG_TEXT: Record<string, string> = {
  admin: 'text-violet-ink',
  manager: 'text-info-ink',
  agent: 'text-lime',
  customer: 'text-warn-ink',
};

export const RoleChip: React.FC<{ role: string; label?: string }> = ({ role, label }) => (
  <span
    className={cn(
      'inline-flex items-center rounded-full px-2 py-px text-[11px] font-medium shrink-0',
      ROLE_CHIP[role.toLowerCase()] ?? ROLE_CHIP.agent
    )}
  >
    {label ?? role}
  </span>
);
