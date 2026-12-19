import React, { useState } from 'react';
import {
  Phone,
  Navigation,
  MapPin,
  Package,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  Clock,
  Bike,
  ShieldCheck,
  Check,
  FileText,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { StatusBadge, Button } from '../common';
import type { Delivery, DeliveryStatus } from '../../types/delivery';

export interface RiderDeliveryCardProps {
  delivery: Delivery;
  onStatusUpdate: (deliveryId: string, newStatus: DeliveryStatus, note?: string) => Promise<void>;
  onOpenPOD: (delivery: Delivery) => void;
  onOpenFailureModal: (delivery: Delivery) => void;
}

/** Big, thumb-friendly action button height on phones */
const TALL = 'w-full min-h-[48px] text-[14px]';

export const RiderDeliveryCard: React.FC<RiderDeliveryCardProps> = ({
  delivery,
  onStatusUpdate,
  onOpenPOD,
  onOpenFailureModal,
}) => {
  const navigate = useNavigate();
  const [updating, setUpdating] = useState(false);

  const isCOD = ((delivery.codAmount ?? 0) > 0 || (delivery.amount ?? 0) > 0) && delivery.paymentStatus !== 'Paid';
  const codAmount = delivery.codAmount ?? delivery.amount ?? 0;

  const fullAddress = [
    delivery.deliveryAddress,
    delivery.city,
    delivery.pincode,
  ].filter(Boolean).join(', ');

  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddress || delivery.deliveryAddress)}`;

  const handleQuickStatus = async (status: DeliveryStatus, note?: string) => {
    try {
      setUpdating(true);
      await onStatusUpdate(delivery.id, status, note);
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="card-lift bg-surface rounded-2xl border border-line overflow-hidden flex flex-col">
      {/* 1. Header: Tracking number & Status badge */}
      <div className="px-4 pt-4 pb-3 flex items-start justify-between gap-3 border-b border-line bg-panel">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono font-medium text-ink text-[13px] tracking-tight">
              #{delivery.trackingNumber}
            </span>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[rgb(139_152_169/0.16)] text-ink-2">
              {delivery.packageType || 'Standard'}
            </span>
          </div>
          <div className="text-[12px] text-muted flex items-center gap-1 mt-1">
            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Scheduled: {String(delivery.scheduledDate || delivery.date || 'Today')}</span>
          </div>
        </div>
        <StatusBadge status={delivery.status} size="sm" />
      </div>

      {/* 2. Customer & Address Details */}
      <div className="p-4 space-y-3 flex-1">
        <div>
          <div className="text-[11px] uppercase font-semibold tracking-wider text-muted mb-1">
            Deliver To
          </div>
          <h3 className="font-head font-semibold text-ink text-[17px] leading-snug">
            {delivery.customerName}
          </h3>
          <div className="flex items-start gap-1.5 text-[13px] text-ink-2 mt-1.5">
            <MapPin className="w-4 h-4 text-warn shrink-0 mt-0.5" aria-hidden="true" />
            <span className="leading-relaxed">
              {delivery.deliveryAddress}
              {(delivery.city || delivery.pincode) && (
                <span className="text-muted block text-[12px]">
                  {[delivery.city, delivery.pincode].filter(Boolean).join(' - ')}
                </span>
              )}
            </span>
          </div>
        </div>

        {/* Customer instruction note if present */}
        {(delivery.notes || delivery.itemDescription) && (
          <div className="text-[12px] bg-[rgb(255_159_67/0.1)] text-warn-ink p-2.5 rounded-xl flex items-start gap-2">
            <FileText className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="leading-snug">
              <span className="font-semibold">Instructions: </span>
              {delivery.notes || delivery.itemDescription}
            </div>
          </div>
        )}

        {/* 3. Call & Map Quick Navigation Row */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          {delivery.customerPhone ? (
            <a
              href={`tel:${delivery.customerPhone}`}
              className="min-h-[44px] flex items-center justify-center gap-1.5 px-3 rounded-xl bg-[rgb(90_180_255/0.14)] hover:bg-[rgb(90_180_255/0.22)] text-info-ink font-semibold text-[13px] transition-colors active:scale-[0.98] outline-none focus-visible:ring-4 focus-visible:ring-[rgb(90_180_255/0.25)]"
            >
              <Phone className="w-4 h-4" aria-hidden="true" />
              <span>Call Customer</span>
            </a>
          ) : (
            <button
              type="button"
              disabled
              className="min-h-[44px] flex items-center justify-center gap-1.5 px-3 rounded-xl bg-panel text-muted font-medium text-[13px] border border-line cursor-not-allowed"
            >
              <Phone className="w-4 h-4" aria-hidden="true" />
              <span>No Phone</span>
            </button>
          )}

          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] flex items-center justify-center gap-1.5 px-3 rounded-xl bg-[rgb(200_240_90/0.12)] hover:bg-[rgb(200_240_90/0.2)] text-lime font-semibold text-[13px] transition-colors active:scale-[0.98] outline-none focus-visible:ring-4 focus-visible:ring-brand-100"
          >
            <Navigation className="w-4 h-4" aria-hidden="true" />
            <span>Open Maps</span>
          </a>
        </div>

        {/* 4. Payment / COD Badge */}
        <div className="pt-1">
          {isCOD ? (
            <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[rgb(255_159_67/0.1)] border border-[rgb(255_159_67/0.25)]">
              <div className="flex items-center gap-2.5">
                <div className="w-[34px] h-[34px] rounded-lg bg-warn text-on-brand flex items-center justify-center font-bold text-[10px]">
                  COD
                </div>
                <div>
                  <div className="text-[11px] uppercase font-semibold text-warn-ink">Collect Cash</div>
                  <div className="font-head text-[18px] font-semibold text-ink leading-tight tabular-nums">
                    ₹{codAmount.toLocaleString()}
                  </div>
                </div>
              </div>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[rgb(255_159_67/0.15)] text-warn-ink whitespace-nowrap">
                Pending Payment
              </span>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[rgb(200_240_90/0.08)] border border-[rgb(200_240_90/0.2)]">
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-lime" strokeWidth={3} aria-hidden="true" />
                <span className="text-[13px] font-semibold text-ink">Prepaid Online</span>
              </div>
              <span className="text-[12px] font-medium text-lime">₹0 To Collect</span>
            </div>
          )}
        </div>
      </div>

      {/* 5. Rider Action Flow Buttons */}
      <div className="p-4 pt-3 bg-panel border-t border-line mt-auto space-y-2">
        {delivery.status === 'Assigned' && (
          <Button
            variant="primary"
            className={TALL}
            disabled={updating}
            leftIcon={<Package className="w-4 h-4" />}
            onClick={() => handleQuickStatus('Picked Up', 'Package picked up by rider from hub')}
          >
            {updating ? 'Updating...' : 'Pick Up Package'}
          </Button>
        )}

        {delivery.status === 'Picked Up' && (
          <Button
            variant="primary"
            className={TALL}
            disabled={updating}
            leftIcon={<Bike className="w-4 h-4" />}
            onClick={() => handleQuickStatus('Out for Delivery', 'Rider is out for delivery')}
          >
            {updating ? 'Updating...' : 'Start Delivery (Out for Delivery)'}
          </Button>
        )}

        {delivery.status === 'Out for Delivery' && (
          <div className="space-y-2">
            <Button
              variant="primary"
              className={TALL}
              disabled={updating}
              leftIcon={<ShieldCheck className="w-5 h-5" />}
              onClick={() => onOpenPOD(delivery)}
            >
              Complete Delivery (OTP / Sign)
            </Button>

            <Button
              variant="outline"
              size="sm"
              className="w-full min-h-[44px] text-danger-ink hover:text-danger-ink border-[rgb(255_107_107/0.35)] hover:border-danger"
              disabled={updating}
              leftIcon={<AlertTriangle className="w-3.5 h-3.5" />}
              onClick={() => onOpenFailureModal(delivery)}
            >
              Unable to Deliver / Issue
            </Button>
          </div>
        )}

        {delivery.status === 'Delivered' && (
          <div className="flex items-center justify-center gap-2 min-h-[44px] px-3 rounded-xl bg-[rgb(200_240_90/0.12)] text-lime font-semibold text-[13px]">
            <CheckCircle2 className="w-4 h-4 animate-pop" aria-hidden="true" />
            <span>Delivered Successfully</span>
          </div>
        )}

        {delivery.status === 'Failed' && (
          <div className="space-y-2">
            <div className="flex items-center justify-center gap-2 min-h-[40px] px-3 rounded-xl bg-[rgb(255_107_107/0.15)] text-danger-ink font-semibold text-[13px]">
              <AlertTriangle className="w-4 h-4" aria-hidden="true" />
              <span>Delivery Failed</span>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="w-full min-h-[44px]"
              disabled={updating}
              onClick={() => handleQuickStatus('Out for Delivery', 'Rider retrying delivery')}
            >
              Retry Delivery
            </Button>
          </div>
        )}

        {/* View full details link */}
        <button
          type="button"
          onClick={() => navigate(`/deliveries/${delivery.id}`)}
          className="w-full min-h-[40px] flex items-center justify-center gap-1 text-[12px] font-medium text-muted hover:text-lime transition-colors cursor-pointer rounded-lg outline-none focus-visible:ring-4 focus-visible:ring-brand-100"
        >
          <span>View order timeline & details</span>
          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
