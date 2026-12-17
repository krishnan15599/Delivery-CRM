import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Package, IndianRupee } from 'lucide-react';
import type { Conversation } from '../../../../types/chat';

export interface DeliveryContextBarProps {
  conversation: Conversation;
}

const getStatusBadgeClasses = (status?: string): string => {
  const s = (status || '').toLowerCase();
  if (s.includes('delivered') || s.includes('completed')) return 'bg-[#DDF3E7] text-[#1E8E5A]';
  if (s.includes('fail') || s.includes('cancel')) return 'bg-[#FADFDF] text-[#C23B3B]';
  if (s.includes('await') || s.includes('pend')) return 'bg-[#FCEFCF] text-[#A66A00]';
  return 'bg-[#E0EAFB] text-[#2563C9]';
};

/** The delivery this chat is about, pinned under the header. */
export const DeliveryContextBar: React.FC<DeliveryContextBarProps> = ({ conversation }) => {
  if (!conversation.relatedDeliveryTracking) return null;

  const statusLabel = conversation.deliveryStatus || 'Out for delivery';
  const orderLink = conversation.relatedDeliveryId
    ? `/deliveries/${conversation.relatedDeliveryId}`
    : '/deliveries';

  return (
    <div className="px-3 sm:px-5 pt-3 shrink-0">
      <div
        key={conversation.id}
        className="flex items-center gap-3 rounded-2xl bg-white border border-line shadow-xs px-3 py-2.5 animate-rise-in"
      >
        <span className="w-9 h-9 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
          <Package className="w-[18px] h-[18px]" />
        </span>
        <div className="flex-1 min-w-0 flex items-center gap-x-2.5 gap-y-1 flex-wrap text-[12px]">
          <span className="font-mono font-bold text-[13px] text-ink">{conversation.relatedDeliveryTracking}</span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getStatusBadgeClasses(
              statusLabel
            )}`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
            {statusLabel}
          </span>
          {typeof conversation.codAmount === 'number' && (
            <span className="inline-flex items-center gap-0.5 text-muted">
              <IndianRupee className="w-3 h-3" />
              {conversation.codAmount > 0
                ? `${conversation.codAmount.toLocaleString('en-IN')} to collect`
                : 'Prepaid'}
            </span>
          )}
        </div>
        <Link
          to={orderLink}
          className="group inline-flex items-center gap-1 h-8 px-3 rounded-full bg-canvas hover:bg-brand-50 text-[12px] font-semibold text-brand-700 transition-colors shrink-0"
        >
          <span className="hidden sm:inline">View order</span>
          <span className="sm:hidden">Order</span>
          <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </Link>
      </div>
    </div>
  );
};
