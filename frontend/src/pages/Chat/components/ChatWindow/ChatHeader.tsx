import React, { useState } from 'react';
import { ArrowLeft, Phone, Languages } from 'lucide-react';
import type { Conversation } from '../../../../types/chat';
import { useAuth } from '../../../../context/AuthContext';
import { LANGUAGE_OPTIONS } from '../../../../constants/languages';
import { Select } from '../../../../components/common';
import { ChatAvatar } from '../ChatAvatar';

export interface ChatHeaderProps {
  conversation: Conversation;
  onBack: () => void;
}

const ROLE_SUBTITLE: Record<string, string> = {
  admin: 'Admin',
  manager: 'Manager',
  agent: 'Delivery agent',
  customer: 'Customer',
};

export const ChatHeader: React.FC<ChatHeaderProps> = ({ conversation, onBack }) => {
  const { user, updatePreferredLanguage } = useAuth();
  const [isUpdatingLang, setIsUpdatingLang] = useState(false);
  const displayName = conversation.participantName.replace(/\s*\(Agent\)\s*$/i, '').trim();
  const roleLabel = ROLE_SUBTITLE[conversation.participantType] || 'Staff';

  const handleLanguageChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextLang = e.target.value;
    if (!nextLang) return;
    setIsUpdatingLang(true);
    try {
      await updatePreferredLanguage(nextLang);
    } finally {
      setIsUpdatingLang(false);
    }
  };

  return (
    <header className="bg-white/85 backdrop-blur-md border-b border-line px-3 sm:px-5 h-[68px] flex items-center gap-3 shrink-0 z-10">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back to chats"
        className="md:hidden w-9 h-9 rounded-full flex items-center justify-center text-muted hover:text-ink hover:bg-canvas cursor-pointer transition-colors"
      >
        <ArrowLeft className="w-[18px] h-[18px]" />
      </button>

      <ChatAvatar key={conversation.id} name={displayName} isOnline={conversation.isOnline} className="animate-pop-in" />

      <div key={`info-${conversation.id}`} className="flex-1 min-w-0 animate-fade-in">
        <div className="font-bold text-[15px] font-head text-ink truncate leading-tight tracking-tight">
          {displayName}
        </div>
        <div className="flex items-center gap-1.5 text-[12px] mt-0.5 min-w-0">
          <span className={conversation.isOnline ? 'text-[#1E8E5A] font-semibold' : 'text-muted'}>
            {conversation.isOnline ? 'Online' : 'Offline'}
          </span>
          <span className="w-1 h-1 rounded-full bg-line-strong shrink-0" />
          <span className="text-muted truncate">{roleLabel}</span>
        </div>
      </div>

      {/* Voice language for the "Listen" button */}
      <Select
        aria-label="Preferred voice language"
        title="Language used when reading messages aloud"
        size="sm"
        wrapperClassName="w-auto shrink-0"
        className="h-9 rounded-full font-semibold pl-8 pr-7 min-w-[110px]"
        leftIcon={<Languages className="h-3.5 w-3.5 text-brand-600" />}
        value={user?.preferredLanguage || 'en'}
        onChange={handleLanguageChange}
        disabled={isUpdatingLang}
        options={LANGUAGE_OPTIONS.map((lang) => ({
          value: lang.code,
          label: lang.label,
        }))}
      />

      {conversation.participantPhone && (
        <a
          href={`tel:${conversation.participantPhone.replace(/\s+/g, '')}`}
          aria-label={`Call ${displayName}`}
          title={conversation.participantPhone}
          className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-100 flex items-center justify-center hover:bg-emerald-100 hover:scale-105 active:scale-95 transition-all"
        >
          <Phone className="w-4 h-4" />
        </a>
      )}
    </header>
  );
};
