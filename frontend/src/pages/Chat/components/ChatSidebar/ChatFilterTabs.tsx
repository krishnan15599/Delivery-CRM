import React from 'react';
import type { ParticipantType, SenderRole } from '../../../../types/chat';

export type ChatFilter = 'all' | 'unread' | ParticipantType;

export interface ChatFilterTabsProps {
  activeFilter: ChatFilter;
  unreadTotal: number;
  currentUserRole?: SenderRole;
  onChangeFilter: (filter: ChatFilter) => void;
}

export const ChatFilterTabs: React.FC<ChatFilterTabsProps> = ({
  activeFilter,
  unreadTotal,
  currentUserRole,
  onChangeFilter,
}) => {
  const tabs: { key: ChatFilter; label: string; count?: number }[] = [
    { key: 'all', label: 'All' },
    { key: 'unread', label: 'Unread', count: unreadTotal },
    { key: 'admin', label: 'Admins' },
    { key: 'manager', label: 'Managers' },
    ...(currentUserRole === 'agent' ? [] : [{ key: 'agent' as ChatFilter, label: 'Agents' }]),
  ];

  return (
    <div
      className="flex gap-[4px] overflow-x-auto [scrollbar-width:none]"
      role="group"
      aria-label="Filter chats"
    >
      {tabs.map((tab) => {
        const isActive = activeFilter === tab.key;
        return (
          <button
            key={tab.key}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChangeFilter(tab.key)}
            className={`flex-1 inline-flex items-center justify-center gap-[6px] min-h-[34px] rounded-lg px-[8px] text-[12px] whitespace-nowrap transition-colors duration-200 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-brand-300 ${
              isActive ? 'bg-hover text-ink font-semibold' : 'text-muted hover:text-ink'
            }`}
          >
            {tab.label}
            {tab.count !== undefined && tab.count > 0 && (
              <span
                key={tab.count}
                className="min-w-[18px] h-[18px] px-[4px] rounded-full bg-lime text-on-brand text-[11px] font-semibold flex items-center justify-center animate-pop"
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
