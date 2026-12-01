export interface LanguageOption {
  code: 'en' | 'ta' | 'hi';
  label: string;
  nativeLabel: string;
  speechLocale: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'en', label: 'English', nativeLabel: 'English', speechLocale: 'en-US' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ் (Tamil)', speechLocale: 'ta-IN' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी (Hindi)', speechLocale: 'hi-IN' },
];

export const getSpeechLocale = (code?: string | null): string => {
  const match = LANGUAGE_OPTIONS.find((lang) => lang.code === code);
  return match ? match.speechLocale : 'en-US';
};
