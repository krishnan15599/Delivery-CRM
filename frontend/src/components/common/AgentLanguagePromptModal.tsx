import React, { useState } from 'react';
import { Languages, Loader2 } from 'lucide-react';
import { LANGUAGE_OPTIONS } from '../../constants/languages';
import { useAuth } from '../../context/AuthContext';

export const AgentLanguagePromptModal: React.FC = () => {
  const { user, updatePreferredLanguage } = useAuth();
  const [selectedLanguage, setSelectedLanguage] = useState<'en' | 'ta' | 'hi'>('ta');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user || user.role !== 'Agent' || user.preferredLanguage) {
    return null;
  }

  const handleSave = async () => {
    setIsSaving(true);
    setError(null);
    try {
      await updatePreferredLanguage(selectedLanguage);
    } catch {
      setError('Could not save language preference. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Select Preferred Language"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-sm rounded-2xl border border-[#DDE5E3] bg-white p-5 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F2A2E] text-[#F2B705]">
            <Languages className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#10201F]">
              Choose Your Language
            </h2>
            <p className="text-xs text-[#5E716F]">
              Incoming chat messages will be read aloud in this language.
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-2">
          {LANGUAGE_OPTIONS.map((lang) => {
            const active = selectedLanguage === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => setSelectedLanguage(lang.code)}
                className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors ${
                  active
                    ? 'border-[#0F2A2E] bg-[#0F2A2E]/5 font-semibold text-[#0F2A2E]'
                    : 'border-[#DDE5E3] bg-white text-[#10201F] hover:bg-[#F2F5F4]'
                }`}
              >
                <span>{lang.nativeLabel}</span>
                {active && (
                  <span className="h-2.5 w-2.5 rounded-full bg-[#0F2A2E]" />
                )}
              </button>
            );
          })}
        </div>

        {error && (
          <p className="mt-3 text-xs text-[#D9383A]">{error}</p>
        )}

        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F2A2E] px-4 py-2.5 text-sm font-semibold text-[#F2B705] transition-colors hover:bg-[#18424A] disabled:opacity-60"
        >
          {isSaving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Saving...</span>
            </>
          ) : (
            <span>Save &amp; Continue</span>
          )}
        </button>
      </div>
    </div>
  );
};

export default AgentLanguagePromptModal;
