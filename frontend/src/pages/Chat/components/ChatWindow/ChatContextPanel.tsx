import React from 'react';
import type { Conversation } from '../../../../types/chat';
import { StatusBadge } from '../../../../components/common';
import { useAuth } from '../../../../context/AuthContext';
import { LANGUAGE_OPTIONS } from '../../../../constants/languages';
import { RoleChip, ROLE_LABEL } from '../ChatAvatar';
import { paymentLabel } from './DeliveryContextBar';

export interface ChatContextPanelProps {
  conversation: Conversation;
}

const Row: React.FC<{ label: string; children: React.ReactNode; delay: number }> = ({ label, children, delay }) => (
  <div
    className="flex flex-col gap-[4px] pb-[12px] border-b border-[#18212C] animate-[rise_500ms_cubic-bezier(0.2,0.7,0.2,1)_backwards]"
    style={{ animationDelay: `${delay}ms` }}
  >
    <span className="text-[12px] text-muted">{label}</span>
    <span className="font-medium text-ink min-w-0 break-words">{children}</span>
  </div>
);

const SectionTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h3 className="font-sans text-[11px] font-normal text-muted uppercase tracking-[0.08em]">{children}</h3>
);

/** Right-hand panel (wide screens): who you are talking to and the shipment the chat is about. */
export const ChatContextPanel: React.FC<ChatContextPanelProps> = ({ conversation }) => {
  const { user } = useAuth();
  const languageLabel =
    LANGUAGE_OPTIONS.find((l) => l.code === (user?.preferredLanguage || 'en'))?.label ?? 'English';
  const payment = paymentLabel(conversation.codAmount);
  const role = conversation.participantType;

  return (
    <aside
      aria-label="Conversation details"
      className="hidden xl:flex w-[260px] 2xl:w-[300px] shrink-0 border-l border-line p-[20px] flex-col gap-[16px] overflow-y-auto"
    >
      <div key={conversation.id} className="flex flex-col gap-[16px]">
        {conversation.relatedDeliveryTracking && (
          <>
            <SectionTitle>Linked shipment</SectionTitle>
            <Row label="Tracking" delay={40}>
              <span className="font-mono">{conversation.relatedDeliveryTracking}</span>
            </Row>
            <Row label="Status" delay={80}>
              <StatusBadge status={conversation.deliveryStatus || 'Out for delivery'} size="sm" />
            </Row>
            {payment && (
              <Row label="Payment" delay={120}>
                {payment}
              </Row>
            )}
          </>
        )}

        <SectionTitle>Team member</SectionTitle>
        <Row label="Role" delay={160}>
          <RoleChip role={role} label={ROLE_LABEL[role] ?? 'Staff'} />
        </Row>
        <Row label="Phone" delay={200}>
          {conversation.participantPhone ? (
            <a
              href={`tel:${conversation.participantPhone.replace(/\s+/g, '')}`}
              className="font-mono text-ink hover:text-lime transition-colors"
            >
              {conversation.participantPhone}
            </a>
          ) : (
            <span className="text-muted font-normal">Not shared</span>
          )}
        </Row>
        <Row label="Status" delay={240}>
          {conversation.isOnline ? (
            <span className="inline-flex items-center gap-[6px] text-lime">
              <span className="relative flex w-[8px] h-[8px]" aria-hidden="true">
                <span className="absolute inset-0 rounded-full bg-lime animate-ping-soft" />
                <span className="relative w-[8px] h-[8px] rounded-full bg-lime" />
              </span>
              Online now
            </span>
          ) : (
            <span className="text-muted">Offline</span>
          )}
        </Row>
      </div>

      <p className="mt-auto p-[14px] rounded-xl bg-panel border border-line text-[12px] text-muted leading-[1.5]">
        Tap <span className="text-lime">Listen</span> on a message to hear it read aloud in{' '}
        <span className="text-ink-2">{languageLabel}</span>. Change the voice language from the menu above.
      </p>
    </aside>
  );
};
