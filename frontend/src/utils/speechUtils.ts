import { aiService } from '../services/aiService';
import { getSpeechLocale } from '../constants/languages';

export interface SpeechController {
  stop: () => void;
  speak: (
    text: string,
    options?: {
      targetLanguage?: string | null;
      onLoading?: () => void;
      onStart?: () => void;
      onEnd?: () => void;
    }
  ) => Promise<void>;
}

/**
 * Creates a reusable audio/speech player that tries ElevenLabs TTS first
 * and falls back to the browser's Web Speech API on error or quota limit.
 */
export const createSpeechController = (): SpeechController => {
  let audio: HTMLAudioElement | null = null;
  let objectUrl: string | null = null;

  const stop = () => {
    if (audio) {
      audio.pause();
      audio = null;
    }
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
      objectUrl = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  const speak = async (
    text: string,
    options: {
      targetLanguage?: string | null;
      onLoading?: () => void;
      onStart?: () => void;
      onEnd?: () => void;
    } = {}
  ) => {
    stop();
    options.onLoading?.();

    try {
      const blob = await aiService.synthesizeSpeech(text, options.targetLanguage);
      const url = URL.createObjectURL(blob);
      const nextAudio = new Audio(url);
      audio = nextAudio;
      objectUrl = url;

      nextAudio.onended = () => {
        stop();
        options.onEnd?.();
      };
      nextAudio.onerror = () => {
        stop();
        options.onEnd?.();
      };

      options.onStart?.();
      await nextAudio.play();
    } catch {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = getSpeechLocale(options.targetLanguage);
        utterance.onend = () => options.onEnd?.();
        utterance.onerror = () => options.onEnd?.();
        options.onStart?.();
        window.speechSynthesis.speak(utterance);
      } else {
        options.onEnd?.();
      }
    }
  };

  return { stop, speak };
};
