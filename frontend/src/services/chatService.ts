import { io, type Socket } from 'socket.io-client';
import api from './api';
import API_ENDPOINTS from '../constants/endpoints';
import { isGuestSession, GUEST_USER } from './authService';
import { mockStorage } from './mockStorage';
import type {
  ChatMessage,
  Conversation,
  ParticipantType,
  SendMessageInput,
  SenderRole,
  StaffContact,
} from '../types/chat';

const SOCKET_URL = (
  import.meta.env.VITE_API_BASE_URL || 'https://delivery-crm-7fl4.onrender.com/api'
).replace(/\/api\/?$/, '');

const formatTime = (iso?: string | null): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const isSameLocalDay = (a: Date, b: Date): boolean =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

const formatConversationTime = (iso?: string | null): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;

  const now = new Date();
  if (isSameLocalDay(d, now)) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (isSameLocalDay(d, yesterday)) {
    return 'Yesterday';
  }

  const options: Intl.DateTimeFormatOptions =
    d.getFullYear() === now.getFullYear()
      ? { day: '2-digit', month: 'short' }
      : { day: '2-digit', month: 'short', year: 'numeric' };
  return d.toLocaleDateString([], options);
};

const mapConversation = (row: Record<string, unknown>): Conversation => ({
  id: String(row.id),
  conversationType: (row.conversation_type as 'delivery' | 'direct_staff') || 'direct_staff',
  participantId: String(row.participant_id || ''),
  participantName: String(row.participant_name || 'Staff'),
  participantType: ((row.participant_type as string) || 'agent').toLowerCase() as ParticipantType,
  participantPhone: (row.participant_phone as string) || null,
  participantAvatar: (row.participant_avatar as string) || null,
  lastMessage: (row.last_message as string) || null,
  lastMessageRole: ((row.last_message_role as string) || null) as SenderRole | null,
  lastMessageTime: formatConversationTime((row.last_message_time as string) || (row.updated_at as string)),
  unreadCount: Number(row.unread_count || 0),
  isOnline: Boolean(row.is_online),
  relatedDeliveryId: (row.delivery_id as string) || null,
  relatedDeliveryTracking: (row.related_delivery_tracking as string) || null,
});

const mapMessage = (row: Record<string, unknown>): ChatMessage => {
  const rawCreatedAt = (row.created_at as string) || (row.timestamp as string) || undefined;
  return {
    id: String(row.id),
    conversationId: String(row.conversation_id),
    senderId: String(row.sender_profile_id || row.sender_id || ''),
    senderProfileId: (row.sender_profile_id as string) || null,
    senderName: String(row.sender_name || 'Staff'),
    senderRole: ((row.sender_role as string) || 'agent').toLowerCase() as SenderRole,
    text: String(row.text || ''),
    timestamp: formatTime(rawCreatedAt),
    createdAt: rawCreatedAt,
    read: Boolean(row.read_by_staff ?? row.read),
  };
};

export interface TypingEvent {
  conversationId: string;
  userId: string;
  userName: string;
  isTyping: boolean;
}

export interface PresenceEvent {
  userId: string;
  isOnline: boolean;
}

export interface ConversationUpdatedEvent {
  conversationId: string;
  lastMessage: string;
  lastMessageRole: SenderRole;
  lastMessageTime: string;
  senderId: string;
}

class SocketChatService {
  private socket: Socket | null = null;

  connect(): Socket | null {
    if (isGuestSession()) return null;
    const token = localStorage.getItem('delivery_crm_auth_token');
    if (!token) return null;

    if (this.socket && this.socket.connected) {
      return this.socket;
    }

    if (this.socket) {
      this.socket.auth = { token };
      this.socket.connect();
      return this.socket;
    }

    this.socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 2000,
    });

    return this.socket;
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  async getStaffContacts(): Promise<StaffContact[]> {
    if (isGuestSession()) {
      return mockStorage.getAgents().map((a) => ({
        id: a.id,
        name: a.name,
        role: 'Agent',
        phone: a.phone || null,
        email: a.email || null,
        avatarUrl: a.avatarUrl || null,
        isOnline: a.status === 'Active' || a.status === 'On Delivery',
      }));
    }
    const res = await api.get<{ data: StaffContact[] }>(API_ENDPOINTS.CHAT.CONTACTS);
    return res.data.data || [];
  }

  async getConversations(type?: 'delivery' | 'direct_staff'): Promise<Conversation[]> {
    if (isGuestSession()) {
      const stored = mockStorage.getConversations();
      return type
        ? stored.filter((c) => (c.conversationType || 'direct_staff') === type)
        : stored;
    }
    const res = await api.get<{ data: Record<string, unknown>[] }>(
      API_ENDPOINTS.CHAT.CONVERSATIONS,
      type ? { params: { type } } : undefined
    );
    return (res.data.data || []).map(mapConversation);
  }

  async startDirectChat(targetProfileId: string): Promise<Conversation> {
    if (isGuestSession()) {
      const convs = mockStorage.getConversations();
      const existing = convs.find((c) => c.participantId === targetProfileId);
      if (existing) return existing;

      const agent = mockStorage.getAgents().find((a) => a.id === targetProfileId);
      const newConv: Conversation = {
        id: `CONV-${Date.now()}`,
        conversationType: 'direct_staff',
        participantId: targetProfileId,
        participantName: agent?.name || 'Delivery Agent',
        participantType: 'agent',
        participantPhone: agent?.phone || null,
        participantAvatar: agent?.avatarUrl || null,
        lastMessage: null,
        lastMessageRole: null,
        lastMessageTime: formatTime(new Date().toISOString()),
        unreadCount: 0,
        isOnline: agent ? agent.status === 'Active' || agent.status === 'On Delivery' : true,
      };
      mockStorage.setConversations([newConv, ...convs]);
      return newConv;
    }
    const res = await api.post<{ data: { conversation: Record<string, unknown> } }>(
      API_ENDPOINTS.CHAT.DIRECT,
      { targetProfileId }
    );
    return mapConversation(res.data.data.conversation);
  }

  async getMessages(conversationId: string): Promise<ChatMessage[]> {
    if (isGuestSession()) {
      return mockStorage.getMessages().filter((m) => m.conversationId === conversationId);
    }
    const res = await api.get<{ data: { messages: Record<string, unknown>[] } }>(
      API_ENDPOINTS.CHAT.MESSAGES(conversationId)
    );
    return (res.data.data?.messages || []).map(mapMessage);
  }

  async sendMessage(input: SendMessageInput): Promise<ChatMessage> {
    if (isGuestSession()) {
      const nowIso = new Date().toISOString();
      const newMsg: ChatMessage = {
        id: `MSG-${Date.now()}`,
        conversationId: input.conversationId,
        senderId: GUEST_USER.id,
        senderProfileId: GUEST_USER.id,
        senderName: GUEST_USER.name,
        senderRole: 'admin',
        text: input.text,
        timestamp: formatTime(nowIso),
        createdAt: nowIso,
        read: true,
      };
      mockStorage.setMessages([...mockStorage.getMessages(), newMsg]);
      const convs = mockStorage.getConversations();
      mockStorage.setConversations(
        convs.map((c) =>
          c.id === input.conversationId
            ? {
                ...c,
                lastMessage: input.text,
                lastMessageRole: 'admin',
                lastMessageTime: newMsg.timestamp,
              }
            : c
        )
      );
      return newMsg;
    }

    if (this.socket && this.socket.connected) {
      return new Promise<ChatMessage>((resolve, reject) => {
        this.socket!.emit(
          'chat:send',
          {
            conversationId: input.conversationId,
            text: input.text,
            visibility: input.visibility,
          },
          (ack: { ok: boolean; data?: Record<string, unknown>; error?: string }) => {
            if (ack?.ok && ack.data) {
              resolve(mapMessage(ack.data));
            } else {
              reject(new Error(ack?.error || 'Failed to send message'));
            }
          }
        );
      });
    }

    const res = await api.post<{ data: Record<string, unknown> }>(
      API_ENDPOINTS.CHAT.MESSAGES(input.conversationId),
      { text: input.text, visibility: input.visibility }
    );
    return mapMessage(res.data.data);
  }

  async markAsRead(conversationId: string): Promise<void> {
    if (isGuestSession()) {
      const convs = mockStorage.getConversations();
      mockStorage.setConversations(
        convs.map((c) => (c.id === conversationId ? { ...c, unreadCount: 0 } : c))
      );
      return;
    }
    await api.patch(API_ENDPOINTS.CHAT.READ(conversationId));
  }

  joinConversation(conversationId: string): void {
    this.socket?.emit('chat:join', conversationId);
  }

  leaveConversation(conversationId: string): void {
    this.socket?.emit('chat:leave', conversationId);
  }

  emitTyping(conversationId: string, isTyping: boolean): void {
    this.socket?.emit('chat:typing', { conversationId, isTyping });
  }

  onMessage(cb: (msg: ChatMessage) => void): () => void {
    const socket = this.connect();
    if (!socket) return () => {};
    const handler = (raw: Record<string, unknown>) => cb(mapMessage(raw));
    socket.on('chat:message', handler);
    return () => {
      socket.off('chat:message', handler);
    };
  }

  onTyping(cb: (evt: TypingEvent) => void): () => void {
    const socket = this.connect();
    if (!socket) return () => {};
    socket.on('chat:typing', cb);
    return () => {
      socket.off('chat:typing', cb);
    };
  }

  onPresence(cb: (evt: PresenceEvent) => void): () => void {
    const socket = this.connect();
    if (!socket) return () => {};
    socket.on('chat:presence', cb);
    return () => {
      socket.off('chat:presence', cb);
    };
  }

  onConversationUpdated(cb: (evt: ConversationUpdatedEvent) => void): () => void {
    const socket = this.connect();
    if (!socket) return () => {};
    socket.on('chat:conversation_updated', cb);
    return () => {
      socket.off('chat:conversation_updated', cb);
    };
  }
}

export const chatService = new SocketChatService();
