import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MessageList } from '../pages/Chat/components/ChatWindow/MessageList';
import type { ChatMessage } from '../types/chat';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'USR-1', preferredLanguage: 'en' },
  }),
}));

describe('MessageList date grouping', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('shows previous days messages with Yesterday and date dividers alongside Today', () => {
    const now = new Date();
    const todayIso = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 11, 30).toISOString();
    const yesterdayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 15, 15);
    const twoDaysAgoDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 2, 9, 5);

    const twoDaysAgoLabel = twoDaysAgoDate.toLocaleDateString(
      [],
      twoDaysAgoDate.getFullYear() === now.getFullYear()
        ? { day: '2-digit', month: 'short' }
        : { day: '2-digit', month: 'short', year: 'numeric' }
    );

    const messages: ChatMessage[] = [
      {
        id: 'MSG-1',
        conversationId: 'CONV-1',
        senderId: 'USR-2',
        senderName: 'Ramesh',
        senderRole: 'agent',
        text: 'Message from two days ago',
        timestamp: '09:05 AM',
        createdAt: twoDaysAgoDate.toISOString(),
        read: true,
      },
      {
        id: 'MSG-2',
        conversationId: 'CONV-1',
        senderId: 'USR-1',
        senderName: 'Admin',
        senderRole: 'admin',
        text: 'Message from yesterday',
        timestamp: '03:15 PM',
        createdAt: yesterdayDate.toISOString(),
        read: true,
      },
      {
        id: 'MSG-3',
        conversationId: 'CONV-1',
        senderId: 'USR-2',
        senderName: 'Ramesh',
        senderRole: 'agent',
        text: 'Message from today',
        timestamp: '11:30 AM',
        createdAt: todayIso,
        read: true,
      },
    ];

    render(<MessageList messages={messages} currentUserId="USR-1" typingUserName={null} />);

    expect(screen.getByText('Message from two days ago')).toBeInTheDocument();
    expect(screen.getByText('Message from yesterday')).toBeInTheDocument();
    expect(screen.getByText('Message from today')).toBeInTheDocument();

    expect(screen.getByText(twoDaysAgoLabel)).toBeInTheDocument();
    expect(screen.getByText('Yesterday')).toBeInTheDocument();
    expect(screen.getByText('Today')).toBeInTheDocument();
  });

  it('shows empty state when conversation has no messages', () => {
    render(<MessageList messages={[]} currentUserId="USR-1" typingUserName={null} />);
    expect(screen.getByText('No messages yet. Say hello!')).toBeInTheDocument();
  });
});
