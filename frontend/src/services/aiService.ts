import api from './api';
import { API_ENDPOINTS } from '../constants/endpoints';

export interface AiHistoryItem {
  sender: 'assistant' | 'user';
  text: string;
}

export interface PendingAiAction {
  tool: string;
  title: string;
  summary: string;
  args: Record<string, unknown>;
}

export interface AiChatResponse {
  reply: string;
  model?: string;
  pendingAction?: PendingAiAction;
}

export interface AiConfirmResponse {
  reply: string;
  data?: unknown;
}

interface ApiEnvelope<T> {
  success: boolean;
  message?: string;
  data: T;
}

export const aiService = {
  async chat(message: string, history: AiHistoryItem[] = []): Promise<AiChatResponse> {
    const { data } = await api.post<ApiEnvelope<AiChatResponse>>(
      API_ENDPOINTS.AI.CHAT,
      {
        message,
        history,
      },
      {
        timeout: 45000,
      }
    );
    return data.data;
  },

  async confirmAction(
    tool: string,
    args: Record<string, unknown>
  ): Promise<AiConfirmResponse> {
    const { data } = await api.post<ApiEnvelope<AiConfirmResponse>>(
      API_ENDPOINTS.AI.CONFIRM,
      { tool, args },
      { timeout: 30000 }
    );
    return data.data;
  },

  async synthesizeSpeech(text: string, targetLanguage?: string | null): Promise<Blob> {
    const { data } = await api.post<Blob>(
      API_ENDPOINTS.AI.TTS,
      {
        text: text.slice(0, 1000),
        ...(targetLanguage ? { targetLanguage } : {}),
      },
      {
        responseType: 'blob',
        timeout: 20000,
      }
    );
    return data;
  },
};

export default aiService;
