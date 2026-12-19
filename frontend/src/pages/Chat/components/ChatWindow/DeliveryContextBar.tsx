import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Package, IndianRupee } from 'lucide-react';
import type { Conversation } from '../../../../types/chat';
import { StatusBadge } from '../../../../components/common';
import { deliveryLink } from './ChatHeader';

export interface DeliveryContextBarProps {
  conversation: Conversation;
}

/** How the chat's delivery is paid, from the COD amount the API sends. */
export const paymentLabel = (codAmount?: number | null): string | null => {
  if (typeof codAmount !== 'number') return null;
  return codAmount > 0 ? `₹${codAmount.toLocaleString('en-IN')} COD` : 'Prepaid';
};

/**
 * The delivery this chat is about, pinned under the header. On wide screens the
 * same details sit in the conversation's side panel instead, so this hides at xl.
 */
export const DeliveryContextBar: React.FC<DeliveryContextBarProps> = ({ conversation }) => {
  if (!conversation.relatedDeliveryTracking) return null;

  const statusLabel = conversation.deliveryStatus || 'Out for delivery';

  return (
    <div className="px-[12px] sm:px-[20px] pt-[12px] shrink-0 xl:hidden">
      <div
        key={conversation.id}
        className="flex items-center gap-[12px] rounded-xl bg-panel border border-line px-[12px] py-[10px] animate-[rise_500ms_cubic-bezier(0.2,0.7,0.2,1)_backwards]"
      >
        <span className="w-[36px] h-[36px] rounded-[10px] bg-[rgb(90_180_255/0.14)] text-info-ink flex items-center justify-center shrink-0">
          <Package className="w-[18px] h-[18px]" aria-hidden="true" />
        </span>
        <div className="flex-1 min-w-0 flex items-center gap-x-[10px] gap-y-[4px] flex-wrap text-[12px]">
          <span className="font-mono text-[13px] font-medium text-ink">{conversation.relatedDeliveryTracking}</span>
          <StatusBadge status={statusLabel} size="sm" />
          {typeof conversation.codAmount === 'number' && (
            <span className="inline-flex items-center gap-0.5 text-muted">
              <IndianRupee className="w-[12px] h-[12px]" aria-hidden="true" />
              {conversation.codAmount > 0
                ? `${conversation.codAmount.toLocaleString('en-IN')} to collect`
                : 'Prepaid'}
            </span>
          )}
        </div>
        <Link
          to={deliveryLink(conversation)}
          className="sm:hidden group inline-flex items-center gap-[4px] h-[36px] px-[12px] rounded-lg bg-surface border border-slate-200 hover:bg-hover text-[12px] font-semibold text-lime transition-colors shrink-0"
        >
          Order
          <ArrowUpRight className="w-[14px] h-[14px] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
};
