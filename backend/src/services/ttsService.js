const env = require('../config/env');
const { httpError } = require('../utils/access');
const { SUPPORTED_LANGUAGES, normalizeLanguageCode } = require('../constants/languages');

const ELEVENLABS_BASE_URL = 'https://api.elevenlabs.io/v1/text-to-speech';
const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const TTS_REQUEST_TIMEOUT_MS = 15000;
const TRANSLATE_TIMEOUT_MS = 8000;

/**
 * Translates text into the target language using Gemini before speech synthesis.
 * Falls back to the original text if target is English or Gemini is unavailable.
 * @param {object} params
 * @param {string} params.text
 * @param {string} [params.targetLanguage]
 * @returns {Promise<{ spokenText: string, languageCode: string }>}
 */
const translateTextForSpeech = async ({ text, targetLanguage }) => {
  const code = normalizeLanguageCode(targetLanguage) || 'en';
  const lang = SUPPORTED_LANGUAGES[code];

  if (code === 'en' || !env.GEMINI_API_KEY) {
    return { spokenText: text, languageCode: code };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TRANSLATE_TIMEOUT_MS);

  try {
    const response = await fetch(
      `${GEMINI_BASE_URL}/${encodeURIComponent(env.GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `Translate the following delivery CRM message into natural spoken ${lang.label}. Return ONLY the translated text with no quotes, markdown, or extra explanation:\n\n${text}`,
                },
              ],
            },
          ],
          generationConfig: { temperature: 0.2 },
        }),
        signal: controller.signal,
      }
    );

    if (!response.ok) {
      return { spokenText: text, languageCode: code };
    }

    const data = await response.json();
    const translated = data?.candidates?.[0]?.content?.parts
      ?.map((part) => part.text || '')
      .join('')
      .trim();

    return {
      spokenText: translated || text,
      languageCode: code,
    };
  } catch {
    return { spokenText: text, languageCode: code };
  } finally {
    clearTimeout(timeout);
  }
};

/**
 * Converts text (optionally translated to targetLanguage) into MP3 audio via ElevenLabs.
 * @param {object} params
 * @param {string} params.text
 * @param {string} [params.voiceId]
 * @param {string} [params.targetLanguage]
 * @returns {Promise<{ audioBuffer: Buffer, contentType: string, spokenText: string, languageCode: string }>}
 */
const synthesizeSpeech = async ({ text, voiceId, targetLanguage }) => {
  if (!env.ELEVENLABS_API_KEY) {
    throw httpError(503, 'ElevenLabs API key is not configured.');
  }

  const { spokenText, languageCode } = await translateTextForSpeech({
    text,
    targetLanguage,
  });

  const targetVoiceId =
    typeof voiceId === 'string' && voiceId.trim()
      ? voiceId.trim()
      : env.ELEVENLABS_VOICE_ID;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TTS_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(
      `${ELEVENLABS_BASE_URL}/${encodeURIComponent(targetVoiceId)}`,
      {
        method: 'POST',
        headers: {
          'xi-api-key': env.ELEVENLABS_API_KEY,
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg',
        },
        body: JSON.stringify({
          text: spokenText,
          model_id: env.ELEVENLABS_MODEL_ID,
          language_code: languageCode,
        }),
        signal: controller.signal,
      }
    );

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw httpError(
        502,
        `ElevenLabs TTS request failed (${response.status})${errorText ? `: ${errorText.slice(0, 200)}` : ''}`
      );
    }

    const arrayBuffer = await response.arrayBuffer();
    return {
      audioBuffer: Buffer.from(arrayBuffer),
      contentType: response.headers.get('content-type') || 'audio/mpeg',
      spokenText,
      languageCode,
    };
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw httpError(504, 'ElevenLabs TTS request timed out.');
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
};

module.exports = {
  translateTextForSpeech,
  synthesizeSpeech,
};
