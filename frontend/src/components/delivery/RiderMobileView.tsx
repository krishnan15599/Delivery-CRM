import React, { useState, useMemo } from 'react';
import {
  Bike,
  Package,
  CheckCircle2,
  RefreshCw,
  Search,
  IndianRupee,
} from 'lucide-react';
import { RiderDeliveryCard } from './RiderDeliveryCard';
import { ProofOfDeliveryModal } from './ProofOfDeliveryModal';
import { Modal, FormField, Select, Button, EmptyState, Skeleton, useToast } from '../common';
import type { Delivery, DeliveryStatus } from '../../types/delivery';

export interface RiderMobileViewProps {
  deliveries: Delivery[];
  loading: boolean;
  onRefresh: () => void;
  onStatusUpdate: (deliveryId: string, newStatus: DeliveryStatus, note?: string) => Promise<void>;
}

const FAILURE_REASONS = [
  'Customer unavailable / Phone not reachable',
  'Customer requested reschedule to another day',
  'Incorrect / incomplete delivery address',
  'Customer refused package / cancelled order',
  'Premises locked / entry denied',
  'Cash on Delivery payment not ready',
  'Other issue',
];

export const RiderMobileView: React.FC<RiderMobileViewProps> = ({
  deliveries,
  loading,
  onRefresh,
  onStatusUpdate,
}) => {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<'to_deliver' | 'completed' | 'all'>('to_deliver');
  const [search, setSearch] = useState('');

  // Modals state
  const [podDelivery, setPodDelivery] = useState<Delivery | null>(null);
  const [failureDelivery, setFailureDelivery] = useState<Delivery | null>(null);
  const [failureReason, setFailureReason] = useState(FAILURE_REASONS[0]);
  const [failureCustomNote, setFailureCustomNote] = useState('');
  const [submittingFailure, setSubmittingFailure] = useState(false);

  // Compute metrics for the rider
  const metrics = useMemo(() => {
    let toDeliver = 0;
    let completed = 0;
    let failed = 0;
    let pendingCOD = 0;

    deliveries.forEach((d) => {
      if (['Order Created', 'Received at Hub', 'Ready for Dispatch', 'Assigned', 'Picked Up', 'Out for Delivery'].includes(d.status)) {
        toDeliver += 1;
        if (d.paymentStatus !== 'Paid') {
          pendingCOD += d.codAmount || d.amount || 0;
        }
      } else if (d.status === 'Delivered') {
        completed += 1;
      } else if (['Failed', 'Returned to Hub', 'Returned to Merchant'].includes(d.status)) {
        failed += 1;
      }
    });

    return { toDeliver, completed, failed, pendingCOD };
  }, [deliveries]);

  // Filtered deliveries based on Tab and Search
  const filteredDeliveries = useMemo(() => {
    return deliveries.filter((d) => {
      // Tab check
      if (activeTab === 'to_deliver') {
        if (!['Order Created', 'Received at Hub', 'Ready for Dispatch', 'Assigned', 'Picked Up', 'Out for Delivery'].includes(d.status)) {
          return false;
        }
      } else if (activeTab === 'completed') {
        if (d.status !== 'Delivered') return false;
      }

      // Search check
      if (!search.trim()) return true;
      const query = search.toLowerCase();
      const matchTracking = d.trackingNumber?.toLowerCase().includes(query);
      const matchCustomer = d.customerName?.toLowerCase().includes(query);
      const matchAddress = d.deliveryAddress?.toLowerCase().includes(query);
      const matchPhone = d.customerPhone?.toLowerCase().includes(query);
      return matchTracking || matchCustomer || matchAddress || matchPhone;
    });
  }, [deliveries, activeTab, search]);

  const handleConfirmPOD = async (podData: {
    otp: string;
    signatureUrl?: string;
    photoUrl?: string;
    notes?: string;
  }) => {
    if (!podDelivery) return;
    try {
      await onStatusUpdate(
        podDelivery.id,
        'Delivered',
        podData.notes || `Delivered with OTP verification. Recipient confirmed.`
      );
      toast.success(`Order #${podDelivery.trackingNumber} marked as Delivered!`);
      setPodDelivery(null);
    } catch {
      toast.error('Failed to confirm delivery proof');
    }
  };

  const handleConfirmFailure = async () => {
    if (!failureDelivery) return;
    try {
      setSubmittingFailure(true);
      const fullNote = failureCustomNote.trim()
        ? `${failureReason} - ${failureCustomNote.trim()}`
        : failureReason;
      await onStatusUpdate(failureDelivery.id, 'Failed', fullNote);
      toast.success(`Order #${failureDelivery.trackingNumber} marked as Failed.`);
      setFailureDelivery(null);
      setFailureCustomNote('');
    } catch {
      toast.error('Failed to update status');
    } finally {
      setSubmittingFailure(false);
    }
  };

  const tabs: { key: typeof activeTab; label: string; count?: number }[] = [
    { key: 'to_deliver', label: 'To Deliver', count: metrics.toDeliver },
    { key: 'completed', label: 'Completed', count: metrics.completed },
    { key: 'all', label: `All (${deliveries.length})` },
  ];

  const metricTiles = [
    { label: 'To Deliver', value: String(metrics.toDeliver), icon: Package, tone: 'text-info-ink', dot: 'bg-info' },
    { label: 'Delivered', value: String(metrics.completed), icon: CheckCircle2, tone: 'text-lime', dot: 'bg-lime' },
    {
      label: 'Collect COD',
      value: `₹${metrics.pendingCOD.toLocaleString()}`,
      icon: IndianRupee,
      tone: 'text-warn-ink',
      dot: 'bg-warn',
    },
  ];

  return (
    <div className="space-y-4 max-w-4xl mx-auto pb-16">
      {/* 1. Header & Summary Bar */}
      <div className="bg-surface border border-line rounded-2xl p-4 sm:p-5 relative overflow-hidden">
        {/* Soft lime glow */}
        <div
          className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-[rgb(200_240_90/0.08)] blur-2xl pointer-events-none"
          aria-hidden="true"
        />

        <div className="flex items-center justify-between gap-3 relative mb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-[44px] h-[44px] rounded-xl bg-lime text-on-brand flex items-center justify-center shrink-0">
              <Bike className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="font-head text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-ink leading-tight">
                Rider Deliveries
              </h1>
              <p className="text-[12px] text-muted">Your assigned route for today</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Refresh deliveries"
            className="w-[44px] h-[44px] shrink-0 flex items-center justify-center rounded-xl bg-panel border border-slate-200 text-ink hover:bg-hover hover:border-line-strong active:scale-95 transition-all cursor-pointer disabled:opacity-50 outline-none focus-visible:ring-4 focus-visible:ring-brand-100"
            title="Refresh list"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* 3 Metric Tiles */}
        <div className="grid grid-cols-3 gap-2.5 relative">
          {metricTiles.map(({ label, value, icon: Icon, tone, dot }, i) => (
            <div
              key={label}
              className="animate-rise bg-panel rounded-xl p-3 border border-line min-w-0"
              style={{ animationDelay: `${80 + i * 70}ms` }}
            >
              <div className={`text-[11px] font-medium flex items-center gap-1.5 ${tone}`}>
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </div>
              <div className="font-head text-[22px] font-semibold text-ink mt-1 leading-none truncate tabular-nums">
                {value}
              </div>
              <span className="mt-2.5 block h-[3px] rounded-sm bg-slate-200 overflow-hidden" aria-hidden="true">
                <span
                  className={`block h-full w-full origin-left animate-grow-x ${dot}`}
                  style={{ animationDelay: `${160 + i * 70}ms` }}
                />
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* 2. Search & Segmented Filter Tabs */}
      <div className="space-y-3">
        {/* Quick Search */}
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-muted">
            <Search className="w-4 h-4" aria-hidden="true" />
          </div>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search your deliveries"
            placeholder="Search tracking #, customer name, street..."
            className="w-full h-[44px] pl-10 pr-16 bg-panel border border-slate-200 rounded-xl text-[14px] text-ink placeholder:text-subtle transition-colors hover:border-line-strong focus:outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-100"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute inset-y-0 right-0 px-3.5 flex items-center text-[12px] font-semibold text-muted hover:text-ink cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        {/* Segmented Filter Control */}
        <div role="group" aria-label="Show deliveries" className="seg-tabs flex-nowrap">
          {tabs.map(({ key, label, count }) => {
            const on = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={on}
                onClick={() => setActiveTab(key)}
                className={`flex-1 min-h-[44px] px-2 rounded-[9px] text-[13px] transition-colors flex items-center justify-center gap-1.5 cursor-pointer outline-none focus-visible:ring-4 focus-visible:ring-brand-100 ${
                  on ? 'bg-lime text-on-brand font-semibold' : 'text-[#A3AFBF] hover:text-ink font-medium'
                }`}
              >
                <span className="truncate">{label}</span>
                {count !== undefined && count > 0 && (
                  <span
                    className={`text-[11px] px-1.5 rounded-full font-semibold tabular-nums ${
                      on ? 'bg-[rgb(10_14_19/0.16)] text-on-brand' : 'bg-slate-200 text-ink-2'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Deliveries Card List */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Skeleton className="h-64 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      ) : filteredDeliveries.length === 0 ? (
        <div className="bg-surface rounded-2xl p-8 border border-line text-center">
          <EmptyState
            title={
              activeTab === 'to_deliver'
                ? 'No Pending Deliveries'
                : activeTab === 'completed'
                ? 'No Deliveries Completed Yet'
                : 'No Deliveries Found'
            }
            description={
              activeTab === 'to_deliver'
                ? 'You are all caught up! No active parcels waiting to be delivered.'
                : 'Deliveries will appear here as you mark them completed.'
            }
          />
        </div>
      ) : (
        <div key={activeTab} className="list-stagger grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredDeliveries.map((delivery) => (
            <RiderDeliveryCard
              key={delivery.id}
              delivery={delivery}
              onStatusUpdate={onStatusUpdate}
              onOpenPOD={(d) => setPodDelivery(d)}
              onOpenFailureModal={(d) => setFailureDelivery(d)}
            />
          ))}
        </div>
      )}

      {/* 4. Proof of Delivery (POD) Modal */}
      {podDelivery && (
        <ProofOfDeliveryModal
          isOpen={Boolean(podDelivery)}
          onClose={() => setPodDelivery(null)}
          delivery={podDelivery}
          onConfirmDelivery={handleConfirmPOD}
        />
      )}

      {/* 5. Delivery Issue / Failure Modal */}
      {failureDelivery && (
        <Modal
          isOpen={Boolean(failureDelivery)}
          onClose={() => setFailureDelivery(null)}
          title="Report Delivery Issue"
          description={`Order #${failureDelivery.trackingNumber} for ${failureDelivery.customerName}`}
          footer={
            <div className="flex items-center justify-end gap-2 w-full">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setFailureDelivery(null)}
                disabled={submittingFailure}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={handleConfirmFailure}
                disabled={submittingFailure}
              >
                {submittingFailure ? 'Submitting...' : 'Confirm Delivery Failed'}
              </Button>
            </div>
          }
        >
          <div className="space-y-4 py-2">
            <FormField label="Reason for failure" required>
              <Select
                value={failureReason}
                onChange={(e) => setFailureReason(e.target.value)}
                options={FAILURE_REASONS.map((r) => ({ value: r, label: r }))}
              />
            </FormField>

            <FormField label="Additional Details / Notes (Optional)">
              <textarea
                value={failureCustomNote}
                onChange={(e) => setFailureCustomNote(e.target.value)}
                rows={3}
                placeholder="e.g. Called customer 3 times, phone switched off at gate..."
                className="w-full p-3 bg-panel border border-slate-200 rounded-xl text-[13px] text-ink placeholder:text-subtle transition-colors hover:border-line-strong focus:outline-none focus:ring-4 focus:ring-[rgb(255_107_107/0.15)] focus:border-danger"
              />
            </FormField>
          </div>
        </Modal>
      )}
    </div>
  );
};
