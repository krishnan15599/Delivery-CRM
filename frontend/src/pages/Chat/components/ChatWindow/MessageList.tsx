import React, { useEffect, useRef, useState } from 'react';
import type { ChatMessage } from '../../../../types/chat';
import { MessageBubble } from './MessageBubble';
import { useAuth } from '../../../../context/AuthContext';
import { createSpeechController } from '../../../../utils/speechUtils';
import { ChatAvatar } from '../ChatAvatar';

export interface MessageListProps {
  messages: ChatMessage[];
  currentUserId: string;
  typingUserName: string | null;
}

const isSameLocalDay = (a: Date, b: Date): boolean =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

const getDateDividerInfo = (createdAt?: string): { key: string; label: string } | null => {
  if (!createdAt) return null;
  const d = new Date(createdAt);
  if (Number.isNaN(d.getTime())) return null;

  const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const now = new Date();
  if (isSameLocalDay(d, now)) {
    return { key, label: 'Today' };
  }

  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (isSameLocalDay(d, yesterday)) {
    return { key, label: 'Yesterday' };
  }

  const options: Intl.DateTimeFormatOptions =
    d.getFullYear() === now.getFullYear()
      ? { day: '2-digit', month: 'short' }
      : { day: '2-digit', month: 'short', year: 'numeric' };
  return { key, label: d.toLocaleDateString([], options) };
};

export const MessageList: React.FC<MessageListProps> = ({
  messages,
  currentUserId,
  typingUserName,
}) => {
  const { user } = useAuth();
  const endRef = useRef<HTMLDivElement>(null);
  const [speech] = useState(() => createSpeechController());
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);

  useEffect(() => () => speech.stop(), [speech]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, typingUserName]);

  const isMine = (m: ChatMessage) => m.senderId === currentUserId || m.senderProfileId === currentUserId;

  const handleSpeakMessage = async (msg: ChatMessage) => {
    if (speakingId === msg.id || loadingAudioId === msg.id) {
      speech.stop();
      setSpeakingId(null);
      setLoadingAudioId(null);
      return;
    }

    await speech.speak(msg.text, {
      targetLanguage: user?.preferredLanguage || 'en',
      onLoading: () => {
        setSpeakingId(null);
        setLoadingAudioId(msg.id);
      },
      onStart: () => {
        setLoadingAudioId(null);
        setSpeakingId(msg.id);
      },
      onEnd: () => {
        setLoadingAudioId(null);
        setSpeakingId(null);
      },
    });
  };

  return (
    <div
      className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 flex flex-col bg-panel bg-[radial-gradient(rgb(110_79_224/0.07)_1px,transparent_1px)] [background-size:18px_18px]"
      aria-live="polite"
    >
      {messages.length === 0 && (
        <>
          <span className="self-center text-[11px] font-semibold uppercase tracking-[0.08em] text-muted bg-white/90 backdrop-blur border border-line rounded-full px-3 py-1 my-2 shadow-xs">
            Today
          </span>
          <div className="m-auto text-center py-10 animate-fade-in">
            <div className="text-[34px] mb-2">👋</div>
            <p className="text-[13px] text-muted">No messages yet. Say hello!</p>
          </div>
        </>
      )}

      {messages.map((msg, i) => {
        const mine = isMine(msg);
        const prev = messages[i - 1];
        const next = messages[i + 1];
        const dateInfo = getDateDividerInfo(msg.createdAt);
        const prevDateInfo = prev ? getDateDividerInfo(prev.createdAt) : null;
        const nextDateInfo = next ? getDateDividerInfo(next.createdAt) : null;

        const showDateDivider =
          (i === 0 && !dateInfo) ||
          Boolean(dateInfo && (!prevDateInfo || dateInfo.key !== prevDateInfo.key));
        const dividerLabel = dateInfo?.label || 'Today';

        const sameDayAsPrev =
          (!dateInfo && !prevDateInfo) ||
          Boolean(dateInfo && prevDateInfo && dateInfo.key === prevDateInfo.key);
        const sameDayAsNext =
          (!dateInfo && !nextDateInfo) ||
          Boolean(dateInfo && nextDateInfo && dateInfo.key === nextDateInfo.key);

        const sameAsPrev = prev && sameDayAsPrev && prev.senderId === msg.senderId && isMine(prev) === mine;
        const sameAsNext = next && sameDayAsNext && next.senderId === msg.senderId && isMine(next) === mine;

        return (
          <React.Fragment key={msg.id}>
            {showDateDivider && (
              <span className="self-center text-[11px] font-semibold uppercase tracking-[0.08em] text-muted bg-white/90 backdrop-blur border border-line rounded-full px-3 py-1 my-2 shadow-xs">
                {dividerLabel}
              </span>
            )}
            <MessageBubble
              message={msg}
              isMe={mine}
              isFirstInGroup={!sameAsPrev}
              isLastInGroup={!sameAsNext}
              isSpeaking={speakingId === msg.id}
              isLoadingAudio={loadingAudioId === msg.id}
              onSpeak={() => handleSpeakMessage(msg)}
            />
          </React.Fragment>
        );
      })}

      {typingUserName && (
        <div className="flex items-end gap-2 mt-3 animate-bubble-in origin-bottom-left">
          <ChatAvatar name={typingUserName} size="sm" />
          <div className="bg-white border border-line shadow-xs rounded-[18px] rounded-bl-[6px] px-3.5 py-3 flex items-center gap-1" aria-label={`${typingUserName} is typing`}>
            <span className="w-1.5 h-1.5 rounded-full bg-brand-500 animate-typing-dot" />
            <span className="w-1.5 h-1.5 rounded-full bg-brand-500 animate-typing-dot [animation-delay:150ms]" />
            <span className="w-1.5 h-1.5 rounded-full bg-brand-500 animate-typing-dot [animation-delay:300ms]" />
          </div>
          <span className="text-[11px] text-subtle mb-1">{typingUserName} is typing</span>
        </div>
      )}

      <div ref={endRef} className="h-1 shrink-0" />
    </div>
  );
};
