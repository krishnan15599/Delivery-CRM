import React, { useEffect, useRef, useState } from 'react';
import type { ChatMessage } from '../../../../types/chat';
import { MessageBubble } from './MessageBubble';
import { useAuth } from '../../../../context/AuthContext';
import { createSpeechController } from '../../../../utils/speechUtils';

export interface MessageListProps {
  messages: ChatMessage[];
  currentUserId: string;
  typingUserName: string | null;
}

export const MessageList: React.FC<MessageListProps> = ({
  messages,
  currentUserId,
  typingUserName,
}) => {
  const { user } = useAuth();
  const endRef = useRef<HTMLDivElement>(null);
  const speechRef = useRef<ReturnType<typeof createSpeechController> | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);

  if (!speechRef.current) {
    speechRef.current = createSpeechController();
  }

  useEffect(() => {
    return () => {
      speechRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, typingUserName]);

  const handleSpeakMessage = async (msg: ChatMessage) => {
    const controller = speechRef.current;
    if (!controller) return;

    if (speakingId === msg.id || loadingAudioId === msg.id) {
      controller.stop();
      setSpeakingId(null);
      setLoadingAudioId(null);
      return;
    }

    await controller.speak(msg.text, {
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
      className="flex-1 overflow-y-auto p-3.5 sm:p-5 flex flex-col gap-1.5 bg-[#F2F5F4]"
      aria-live="polite"
    >
      <span className="self-center text-[12px] text-[#5E716F] bg-white border border-[#DDE5E3] rounded-full px-3 py-0.5 my-2">
        Today
      </span>

      {messages.map((msg) => (
        <MessageBubble
          key={msg.id}
          message={msg}
          isMe={msg.senderId === currentUserId || msg.senderProfileId === currentUserId}
          isSpeaking={speakingId === msg.id}
          isLoadingAudio={loadingAudioId === msg.id}
          onSpeak={() => handleSpeakMessage(msg)}
        />
      ))}

      {typingUserName && (
        <div className="self-start text-[#5E716F] text-[13px] px-1.5 py-0.5">
          {typingUserName} is typing…
        </div>
      )}

      <div ref={endRef} />
    </div>
  );
};
