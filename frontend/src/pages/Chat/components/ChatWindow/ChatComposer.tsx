import React, { useRef } from 'react';
import { ArrowRight, Zap } from 'lucide-react';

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
    <div className="px-[12px] sm:px-[20px] py-[14px] border-t border-line flex flex-col gap-[10px] shrink-0">
      {quickReplies.length > 0 && (
        <div
          className="flex gap-[6px] overflow-x-auto [scrollbar-width:none]"
          role="group"
          aria-label="Quick replies"
        >
          {quickReplies.map((reply) => (
            <button
              key={reply}
              type="button"
              onClick={() => handleQuickReply(reply)}
              className="inline-flex items-center gap-[6px] whitespace-nowrap min-h-[30px] rounded-lg border border-slate-200 px-[12px] text-[12px] text-muted hover:text-ink hover:bg-hover hover:border-line-strong transition-colors cursor-pointer shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
            >
              <Zap className="w-[12px] h-[12px] text-warn-ink" aria-hidden="true" />
              {reply}
            </button>
          ))}
        </div>
      )}

      <div className="flex items-end gap-[8px] rounded-xl bg-panel border border-line py-[6px] pr-[6px] pl-[14px] transition-[border-color,box-shadow] focus-within:border-line-strong focus-within:shadow-[0_0_0_3px_rgb(200_240_90/0.12)]">
        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          placeholder="Write a message…"
          aria-label="Message"
          className="flex-1 resize-none bg-transparent text-ink placeholder:text-subtle py-[8px] text-[14px] leading-[1.5] max-h-[120px] min-h-[40px] outline-none"
        />

        <button
          type="button"
          disabled={!canSend}
          onClick={handleSendClick}
          aria-label="Send message"
          className={`group w-[40px] h-[40px] rounded-[10px] flex items-center justify-center shrink-0 transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-brand-300 ${
            canSend
              ? 'bg-lime text-on-brand hover:bg-brand-800 cursor-pointer active:scale-90'
              : 'bg-hover text-muted cursor-not-allowed'
          }`}
        >
          <ArrowRight
            className={`w-[16px] h-[16px] transition-transform duration-200 ${canSend ? 'group-hover:translate-x-0.5' : ''}`}
            strokeWidth={2.2}
          />
        </button>
      </div>
      <p className="hidden sm:block text-[11px] text-muted px-[4px] -mt-[4px]">
        <kbd className="font-sans font-semibold">Enter</kbd> to send · <kbd className="font-sans font-semibold">Shift + Enter</kbd> for a new line
      </p>
    </div>
  );
};
