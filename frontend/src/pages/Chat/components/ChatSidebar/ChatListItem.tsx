import React from 'react';
import { CheckCheck } from 'lucide-react';
import type { Conversation, SenderRole } from '../../../../types/chat';
import { ChatAvatar, RoleChip } from '../ChatAvatar';

export interface ChatListItemProps {
  conversation: Conversation;
  currentUserRole?: SenderRole;
  isActive: boolean;
  onSelect: (id: string) => void;
}

export const ChatListItem: React.FC<ChatListItemProps> = ({
  conversation,
  currentUserRole,
  isActive,
  onSelect,
}) => {
  const hasUnread = conversation.unreadCount > 0;
  const displayName = conversation.participantName.replace(/\s*\(Agent\)\s*$/i, '').trim();
  const isSentByMe = Boolean(currentUserRole && conversation.lastMessageRole === currentUserRole);

  return (
    <button
      type="button"
      onClick={() => onSelect(conversation.id)}
      aria-current={isActive ? 'true' : undefined}
      className={`group relative grid grid-cols-[auto_1fr_auto] items-center gap-3 w-full text-left px-3 py-3 rounded-2xl transition-all duration-200 cursor-pointer outline-none focus-visible:ring-4 focus-visible:ring-brand-100 ${
        isActive ? 'bg-brand-50 ring-1 ring-brand-100' : 'hover:bg-canvas active:scale-[0.99]'
      }`}
    >
      {isActive && (
        <span aria-hidden="true" className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r-full bg-brand-600" />
      )}

      <ChatAvatar name={displayName} isOnline={conversation.isOnline} />

      <div className="min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className={`text-[14px] truncate ${hasUnread ? 'font-bold text-ink' : 'font-semibold text-ink'}`}>
            {displayName}
          </span>
          <RoleChip role={conversation.participantType} />
        </div>
        <div
          className={`flex items-center gap-1 text-[12.5px] mt-0.5 min-w-0 ${
            hasUnread ? 'text-ink font-medium' : 'text-muted'
          }`}
        >
          {isSentByMe && <CheckCheck className="w-3.5 h-3.5 text-brand-500 shrink-0" aria-label="Sent by you" />}
          <span className="truncate">{conversation.lastMessage || 'Say hello 👋'}</span>
        </div>
      </div>

      <div className="flex flex-col items-end gap-1.5 min-w-[40px] self-start pt-0.5">
        <span className={`text-[11px] whitespace-nowrap ${hasUnread ? 'text-brand-600 font-semibold' : 'text-subtle'}`}>
          {conversation.lastMessageTime || ''}
        </span>
        {hasUnread && (
          <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-brand-600 text-white text-[11px] font-bold flex items-center justify-center shadow-[0_3px_8px_-2px_rgb(110_79_224/0.6)] animate-pop-in">
            {conversation.unreadCount}
          </span>
        )}
      </div>
    </button>
  );
};
