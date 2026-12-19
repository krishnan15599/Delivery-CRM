import React from 'react';
import { CheckCheck } from 'lucide-react';
import type { Conversation, SenderRole } from '../../../../types/chat';
import { ChatAvatar, ROLE_LABEL, ROLE_TAG_TEXT } from '../ChatAvatar';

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
  const role = conversation.participantType;

  return (
    <button
      type="button"
      onClick={() => onSelect(conversation.id)}
      aria-current={isActive ? 'true' : undefined}
      className={`flex w-full gap-[12px] text-left px-[16px] py-[14px] border-b border-[#18212C] text-ink transition-colors duration-200 cursor-pointer outline-none focus-visible:bg-raised focus-visible:shadow-[inset_0_0_0_2px_rgb(200_240_90/0.45)] ${
        isActive ? 'bg-[#16202B] shadow-[inset_3px_0_0_#C8F05A]' : 'hover:bg-raised'
      }`}
    >
      <ChatAvatar name={displayName} isOnline={conversation.isOnline} />

      <span className="flex-1 min-w-0 flex flex-col gap-[3px]">
        <span className="flex justify-between items-baseline gap-[8px]">
          <span className="font-semibold truncate">{displayName}</span>
          <span
            className={`font-mono text-[11px] whitespace-nowrap ${hasUnread ? 'text-lime' : 'text-muted'}`}
          >
            {conversation.lastMessageTime || ''}
          </span>
        </span>

        <span className={`text-[11px] truncate ${ROLE_TAG_TEXT[role] ?? 'text-muted'}`}>
          {ROLE_LABEL[role] ?? 'Staff'}
          {conversation.relatedDeliveryTracking && (
            <span className="font-mono text-info-ink"> · {conversation.relatedDeliveryTracking}</span>
          )}
        </span>

        <span className="flex items-center gap-[8px]">
          <span
            className={`flex-1 min-w-0 flex items-center gap-[4px] text-[12px] ${
              hasUnread ? 'text-ink font-medium' : 'text-muted'
            }`}
          >
            {isSentByMe && <CheckCheck className="w-[14px] h-[14px] text-lime shrink-0" aria-label="Sent by you" />}
            <span className="truncate">{conversation.lastMessage || 'Say hello 👋'}</span>
          </span>
          {hasUnread && (
            <span
              key={conversation.unreadCount}
              className="min-w-[18px] h-[18px] px-[4px] rounded-full bg-lime text-on-brand text-[11px] font-semibold flex items-center justify-center shrink-0 animate-pop"
            >
              {conversation.unreadCount}
              <span className="sr-only"> unread</span>
            </span>
          )}
        </span>
      </span>
    </button>
  );
};
