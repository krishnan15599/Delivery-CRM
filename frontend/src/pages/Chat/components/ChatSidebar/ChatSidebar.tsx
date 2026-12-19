import React, { useState } from 'react';
import { ArrowLeft, MessageSquarePlus, Search, Users, X } from 'lucide-react';
import type { Conversation, SenderRole, StaffContact } from '../../../../types/chat';
import { ChatFilterTabs, type ChatFilter } from './ChatFilterTabs';
import { ChatListItem } from './ChatListItem';
import { ChatAvatar, RoleChip } from '../ChatAvatar';

export interface ChatSidebarProps {
  conversations: Conversation[];
  staffContacts: StaffContact[];
  currentUserRole?: SenderRole;
  activeConvId: string;
  searchQuery: string;
  activeFilter: ChatFilter;
  unreadTotal: number;
  isHiddenOnMobile: boolean;
  onSearchChange: (value: string) => void;
  onFilterChange: (filter: ChatFilter) => void;
  onSelectConversation: (id: string) => void;
  onStartDirectChat: (contactId: string) => Promise<void>;
}

export const ChatSidebar: React.FC<ChatSidebarProps> = ({
  conversations,
  staffContacts,
  currentUserRole,
  activeConvId,
  searchQuery,
  activeFilter,
  unreadTotal,
  isHiddenOnMobile,
  onSearchChange,
  onFilterChange,
  onSelectConversation,
  onStartDirectChat,
}) => {
  const [showContacts, setShowContacts] = useState(false);

  const filteredContacts = staffContacts.filter((c) => {
    if (activeFilter !== 'all' && activeFilter !== 'unread') {
      if (c.role.toLowerCase() !== activeFilter) return false;
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return `${c.name} ${c.role}`.toLowerCase().includes(q);
  });

  const handlePickContact = async (contactId: string) => {
    await onStartDirectChat(contactId);
    setShowContacts(false);
  };

  const showQuickContacts = !showContacts && conversations.length === 0 && activeFilter !== 'unread';
  const listingContacts = showContacts || showQuickContacts;

  return (
    <section
      aria-label="Conversations"
      className={`md:border-r border-line flex-col min-h-0 h-full w-full md:w-[320px] 2xl:w-[340px] shrink-0 ${
        isHiddenOnMobile ? 'hidden md:flex' : 'flex'
      }`}
    >
      {/* Search, new chat, filters */}
      <div className="p-[16px] flex flex-col gap-[12px] border-b border-line shrink-0">
        {showContacts && (
          <div className="flex items-center gap-[8px] -mt-[4px] animate-[rise_400ms_cubic-bezier(0.2,0.7,0.2,1)_backwards]">
            <button
              type="button"
              onClick={() => setShowContacts(false)}
              aria-label="Back to chats"
              className="w-[36px] h-[36px] -ml-[6px] rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-hover transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
            >
              <ArrowLeft className="w-[16px] h-[16px]" />
            </button>
            <h2 className="font-head text-[16px] font-semibold text-ink">New chat</h2>
          </div>
        )}

        <div className="flex items-center gap-[8px]">
          <label className="flex-1 min-w-0 flex items-center gap-[8px] h-[40px] px-[12px] bg-panel border border-slate-200 rounded-[10px] text-muted transition-colors focus-within:border-brand-300 focus-within:ring-2 focus-within:ring-brand-100">
            <Search className="w-[15px] h-[15px] shrink-0" aria-hidden="true" />
            <span className="sr-only">{showContacts ? 'Search staff' : 'Search chats'}</span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={showContacts ? 'Search staff by name or role…' : 'Search people or messages…'}
              className="flex-1 min-w-0 bg-transparent border-0 outline-none text-[13px] text-ink placeholder:text-subtle"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="w-[24px] h-[24px] -mr-[4px] rounded-md text-muted hover:text-ink hover:bg-hover flex items-center justify-center cursor-pointer animate-pop"
              >
                <X className="w-[14px] h-[14px]" />
              </button>
            )}
          </label>
          <button
            type="button"
            onClick={() => setShowContacts((v) => !v)}
            aria-label={showContacts ? 'Close new chat' : 'Start new staff chat'}
            title={showContacts ? 'Close' : 'New staff chat'}
            className={`w-[40px] h-[40px] rounded-[10px] flex items-center justify-center shrink-0 cursor-pointer transition-[background-color,border-color,color,transform] duration-300 active:scale-90 outline-none focus-visible:ring-2 focus-visible:ring-brand-300 ${
              showContacts
                ? 'bg-panel border border-slate-200 text-ink hover:bg-hover hover:border-line-strong rotate-90'
                : 'bg-lime text-on-brand hover:bg-brand-800'
            }`}
          >
            {showContacts ? <X className="w-[16px] h-[16px]" /> : <MessageSquarePlus className="w-[16px] h-[16px]" />}
          </button>
        </div>

        <ChatFilterTabs
          activeFilter={activeFilter}
          unreadTotal={unreadTotal}
          currentUserRole={currentUserRole}
          onChangeFilter={onFilterChange}
        />
      </div>

      {/* List */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {listingContacts ? (
          filteredContacts.length > 0 ? (
            <>
              <div className="flex items-center gap-[6px] px-[16px] pt-[14px] pb-[8px] text-[11px] uppercase tracking-[0.08em] text-muted">
                <Users className="w-[14px] h-[14px]" aria-hidden="true" />
                {showQuickContacts ? 'Your team — tap to chat' : 'Your team'}
              </div>
              <div key={`contacts-${activeFilter}`} className="list-stagger flex flex-col">
                {filteredContacts.map((contact) => (
                  <button
                    key={contact.id}
                    type="button"
                    onClick={() => handlePickContact(contact.id)}
                    className="group flex items-center gap-[12px] w-full text-left px-[16px] py-[12px] border-b border-[#18212C] hover:bg-raised transition-colors cursor-pointer outline-none focus-visible:bg-raised focus-visible:shadow-[inset_0_0_0_2px_rgb(200_240_90/0.45)]"
                  >
                    <ChatAvatar name={contact.name} isOnline={contact.isOnline} />
                    <span className="flex-1 min-w-0 flex flex-col gap-[3px]">
                      <span className="flex items-center gap-[8px] min-w-0">
                        <span className="font-semibold text-ink truncate">{contact.name}</span>
                        <RoleChip role={contact.role} />
                      </span>
                      <span className={`text-[12px] ${contact.isOnline ? 'text-lime' : 'text-muted'}`}>
                        {contact.isOnline ? 'Online now' : 'Offline'}
                      </span>
                    </span>
                    <MessageSquarePlus
                      className="w-[16px] h-[16px] text-muted opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-hover:text-lime group-focus-visible:opacity-100 transition-all"
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>
            </>
          ) : (
            <EmptyList text="No staff members match your search." />
          )
        ) : conversations.length > 0 ? (
          <div key={`convs-${activeFilter}`} className="list-stagger flex flex-col">
            {conversations.map((conv) => (
              <ChatListItem
                key={conv.id}
                conversation={conv}
                currentUserRole={currentUserRole}
                isActive={conv.id === activeConvId}
                onSelect={onSelectConversation}
              />
            ))}
          </div>
        ) : (
          <EmptyList text={activeFilter === 'unread' ? "You're all caught up — no unread chats." : 'No chats found.'} />
        )}
      </div>
    </section>
  );
};

const EmptyList: React.FC<{ text: string }> = ({ text }) => (
  <div className="px-[24px] py-[48px] flex flex-col items-center text-center gap-[12px] animate-rise">
    <span className="w-[48px] h-[48px] rounded-xl bg-panel border border-line flex items-center justify-center text-muted">
      <Search className="w-5 h-5" aria-hidden="true" />
    </span>
    <p className="text-[13px] text-muted">{text}</p>
  </div>
);
