import React, { useRef } from 'react';
import { SendHorizontal, Zap } from 'lucide-react';

export interface ChatComposerProps {
  value: string;
  quickReplies: string[];
  onChange: (value: string) => void;
  onSend: () => void;
}

export const ChatComposer: React.FC<ChatComposerProps> = ({
  value,
  quickReplies,
  onChange,
  onSend,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const canSend = Boolean(value.trim());

  const resizeTextarea = (el: HTMLTextAreaElement) => {
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  };

  const resetHeight = () => {
    if (textareaRef.current) textareaRef.current.style.height = '';
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    onChange(e.target.value);
    resizeTextarea(e.target);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (canSend) {
        onSend();
        resetHeight();
      }
    }
  };

  const handleQuickReply = (reply: string) => {
    onChange(reply);
    const el = textareaRef.current;
    if (el) {
      el.focus();
      requestAnimationFrame(() => resizeTextarea(el));
    }
  };

  const handleSendClick = () => {
    if (!canSend) return;
    onSend();
    resetHeight();
  };

  return (
    <div className="bg-panel px-3 sm:px-5 pt-2 pb-4 grid gap-2.5 shrink-0">
      {quickReplies.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
          {quickReplies.map((reply) => (
            <button
              key={reply}
              type="button"
              onClick={() => handleQuickReply(reply)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap h-8 rounded-full bg-white border border-line px-3 text-[12px] font-medium text-ink shadow-xs hover:border-brand-300 hover:text-brand-700 hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer shrink-0"
            >
              <Zap className="w-3 h-3 text-amber-500" />
              {reply}
            </button>
          ))}
        </div>
      )}

      <div className="flex items-end gap-2 rounded-[22px] bg-white border border-line shadow-sm pl-4 pr-1.5 py-1.5 focus-within:border-brand-300 focus-within:ring-4 focus-within:ring-brand-100 transition-all">
        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          placeholder="Write a message…"
          aria-label="Message"
          className="flex-1 resize-none bg-transparent text-ink placeholder:text-subtle py-2 text-[14px] leading-[1.5] max-h-[120px] min-h-[38px] outline-none"
        />

        <button
          type="button"
          disabled={!canSend}
          onClick={handleSendClick}
          aria-label="Send message"
          className={`group w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-all duration-200 ${
            canSend
              ? 'bg-brand-600 hover:bg-brand-700 text-white shadow-[0_6px_14px_-6px_rgb(110_79_224/0.9)] scale-100 cursor-pointer active:scale-90'
              : 'bg-canvas text-subtle scale-95 cursor-not-allowed'
          }`}
        >
          <SendHorizontal
            className={`w-[18px] h-[18px] transition-transform duration-200 ${canSend ? 'group-hover:translate-x-0.5' : ''}`}
          />
        </button>
      </div>
      <p className="hidden sm:block text-[10.5px] text-subtle px-2 -mt-1">
        <kbd className="font-sans font-semibold">Enter</kbd> to send · <kbd className="font-sans font-semibold">Shift + Enter</kbd> for a new line
      </p>
    </div>
  );
};
