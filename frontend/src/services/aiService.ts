import api from './api';
import { API_ENDPOINTS } from '../constants/endpoints';

export interface AiHistoryItem {
  sender: 'assistant' | 'user';
  text: string;
}

export interface AiChatResponse {
  reply: string;
  model?: string;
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
        // AI tool-calling round-trips can take longer than standard 10s CRUD requests
        timeout: 45000,
      }
    );
    return data.data;
  },
};

export default aiService;
