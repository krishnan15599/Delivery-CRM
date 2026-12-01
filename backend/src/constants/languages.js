const SUPPORTED_LANGUAGES = {
  en: { code: 'en', label: 'English', speechLocale: 'en-US' },
  ta: { code: 'ta', label: 'Tamil', speechLocale: 'ta-IN' },
  hi: { code: 'hi', label: 'Hindi', speechLocale: 'hi-IN' },
};

const VALID_LANGUAGE_CODES = Object.keys(SUPPORTED_LANGUAGES);

const normalizeLanguageCode = (value) => {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  return VALID_LANGUAGE_CODES.includes(normalized) ? normalized : null;
};

module.exports = {
  SUPPORTED_LANGUAGES,
  VALID_LANGUAGE_CODES,
  normalizeLanguageCode,
};
