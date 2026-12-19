import React from 'react';
import { Check, CheckCheck, Loader2, Square, Volume2 } from 'lucide-react';
import type { ChatMessage } from '../../../../types/chat';

export interface MessageBubbleProps {
  message: ChatMessage;
  isMe: boolean;
  /** First / last message in a run from the same sender (controls the name line and spacing) */
  isFirstInGroup?: boolean;
  isLastInGroup?: boolean;
  isSpeaking?: boolean;
  isLoadingAudio?: boolean;
  onSpeak?: () => void;
}

/** Design: messages rise in (fade + 16px up) over half a second. */
export const MESSAGE_RISE = 'animate-[rise_500ms_cubic-bezier(0.2,0.7,0.2,1)_backwards]';

export const MessageBubble: React.FC<MessageBubbleProps> = ({
  message,
  isMe,
  isFirstInGroup = true,
  isSpeaking = false,
  isLoadingAudio = false,
  onSpeak,
}) => {
  return (
    <div
      className={`flex flex-col gap-[4px] max-w-full ${isMe ? 'items-end' : 'items-start'} ${
        isFirstInGroup ? 'mt-[14px]' : 'mt-[6px]'
      } ${MESSAGE_RISE}`}
    >
      {/* Who · when, like the design's meta line above every bubble */}
      <div className="flex items-center gap-[6px] text-[11px] text-muted min-h-[18px]">
        {isFirstInGroup && (
          <>
            <span className="truncate max-w-[180px]">{isMe ? 'You' : message.senderName || 'Unknown'}</span>
            <span aria-hidden="true">·</span>
          </>
        )}
        <time className="font-mono">{message.timestamp}</time>
        {isMe &&
          (message.read ? (
            <CheckCheck className="w-[14px] h-[14px] text-lime" aria-label="Read" />
          ) : (
            <Check className="w-[14px] h-[14px]" aria-label="Sent" />
          ))}
        {!isMe && onSpeak && (
          <button
            type="button"
            onClick={onSpeak}
            aria-label={isSpeaking ? 'Stop audio' : 'Listen to message'}
            className={`ml-[4px] inline-flex items-center gap-[4px] min-h-[22px] rounded-md px-[6px] text-[11px] font-medium transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-brand-300 ${
              isSpeaking || isLoadingAudio
                ? 'bg-lime text-on-brand'
                : 'text-lime hover:bg-[rgb(200_240_90/0.12)]'
            }`}
          >
            {isLoadingAudio ? (
              <Loader2 className="h-[12px] w-[12px] animate-spin" />
            ) : isSpeaking ? (
              <Square className="h-2.5 w-2.5 fill-current" />
            ) : (
              <Volume2 className="h-[12px] w-[12px]" />
            )}
            <span>{isLoadingAudio ? 'Loading' : isSpeaking ? 'Stop' : 'Listen'}</span>
            {isSpeaking && (
              <span className="flex items-end gap-px h-2.5 ml-[2px]" aria-hidden="true">
                <span className="w-0.5 bg-on-brand rounded-full animate-typing-dot h-full" />
                <span className="w-0.5 bg-on-brand rounded-full animate-typing-dot h-full [animation-delay:150ms]" />
                <span className="w-0.5 bg-on-brand rounded-full animate-typing-dot h-full [animation-delay:300ms]" />
              </span>
            )}
          </button>
        )}
      </div>

      <div
        className={`max-w-[min(560px,85%)] sm:max-w-[min(560px,70%)] px-[14px] py-[10px] text-[14px] leading-[1.45] whitespace-pre-wrap break-words ${
          isMe
            ? 'bg-lime text-on-brand rounded-[14px_4px_14px_14px]'
            : 'bg-hover text-ink rounded-[4px_14px_14px_14px]'
        }`}
      >
        {message.text}
      </div>
    </div>
  );
};
