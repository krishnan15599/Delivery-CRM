import api from './api';
import { API_ENDPOINTS } from '../constants/endpoints';
import { isGuestSession } from './authService';
import { mockStorage, delay } from './mockStorage';
import { agentService } from './agentService';
import { chatService } from './chatService';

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

const handleGuestAiChat = async (message: string): Promise<AiChatResponse> => {
  await delay(350);
  const q = message.toLowerCase();
  const deliveries = mockStorage.getDeliveries();
  const agents = mockStorage.getAgents();
  const collections = mockStorage.getCollections();

  if (q.includes('agent') && (q.includes('list') || q.includes('show') || q.includes('active'))) {
    const active = agents.filter((a) => a.status === 'Active' || a.status === 'On Delivery');
    const names = active.slice(0, 6).map((a) => `• ${a.name} (${a.status}, ${a.hubLocation || 'Main Hub'})`).join('\n');
    return {
      reply: `You have ${active.length} active/on-delivery agents out of ${agents.length} total:\n${names}`,
      model: 'guest-demo-ai',
    };
  }

  if (q.includes('cod') || q.includes('collection') || q.includes('cash') || q.includes('pending')) {
    const pendingCod = collections.filter((c) => c.status === 'Pending' || c.status === 'Collected');
    const totalPending = pendingCod.reduce((sum, c) => sum + (c.amount || 0), 0);
    return {
      reply: `Pending/Unsettled COD Summary (Guest Demo):\n• ${pendingCod.length} collections awaiting settlement\n• Total amount: ₹${totalPending.toLocaleString('en-IN')}`,
      model: 'guest-demo-ai',
    };
  }

  if (q.includes('deliver') || q.includes('order') || q.includes('summar') || q.includes('activity')) {
    const delivered = deliveries.filter((d) => d.status === 'Delivered').length;
    const inTransit = deliveries.filter((d) => d.status === 'Out for Delivery' || d.status === 'Picked Up').length;
    const unassigned = deliveries.filter((d) => !d.agentId || d.status === 'Order Created').length;
    return {
      reply: `Today's Delivery Summary (Guest Demo):\n• Total Deliveries: ${deliveries.length}\n• Delivered: ${delivered}\n• In Transit: ${inTransit}\n• Unassigned / Pending: ${unassigned}\n• Active Agents: ${agents.filter((a) => a.status === 'Active' || a.status === 'On Delivery').length}`,
      model: 'guest-demo-ai',
    };
  }

  if (q.includes('create agent') || q.includes('add agent')) {
    const sampleEmail = 'arjun.nair@gmail.com';
    const samplePhone = '+91 98450 77889';
    const normalizePhone = (p?: string | null) => (p || '').replace(/\D/g, '');
    const duplicate = agents.find(
      (a) =>
        (a.email && a.email.toLowerCase() === sampleEmail) ||
        (a.phone && normalizePhone(a.phone) === normalizePhone(samplePhone))
    );
    if (duplicate) {
      return {
        reply: `Cannot create agent: an agent with email '${sampleEmail}' or phone '${samplePhone}' already exists in Guest Demo (${duplicate.name}).`,
        model: 'guest-demo-ai',
      };
    }
    return {
      reply: 'Please confirm if you want me to create a sample delivery agent in Guest Demo:',
      pendingAction: {
        tool: 'create_agent',
        title: 'Create Delivery Agent',
        summary: 'Add "Arjun Nair" (+91 98450 77889, Bike, Indiranagar Hub) to Guest Demo.',
        args: {
          name: 'Arjun Nair',
          phone: samplePhone,
          email: sampleEmail,
          vehicleType: 'Bike',
          hubLocation: 'Indiranagar Hub',
        },
      },
      model: 'guest-demo-ai',
    };
  }

  return {
    reply: `Guest Demo AI Assistant is active! Currently tracking ${deliveries.length} deliveries and ${agents.length} agents. Try asking:\n• "Summarize today's deliveries"\n• "Show active agents"\n• "Check pending COD collections"`,
    model: 'guest-demo-ai',
  };
};

export const aiService = {
  async chat(message: string, history: AiHistoryItem[] = []): Promise<AiChatResponse> {
    if (isGuestSession()) {
      return handleGuestAiChat(message);
    }

    const { data } = await api.post<ApiEnvelope<AiChatResponse>>(
      API_ENDPOINTS.AI.CHAT,
      {
        message,
        history,
      },
      {
        timeout: 60000,
      }
    );
    return data.data;
  },

  async confirmAction(
    tool: string,
    args: Record<string, unknown>
  ): Promise<AiConfirmResponse> {
    if (isGuestSession()) {
      if (tool === 'create_agent') {
        const email = String(args.email || 'agent.guest@gmail.com').trim().toLowerCase();
        const phone = String(args.phone || '+91 98450 00001').trim();
        const normalizePhone = (p?: string | null) => (p || '').replace(/\D/g, '');
        const existingAgents = mockStorage.getAgents();
        const dupEmail = existingAgents.find((a) => a.email && a.email.toLowerCase() === email);
        if (dupEmail) {
          throw new Error(`An agent with email '${email}' already exists.`);
        }
        const dupPhone = existingAgents.find((a) => a.phone && normalizePhone(a.phone) === normalizePhone(phone));
        if (dupPhone) {
          throw new Error(`An agent with phone number '${phone}' already exists.`);
        }
        const created = await agentService.createAgent({
          name: String(args.name || 'New Agent'),
          phone,
          email,
          vehicleType: (args.vehicleType as 'Bike' | 'Scooter' | 'Van' | 'Truck') || 'Bike',
          vehicleNumber: 'KA-01-DEMO',
          hubLocation: String(args.hubLocation || 'Indiranagar Hub'),
          status: 'Active',
        });
        return {
          reply: `Created agent ${created.name} (${created.id}) in Guest Demo.`,
          data: created,
        };
      }
      if (tool === 'send_agent_message' && args.agentId) {
        const conv = await chatService.startDirectChat(String(args.agentId));
        const sent = await chatService.sendMessage({
          conversationId: conv.id,
          text: String(args.message || 'Hello from Admin!'),
        });
        return {
          reply: `Sent message to agent: "${sent.text}"`,
          data: sent,
        };
      }
      return { reply: `Executed ${tool} in Guest Demo.` };
    }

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
