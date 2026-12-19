import React from 'react';
import { MessagesSquare } from 'lucide-react';

export const EmptyChatState: React.FC = () => {
  return (
    <div className="m-auto text-center p-[32px] max-w-sm animate-rise">
      <div className="relative w-[80px] h-[80px] mx-auto mb-[20px]">
        <span
          className="absolute inset-0 rounded-2xl bg-[rgb(200_240_90/0.12)] rotate-6 animate-pop [animation-delay:150ms]"
          aria-hidden="true"
        />
        <span className="absolute inset-0 rounded-2xl bg-lime text-on-brand flex items-center justify-center shadow-[0_18px_40px_-20px_rgb(200_240_90/0.6)] animate-pop">
          <MessagesSquare className="w-[36px] h-[36px]" aria-hidden="true" />
        </span>
      </div>
      <h2 className="font-head text-ink text-[20px] font-semibold mb-[6px] tracking-[-0.02em]">Your messages</h2>
      <p className="text-[13px] text-muted leading-relaxed">
        Pick a conversation on the left, or tap the <span className="font-semibold text-lime">new chat</span> button
        to message someone on your team.
      </p>
    </div>
  );
};
