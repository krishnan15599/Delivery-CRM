import React, { useEffect, useRef, useState } from 'react';
import type { ChatMessage } from '../../../../types/chat';
import { MessageBubble, MESSAGE_RISE } from './MessageBubble';
import { useAuth } from '../../../../context/AuthContext';
import { createSpeechController } from '../../../../utils/speechUtils';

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

/** Day separator pill (design: centred, 11px, panel fill) */
const DIVIDER =
  'self-center text-[11px] text-muted px-[10px] py-[4px] rounded-full bg-panel border border-line my-[8px] animate-pop';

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
    <div className="flex-1 min-h-0 overflow-y-auto px-[12px] sm:px-[20px] pt-[12px] pb-[20px] flex flex-col" aria-live="polite">
      {messages.length === 0 && (
        <>
          <span className={DIVIDER}>Today</span>
          <div className="m-auto text-center py-[40px] flex flex-col items-center gap-[12px] animate-rise">
            <span
              className="w-[56px] h-[56px] rounded-2xl bg-panel border border-line flex items-center justify-center text-[26px] animate-pop [animation-delay:200ms]"
              aria-hidden="true"
            >
              👋
            </span>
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
            {showDateDivider && <span className={DIVIDER}>{dividerLabel}</span>}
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
        <div className={`flex flex-col items-start gap-[4px] mt-[14px] ${MESSAGE_RISE}`} role="status">
          <span className="text-[11px] text-muted">{typingUserName} is typing</span>
          <span className="bg-hover rounded-[4px_14px_14px_14px] px-[14px] py-[12px] flex items-center gap-[4px]" aria-hidden="true">
            <span className="w-[6px] h-[6px] rounded-full bg-lime animate-typing-dot" />
            <span className="w-[6px] h-[6px] rounded-full bg-lime animate-typing-dot [animation-delay:150ms]" />
            <span className="w-[6px] h-[6px] rounded-full bg-lime animate-typing-dot [animation-delay:300ms]" />
          </span>
        </div>
      )}

      <div ref={endRef} className="h-1 shrink-0" />
    </div>
  );
};
