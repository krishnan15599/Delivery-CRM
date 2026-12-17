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
      className={`bg-white md:border-r border-line flex-col min-h-0 h-full w-full md:w-[320px] lg:w-[360px] shrink-0 ${
        isHiddenOnMobile ? 'hidden md:flex' : 'flex'
      }`}
    >
      {/* Header */}
      <div className="px-4 pt-5 pb-3 grid gap-3.5 shrink-0">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            {showContacts && (
              <button
                type="button"
                onClick={() => setShowContacts(false)}
                aria-label="Back to chats"
                className="w-8 h-8 -ml-1 rounded-full flex items-center justify-center text-muted hover:text-ink hover:bg-canvas transition-colors cursor-pointer animate-fade-in"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h1 key={showContacts ? 'new' : 'list'} className="text-[22px] font-extrabold font-head text-ink leading-tight tracking-tight truncate animate-fade-in">
              {showContacts ? 'New chat' : 'Messages'}
            </h1>
            {!showContacts && unreadTotal > 0 && (
              <span className="h-5 px-2 rounded-full bg-brand-50 text-brand-700 text-[11px] font-bold flex items-center ring-1 ring-inset ring-brand-100">
                {unreadTotal} new
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowContacts((v) => !v)}
            aria-label={showContacts ? 'Close new chat' : 'Start new staff chat'}
            title={showContacts ? 'Close' : 'New staff chat'}
            className={`w-10 h-10 rounded-full flex items-center justify-center cursor-pointer transition-all duration-300 active:scale-90 outline-none focus-visible:ring-4 focus-visible:ring-brand-100 ${
              showContacts
                ? 'bg-canvas text-ink rotate-90'
                : 'bg-brand-600 text-white shadow-[0_6px_16px_-6px_rgb(110_79_224/0.8)] hover:bg-brand-700'
            }`}
          >
            {showContacts ? <X className="w-[18px] h-[18px]" /> : <MessageSquarePlus className="w-[18px] h-[18px]" />}
          </button>
        </div>

        <label className="flex items-center gap-2.5 h-10 rounded-full px-4 bg-canvas border border-transparent text-subtle focus-within:bg-white focus-within:border-brand-300 focus-within:ring-4 focus-within:ring-brand-100 transition-all">
          <Search className="w-4 h-4 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={showContacts ? 'Search staff by name or role' : 'Search people or messages'}
            aria-label="Search chats"
            className="border-0 bg-transparent outline-none flex-1 text-[13px] text-ink placeholder:text-subtle min-w-0"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="w-5 h-5 rounded-full bg-line text-muted hover:text-ink flex items-center justify-center cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </label>

        <ChatFilterTabs
          activeFilter={activeFilter}
          unreadTotal={unreadTotal}
          currentUserRole={currentUserRole}
          onChangeFilter={onFilterChange}
        />
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto px-2.5 pb-3">
        {listingContacts ? (
          filteredContacts.length > 0 ? (
            <>
              <div className="flex items-center gap-1.5 px-3 pt-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-subtle">
                <Users className="w-3.5 h-3.5" />
                {showQuickContacts ? 'Your team — tap to chat' : 'Your team'}
              </div>
              <div key={`contacts-${activeFilter}`} className="list-stagger flex flex-col gap-0.5">
                {filteredContacts.map((contact) => (
                  <button
                    key={contact.id}
                    type="button"
                    onClick={() => handlePickContact(contact.id)}
                    className="group grid grid-cols-[auto_1fr_auto] items-center gap-3 w-full text-left px-3 py-2.5 rounded-2xl hover:bg-canvas active:scale-[0.99] transition-all cursor-pointer outline-none focus-visible:ring-4 focus-visible:ring-brand-100"
                  >
                    <ChatAvatar name={contact.name} isOnline={contact.isOnline} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-semibold text-[14px] text-ink truncate">{contact.name}</span>
                        <RoleChip role={contact.role} />
                      </div>
                      <div className={`text-[12px] mt-0.5 ${contact.isOnline ? 'text-[#1E8E5A] font-medium' : 'text-muted'}`}>
                        {contact.isOnline ? 'Online now' : 'Offline'}
                      </div>
                    </div>
                    <MessageSquarePlus className="w-4 h-4 text-subtle opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-hover:text-brand-600 transition-all" />
                  </button>
                ))}
              </div>
            </>
          ) : (
            <EmptyList text="No staff members match your search." />
          )
        ) : conversations.length > 0 ? (
          <div key={`convs-${activeFilter}`} className="list-stagger flex flex-col gap-0.5">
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
  <div className="px-6 py-12 flex flex-col items-center text-center gap-3 animate-fade-in">
    <span className="w-12 h-12 rounded-2xl bg-canvas border border-line flex items-center justify-center text-subtle">
      <Search className="w-5 h-5" />
    </span>
    <p className="text-[13px] text-muted">{text}</p>
  </div>
);
