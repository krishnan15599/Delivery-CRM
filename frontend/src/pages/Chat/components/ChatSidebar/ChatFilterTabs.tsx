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
      className="flex gap-1.5 overflow-x-auto -mx-1 px-1 pb-0.5 [scrollbar-width:none]"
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
            className={`inline-flex items-center gap-1.5 h-8 rounded-full px-3.5 text-[12px] font-semibold whitespace-nowrap transition-all duration-200 cursor-pointer active:scale-95 ${
              isActive
                ? 'bg-brand-600 text-white shadow-[0_4px_12px_-4px_rgb(110_79_224/0.6)]'
                : 'bg-canvas text-muted hover:text-ink hover:bg-line/70'
            }`}
          >
            {tab.label}
            {tab.count !== undefined && tab.count > 0 && (
              <span
                className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center ${
                  isActive ? 'bg-white/25 text-white' : 'bg-brand-600 text-white'
                }`}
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
