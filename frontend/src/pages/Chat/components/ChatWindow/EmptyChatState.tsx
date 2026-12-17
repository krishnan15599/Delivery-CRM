import React from 'react';
import { MessagesSquare } from 'lucide-react';

export const EmptyChatState: React.FC = () => {
  return (
    <div className="m-auto text-center p-8 max-w-sm animate-rise-in">
      <div className="relative w-24 h-24 mx-auto mb-5">
        <span className="absolute inset-0 rounded-[28px] bg-brand-100 rotate-6" aria-hidden="true" />
        <span className="absolute inset-0 rounded-[28px] bg-linear-to-br from-brand-500 to-brand-700 text-white flex items-center justify-center shadow-[0_16px_32px_-12px_rgb(110_79_224/0.7)]">
          <MessagesSquare className="w-10 h-10" />
        </span>
      </div>
      <h2 className="text-ink text-[20px] font-extrabold font-head mb-1.5 tracking-tight">Your messages</h2>
      <p className="text-[13px] text-muted leading-relaxed">
        Pick a conversation on the left, or tap the <span className="font-semibold text-brand-700">new chat</span> button
        to message someone on your team.
      </p>
    </div>
  );
};
