import React from 'react';
import { Loader2, Square, Volume2 } from 'lucide-react';
import type { ChatMessage } from '../../../../types/chat';

export interface MessageBubbleProps {
  message: ChatMessage;
  isMe: boolean;
  isSpeaking?: boolean;
  isLoadingAudio?: boolean;
  onSpeak?: () => void;
}

export const MessageBubble: React.FC<MessageBubbleProps> = ({
  message,
  isMe,
  isSpeaking = false,
  isLoadingAudio = false,
  onSpeak,
}) => {
  return (
    <div
      className={`max-w-[min(520px,78%)] px-[13px] py-[9px] text-[14px] leading-[1.5] break-words border ${
        isMe
          ? 'self-end bg-[#0F2A2E] text-white border-[#0F2A2E] rounded-[16px_16px_4px_16px]'
          : 'self-start bg-white text-[#10201F] border-[#DDE5E3] rounded-[16px_16px_16px_4px]'
      }`}
    >
      <p className="m-0 whitespace-pre-wrap">{message.text}</p>
      <div className="mt-1 flex items-center justify-between gap-3">
        {!isMe && onSpeak ? (
          <button
            type="button"
            onClick={onSpeak}
            aria-label={isSpeaking ? 'Stop audio' : 'Listen to message'}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[#0F2A2E] transition-colors hover:bg-[#F2F5F4] cursor-pointer"
          >
            {isLoadingAudio ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : isSpeaking ? (
              <Square className="h-2.5 w-2.5 fill-current" />
            ) : (
              <Volume2 className="h-3 w-3" />
            )}
            <span>{isLoadingAudio ? 'Loading' : isSpeaking ? 'Stop' : 'Listen'}</span>
          </button>
        ) : (
          <span />
        )}
        <time className="block text-[11px] opacity-65 text-right">
          {message.timestamp}
          {isMe ? ' · Sent' : ''}
        </time>
      </div>
    </div>
  );
};
