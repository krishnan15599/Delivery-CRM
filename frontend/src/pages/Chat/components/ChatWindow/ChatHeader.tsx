import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Phone, Languages } from 'lucide-react';
import type { Conversation } from '../../../../types/chat';
import { useAuth } from '../../../../context/AuthContext';
import { LANGUAGE_OPTIONS } from '../../../../constants/languages';
import { Select } from '../../../../components/common';
import { ChatAvatar, ROLE_LABEL } from '../ChatAvatar';

export interface ChatHeaderProps {
  conversation: Conversation;
  onBack: () => void;
}

/** Link to the delivery a chat is about (falls back to the deliveries list). */
export const deliveryLink = (conversation: Conversation) =>
  conversation.relatedDeliveryId ? `/deliveries/${conversation.relatedDeliveryId}` : '/deliveries';

export const ChatHeader: React.FC<ChatHeaderProps> = ({ conversation, onBack }) => {
  const { user, updatePreferredLanguage } = useAuth();
  const [isUpdatingLang, setIsUpdatingLang] = useState(false);
  const displayName = conversation.participantName.replace(/\s*\(Agent\)\s*$/i, '').trim();
  const roleLabel = ROLE_LABEL[conversation.participantType] || 'Staff';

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
    <header className="flex items-center gap-[12px] px-[12px] sm:px-[20px] py-[12px] sm:py-[16px] border-b border-line shrink-0">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back to chats"
        className="md:hidden w-[40px] h-[40px] -ml-[4px] rounded-[10px] flex items-center justify-center text-muted hover:text-ink hover:bg-hover cursor-pointer transition-colors shrink-0"
      >
        <ArrowLeft className="w-[18px] h-[18px]" />
      </button>

      <ChatAvatar key={conversation.id} name={displayName} size="lg" className="animate-pop" />

      <div key={`info-${conversation.id}`} className="flex-1 min-w-0 animate-[rise_500ms_cubic-bezier(0.2,0.7,0.2,1)_backwards]">
        <div className="font-semibold text-[16px] text-ink truncate leading-tight">{displayName}</div>
        <div className="flex items-center gap-[6px] text-[12px] text-muted mt-[2px] min-w-0">
          <span className="truncate">{roleLabel}</span>
          <span aria-hidden="true">·</span>
          {conversation.isOnline ? (
            <span className="inline-flex items-center gap-[6px] text-lime whitespace-nowrap">
              <span className="w-[6px] h-[6px] rounded-full bg-lime animate-blink" aria-hidden="true" />
              online now
            </span>
          ) : (
            <span className="whitespace-nowrap">offline</span>
          )}
        </div>
      </div>

      {conversation.relatedDeliveryTracking && (
        <Link
          to={deliveryLink(conversation)}
          className="hidden sm:inline-flex items-center gap-[6px] h-[40px] px-[14px] rounded-[10px] bg-panel border border-slate-200 text-[13px] text-lime hover:text-brand-800 hover:bg-hover hover:border-line-strong transition-colors shrink-0 group"
        >
          Open shipment
          <ArrowRight className="w-[14px] h-[14px] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      )}

      {/* Voice language for the "Listen" button */}
      <Select
        aria-label="Preferred voice language"
        title="Language used when reading messages aloud"
        size="sm"
        wrapperClassName="w-auto shrink-0"
        className="h-[40px] rounded-[10px] bg-panel! border-slate-200 font-medium pl-[30px] pr-[26px] min-w-[104px]"
        leftIcon={<Languages className="h-[14px] w-[14px] text-lime" />}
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
          className="w-[40px] h-[40px] rounded-[10px] bg-panel border border-slate-200 text-ink flex items-center justify-center hover:bg-hover hover:border-line-strong active:scale-95 transition-all shrink-0"
        >
          <Phone className="w-[16px] h-[16px]" />
        </a>
      )}
    </header>
  );
};
