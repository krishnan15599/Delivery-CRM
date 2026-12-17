import React from 'react';
import { Check, CheckCheck, Loader2, Square, Volume2 } from 'lucide-react';
import type { ChatMessage } from '../../../../types/chat';
import { ChatAvatar } from '../ChatAvatar';

export interface MessageBubbleProps {
  message: ChatMessage;
  isMe: boolean;
  /** First / last message in a run from the same sender (controls corners, spacing, avatar) */
  isFirstInGroup?: boolean;
  isLastInGroup?: boolean;
  isSpeaking?: boolean;
  isLoadingAudio?: boolean;
  onSpeak?: () => void;
}

export const MessageBubble: React.FC<MessageBubbleProps> = ({
  message,
  isMe,
  isFirstInGroup = true,
  isLastInGroup = true,
  isSpeaking = false,
  isLoadingAudio = false,
  onSpeak,
}) => {
  return (
    <div
      className={`flex items-end gap-2 max-w-full ${isMe ? 'justify-end' : 'justify-start'} ${
        isFirstInGroup ? 'mt-3' : 'mt-1'
      }`}
    >
      {/* Their avatar sits beside the last bubble of a run */}
      {!isMe &&
        (isLastInGroup ? (
          <ChatAvatar name={message.senderName || '?'} size="sm" className="mb-0.5" />
        ) : (
          <span className="w-7 shrink-0" aria-hidden="true" />
        ))}

      <div
        className={`group/bubble relative max-w-[min(520px,76%)] px-3.5 py-2.5 text-[14px] leading-[1.5] break-words animate-bubble-in ${
          isMe
            ? `origin-bottom-right bg-linear-to-br from-brand-500 to-brand-700 text-white shadow-[0_6px_16px_-8px_rgb(110_79_224/0.7)] rounded-[18px] ${
                isLastInGroup ? 'rounded-br-[6px]' : ''
              }`
            : `origin-bottom-left bg-white text-ink border border-line shadow-xs rounded-[18px] ${
                isLastInGroup ? 'rounded-bl-[6px]' : ''
              }`
        }`}
      >
        <p className="m-0 whitespace-pre-wrap">{message.text}</p>

        <div className={`mt-1 flex items-center gap-3 ${isMe ? 'justify-end' : 'justify-between'}`}>
          {!isMe && onSpeak && (
            <button
              type="button"
              onClick={onSpeak}
              aria-label={isSpeaking ? 'Stop audio' : 'Listen to message'}
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 -ml-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                isSpeaking || isLoadingAudio
                  ? 'bg-brand-600 text-white'
                  : 'text-brand-600 hover:bg-brand-50'
              }`}
            >
              {isLoadingAudio ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : isSpeaking ? (
                <Square className="h-2.5 w-2.5 fill-current" />
              ) : (
                <Volume2 className="h-3 w-3" />
              )}
              <span>{isLoadingAudio ? 'Loading' : isSpeaking ? 'Stop' : 'Listen'}</span>
              {isSpeaking && (
                <span className="flex items-end gap-px h-2.5 ml-0.5" aria-hidden="true">
                  <span className="w-0.5 bg-white rounded-full animate-typing-dot h-full" />
                  <span className="w-0.5 bg-white rounded-full animate-typing-dot h-full [animation-delay:150ms]" />
                  <span className="w-0.5 bg-white rounded-full animate-typing-dot h-full [animation-delay:300ms]" />
                </span>
              )}
            </button>
          )}
          <span className={`inline-flex items-center gap-1 text-[10.5px] ${isMe ? 'text-white/75' : 'text-subtle'}`}>
            <time>{message.timestamp}</time>
            {isMe &&
              (message.read ? (
                <CheckCheck className="w-3.5 h-3.5 text-white" aria-label="Read" />
              ) : (
                <Check className="w-3.5 h-3.5" aria-label="Sent" />
              ))}
          </span>
        </div>
      </div>
    </div>
  );
};
