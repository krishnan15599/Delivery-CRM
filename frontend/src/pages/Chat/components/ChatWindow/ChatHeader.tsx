import React, { useState } from 'react';
import { ChevronLeft, Phone, Languages } from 'lucide-react';
import type { Conversation } from '../../../../types/chat';
import { useAuth } from '../../../../context/AuthContext';
import { LANGUAGE_OPTIONS } from '../../../../constants/languages';

export interface ChatHeaderProps {
  conversation: Conversation;
  onBack: () => void;
}

const getInitials = (name: string): string =>
  name
    .replace(/\(.*?\)/g, '')
    .trim()
    .split(/\s+/)
    .map((word) => word[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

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
    <header className="bg-white border-b border-[#DDE5E3] px-3.5 sm:px-5 py-3 flex items-center gap-3 shrink-0">
      {/* Mobile Back Button */}
      <button
        type="button"
        onClick={onBack}
        aria-label="Back to chats"
        className="md:hidden border border-[#DDE5E3] bg-white hover:bg-[#F2F5F4] rounded-[10px] p-2 grid place-items-center text-[#10201F] cursor-pointer"
      >
        <ChevronLeft className="w-[18px] h-[18px]" />
      </button>

      {/* Avatar */}
      <span className="relative w-[38px] h-[38px] rounded-full bg-[#2B5B62] text-white flex items-center justify-center font-semibold text-[13px] shrink-0">
        {getInitials(displayName)}
        {conversation.isOnline && (
          <span
            className="absolute right-0 bottom-0 w-[11px] h-[11px] rounded-full bg-[#1E8E5A] border-2 border-white"
            aria-label="Online"
          />
        )}
      </span>

      {/* Participant Info */}
      <div className="flex-1 min-w-0">
        <b className="block font-semibold text-[16px] font-['Bricolage_Grotesque',sans-serif] text-[#10201F] truncate leading-tight">
          {displayName}
        </b>
        <small className="block text-[12px] text-[#5E716F] truncate">
          {conversation.isOnline ? 'Online now' : 'Offline'} · {roleLabel}
        </small>
      </div>

      {/* Voice Language Preference */}
      <label className="flex items-center gap-1.5 rounded-[10px] border border-[#DDE5E3] bg-[#F2F5F4] px-2 py-1.5 text-[12px] text-[#10201F]">
        <Languages className="h-3.5 w-3.5 text-[#0F2A2E] shrink-0" />
        <select
          aria-label="Preferred voice language"
          value={user?.preferredLanguage || 'en'}
          onChange={handleLanguageChange}
          disabled={isUpdatingLang}
          className="bg-transparent text-[12px] font-medium text-[#10201F] outline-none cursor-pointer disabled:opacity-60"
        >
          {LANGUAGE_OPTIONS.map((lang) => (
            <option key={lang.code} value={lang.code}>
              {lang.label}
            </option>
          ))}
        </select>
      </label>

      {/* Call Action */}
      {conversation.participantPhone && (
        <a
          href={`tel:${conversation.participantPhone.replace(/\s+/g, '')}`}
          aria-label={`Call ${displayName}`}
          title={conversation.participantPhone}
          className="border border-[#DDE5E3] bg-white hover:bg-[#F2F5F4] rounded-[10px] p-2 grid place-items-center text-[#10201F] transition-colors"
        >
          <Phone className="w-[18px] h-[18px]" />
        </a>
      )}
    </header>
  );
};
