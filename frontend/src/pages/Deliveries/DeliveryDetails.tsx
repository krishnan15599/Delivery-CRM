import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  MapPin,
  Phone,
  CheckCircle2,
  RefreshCw,
  UserCheck,
  Printer,
  ShieldCheck,
  Link2,
  ChevronLeft,
  Check,
  X,
  Undo2,
  AlertTriangle,
  ArrowLeftRight,
  UserX,
} from 'lucide-react';
import {
  Button,
  Modal,
  FormField,
  Select,
  Input,
  Skeleton,
  useToast,
} from '../../components/common';
import { DeliveryTrackingMap } from '../../components/delivery/DeliveryTrackingMap';
import { ProofOfDeliveryModal } from '../../components/delivery/ProofOfDeliveryModal';
import { PrintShippingLabelModal } from '../../components/delivery/PrintShippingLabelModal';
import { deliveryService } from '../../services/deliveryService';
import { agentService } from '../../services/agentService';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../utils/cn';
import type { Delivery, DeliveryStatus } from '../../types/delivery';
import type { Agent } from '../../types/agent';
import {
  CARD,
  CARD_TITLE,
  formatDay,
  formatINR,
  formatStamp,
  initials,
  isLiveStatus,
  paymentTone,
  statusTone,
  usePageCrumbs,
} from './deliveryUi';

/** The normal life of a parcel, left to right on the progress bar */
const FLOW: { status: DeliveryStatus; label: string }[] = [
  { status: 'Order Created', label: 'Created' },
  { status: 'Received at Hub', label: 'At hub' },
  { status: 'Ready for Dispatch', label: 'Ready' },
  { status: 'Assigned', label: 'Assigned' },
  { status: 'Picked Up', label: 'Picked up' },
  { status: 'Out for Delivery', label: 'Out for delivery' },
  { status: 'Delivered', label: 'Delivered' },
];
const EXCEPTIONS: DeliveryStatus[] = ['Failed', 'Returned to Hub', 'Returned to Merchant'];

type StepState = 'done' | 'now' | 'todo' | 'exception';

/** Panel card: design recipe + border brightens on hover + rises in */
const PANEL = cn(CARD, 'animate-rise transition-colors duration-300 hover:border-line-strong');

/** Outline button look for links (tel:) */
const OUTLINE_LINK =
  'inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl border border-slate-200 bg-surface hover:bg-hover hover:border-line-strong text-ink text-[13px] font-semibold transition-colors outline-none focus-visible:ring-4 focus-visible:ring-brand-100 whitespace-nowrap';

export const DeliveryDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const { role } = useAuth();

  const [loading, setLoading] = useState(true);
  const [delivery, setDelivery] = useState<Delivery | null>(null);
  const [agents, setAgents] = useState<Agent[]>([]);

  // Status update modal state
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [newStatus, setNewStatus] = useState<DeliveryStatus>('Out for Delivery');
  const [statusNote, setStatusNote] = useState('');
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  // Agent reassignment modal state
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [selectedAgentId, setSelectedAgentId] = useState('');
  const [isReassigning, setIsReassigning] = useState(false);

  // POD & Print modal state
  const [isPodModalOpen, setIsPodModalOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  usePageCrumbs(
    delivery
      ? role === 'Agent'
        ? [
            { label: 'Deliveries', path: '/deliveries' },
            { label: delivery.trackingNumber },
          ]
        : [
            { label: 'Dashboard', path: '/dashboard' },
            { label: 'Deliveries', path: '/deliveries' },
            { label: delivery.trackingNumber },
          ]
      : null
  );

  const handleConfirmPOD = async (podData: {
    otp: string;
    signatureUrl?: string;
    photoUrl?: string;
    notes?: string;
  }) => {
    if (!id) return;
    const updated = await deliveryService.updateDeliveryStatus(id, 'Delivered', podData.notes);
    setDelivery(updated);
  };

  const loadDelivery = React.useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      const [delRes, agRes] = await Promise.all([
        deliveryService.getDeliveryById(id),
        agentService.getAgents({ pageSize: 50 }),
      ]);

      if (!delRes) {
        toast.error(`Delivery ${id} not found.`);
        navigate('/deliveries');
        return;
      }

      setDelivery(delRes);
      setAgents(agRes.data);
      setNewStatus(delRes.status);
      setSelectedAgentId(delRes.agentId || '');
    } catch {
      toast.error('Failed to load delivery details');
    } finally {
      setLoading(false);
    }
  }, [id, navigate, toast]);

  useEffect(() => {
    loadDelivery();
  }, [loadDelivery]);

  const handleUpdateStatus = async () => {
    if (!id || !delivery) return;
    try {
      setIsUpdatingStatus(true);
      const updated = await deliveryService.updateDeliveryStatus(id, newStatus, statusNote);
      setDelivery(updated);
      toast.success(`Status updated to "${newStatus}"!`);
      setIsStatusModalOpen(false);
      setStatusNote('');
    } catch {
      toast.error('Failed to update delivery status');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleReassignAgent = async () => {
    if (!id || !selectedAgentId) return;
    try {
      setIsReassigning(true);
      await deliveryService.bulkAssignDeliveries([id], selectedAgentId);
      const updated = await deliveryService.getDeliveryById(id);
      if (updated) setDelivery(updated);
      toast.success('Agent reassigned successfully!');
      setIsAssignModalOpen(false);
    } catch {
      toast.error('Failed to reassign agent');
    } finally {
      setIsReassigning(false);
    }
  };

  // Back to where the user came from; straight to the list when the page was opened directly
  const goBack = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate('/deliveries');
  };

  if (loading || !delivery) {
    return (
      <div className="flex flex-col gap-5 max-w-[1360px] mx-auto w-full pb-12">
        <div className="space-y-3">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-9 w-72 rounded-xl" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <Skeleton className="h-32 rounded-2xl" />
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] gap-4">
          <Skeleton className="h-[440px] rounded-2xl" />
          <div className="space-y-4">
            <Skeleton className="h-44 rounded-2xl" />
            <Skeleton className="h-44 rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  const tone = statusTone(delivery.status);
  const timeline = delivery.timeline || [];
  const lastAt = (status: DeliveryStatus) => {
    for (let i = timeline.length - 1; i >= 0; i--) {
      if (timeline[i].status === status) return timeline[i].timestamp;
    }
    return undefined;
  };

  // ── Progress steps ──
  const flowIdx = FLOW.findIndex((f) => f.status === delivery.status);
  const isException = EXCEPTIONS.includes(delivery.status);
  const reached =
    flowIdx >= 0
      ? flowIdx
      : Math.min(5, Math.max(-1, ...timeline.map((e) => FLOW.findIndex((f) => f.status === e.status))));
  const steps = FLOW.map((f, i) => {
    if (isException && i === FLOW.length - 1) {
      return { key: 'exception', label: delivery.status, state: 'exception' as StepState, time: lastAt(delivery.status) };
    }
    let state: StepState = 'todo';
    if (i < reached) state = 'done';
    else if (i === reached) state = delivery.status === 'Delivered' || isException ? 'done' : 'now';
    return { key: f.status, label: f.label, state, time: state === 'todo' ? undefined : lastAt(f.status) };
  });
  const fillPct = reached > 0 ? (reached / (FLOW.length - 1)) * (100 - 100 / FLOW.length) : 0;

  // ── Timeline, newest first ──
  const events = [...timeline].reverse();

  // ── Courier stats (from the agents list already loaded for reassignment) ──
  const agent = delivery.agentId ? agents.find((a) => a.id === delivery.agentId) : undefined;
  const doneCount = agent?.completedDeliveriesCount || 0;
  const failedCount = agent?.failedDeliveriesCount || 0;
  const successPct = doneCount + failedCount > 0 ? (doneCount / (doneCount + failedCount)) * 100 : null;

  // ── Payment ──
  const codDue = delivery.codAmount || delivery.amount;
  const pay = (delivery.paymentStatus || 'pending').toLowerCase();
  const payTone = paymentTone(delivery.paymentStatus);
  const payChip =
    pay === 'paid'
      ? 'Paid'
      : pay === 'failed'
      ? 'Payment failed'
      : (delivery.codAmount ?? 0) > 0
      ? 'COD pending'
      : 'Payment pending';

  const subtitle = [
    delivery.itemDescription || 'Standard package',
    delivery.packageType,
    `Created ${formatDay(delivery.date)}`,
    delivery.scheduledDate ? `Scheduled ${formatDay(delivery.scheduledDate)}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const fullAddress = [
    delivery.deliveryAddress,
    [delivery.city, delivery.pincode].filter(Boolean).join(' '),
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="flex flex-col gap-5 max-w-[1360px] mx-auto w-full pb-12">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2.5 min-w-0">
          <button
            type="button"
            onClick={goBack}
            className="inline-flex items-center gap-1.5 text-[13px] text-[#A3AFBF] hover:text-ink min-h-[32px] w-fit rounded-lg transition-colors cursor-pointer outline-none focus-visible:ring-4 focus-visible:ring-brand-100"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            Back
          </button>
          <div className="flex items-center gap-3.5 flex-wrap">
            <h1 className="m-0 font-head text-[26px] sm:text-[32px] font-semibold tracking-[-0.03em] leading-tight text-ink break-all">
              <span className="sr-only">Delivery </span>
              {delivery.trackingNumber}
            </h1>
            <span
              className={cn(
                'inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[13px] font-medium whitespace-nowrap',
                tone.chip
              )}
            >
              <span
                className={cn('w-[7px] h-[7px] rounded-full bg-current', isLiveStatus(delivery.status) && 'animate-blink')}
                aria-hidden="true"
              />
              {delivery.status}
            </span>
          </div>
          <p className="text-[13px] text-muted">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {delivery.trackingToken && (
            <Button
              variant="outline"
              className="min-h-[44px]"
              leftIcon={<Link2 className="w-4 h-4" />}
              onClick={async () => {
                const url = `${window.location.origin}/track/${delivery.trackingToken}`;
                await navigator.clipboard.writeText(url);
                toast.success('Customer tracking link copied!');
              }}
            >
              Copy Tracking Link
            </Button>
          )}
          <Button
            variant="outline"
            className="min-h-[44px]"
            leftIcon={<Printer className="w-4 h-4" />}
            onClick={() => setIsPrintModalOpen(true)}
          >
            Print Label
          </Button>
          {delivery.status !== 'Delivered' && (
            <Button
              variant="outline"
              className="min-h-[44px]"
              leftIcon={<ShieldCheck className="w-4 h-4 text-lime" />}
              onClick={() => setIsPodModalOpen(true)}
            >
              Record e-POD
            </Button>
          )}
          {role !== 'Agent' && (
            <Button
              variant="outline"
              className="min-h-[44px]"
              leftIcon={
                delivery.agentId ? <ArrowLeftRight className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />
              }
              onClick={() => setIsAssignModalOpen(true)}
            >
              {delivery.agentId ? 'Reassign' : 'Assign Agent'}
            </Button>
          )}
          {delivery.customerPhone && (
            <a href={`tel:${delivery.customerPhone}`} className={OUTLINE_LINK}>
              <Phone className="w-4 h-4" aria-hidden="true" />
              Call Customer
            </a>
          )}
          <Button
            variant="primary"
            className="min-h-[44px]"
            leftIcon={<RefreshCw className="w-4 h-4" />}
            onClick={() => setIsStatusModalOpen(true)}
          >
            Update Status
          </Button>
        </div>
      </header>

      {/* Progress stepper */}
      <section
        aria-label="Delivery progress"
        className="bg-surface border border-line rounded-2xl px-5 sm:px-7 py-6 overflow-x-auto transition-colors duration-300 hover:border-line-strong"
      >
        <div className="relative min-w-[760px]">
          <div
            className="absolute top-[15px] h-[3px] rounded-sm bg-slate-200"
            style={{ left: `${50 / FLOW.length}%`, right: `${50 / FLOW.length}%` }}
            aria-hidden="true"
          />
          <div
            className="absolute top-[15px] h-[3px] rounded-sm bg-lime origin-left animate-grow-x"
            style={{
              left: `${50 / FLOW.length}%`,
              width: `${fillPct}%`,
              animationDuration: '1.6s',
              animationDelay: '300ms',
            }}
            aria-hidden="true"
          />
          <ol className="relative grid grid-cols-7">
            {steps.map((s, i) => {
              const exceptionTone = s.state === 'exception' ? statusTone(String(s.label)) : null;
              return (
                <li
                  key={s.key}
                  className="flex flex-col items-center gap-2.5 text-center px-1"
                  aria-current={s.state === 'now' ? 'step' : undefined}
                >
                  <div className="relative w-[32px] h-[32px]">
                    {s.state === 'now' && (
                      <span
                        className="absolute inset-[8px] rounded-full bg-info animate-ping-soft"
                        aria-hidden="true"
                      />
                    )}
                    <div
                      className={cn(
                        'relative w-[32px] h-[32px] rounded-full flex items-center justify-center animate-pop',
                        s.state === 'done' && 'bg-lime',
                        s.state === 'now' && 'bg-info',
                        s.state === 'todo' && 'bg-surface border-2 border-dashed border-[#3A4757]'
                      )}
                      style={{
                        animationDelay: `${300 + i * 150}ms`,
                        ...(exceptionTone ? { background: exceptionTone.hex } : {}),
                      }}
                      aria-hidden="true"
                    >
                      {(s.state === 'done' || s.state === 'now') && (
                        <Check className="w-[14px] h-[14px] text-on-brand" strokeWidth={3.2} />
                      )}
                      {s.state === 'exception' &&
                        (delivery.status === 'Failed' ? (
                          <X className="w-[14px] h-[14px] text-on-brand" strokeWidth={3.2} />
                        ) : (
                          <Undo2 className="w-[14px] h-[14px] text-on-brand" strokeWidth={3} />
                        ))}
                    </div>
                  </div>
                  <div
                    className={cn(
                      'text-[13px] font-semibold leading-tight',
                      s.state === 'done' && 'text-ink',
                      s.state === 'now' && 'text-info-ink',
                      s.state === 'todo' && 'text-muted',
                      exceptionTone?.text
                    )}
                  >
                    {s.label}
                    <span className="sr-only">
                      {s.state === 'done'
                        ? ' (done)'
                        : s.state === 'now'
                        ? ' (current)'
                        : s.state === 'todo'
                        ? ' (not yet)'
                        : ''}
                    </span>
                  </div>
                  <div className="text-[12px] text-muted font-mono">{s.time ? formatStamp(s.time) : '—'}</div>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] gap-4 items-start">
        {/* Left column */}
        <div className="flex flex-col gap-4 min-w-0">
          <DeliveryTrackingMap
            delivery={delivery}
            className="animate-rise"
            style={{ animationDelay: '160ms' }}
          />

          <section className={PANEL} style={{ animationDelay: '240ms' }}>
            <h2 className={cn(CARD_TITLE, 'mb-4')}>Timeline</h2>
            {events.length === 0 ? (
              <p className="text-[13px] text-muted">No status updates recorded yet.</p>
            ) : (
              <ol className="flex flex-col">
                {events.map((e, i) => {
                  const latest = i === 0;
                  const t = statusTone(e.status);
                  const dot = EXCEPTIONS.includes(e.status)
                    ? t.hex
                    : latest
                    ? t.hex === '#8B98A9'
                      ? '#5AB4FF'
                      : t.hex
                    : '#C8F05A';
                  return (
                    <li
                      key={`${e.status}-${e.timestamp}-${i}`}
                      className="animate-rise flex gap-3.5"
                      style={{ animationDelay: `${400 + Math.min(i, 10) * 80}ms` }}
                    >
                      <div className="flex flex-col items-center w-[14px] shrink-0" aria-hidden="true">
                        <span
                          className="w-[12px] h-[12px] rounded-full mt-[3px] shrink-0"
                          style={{
                            background: dot,
                            boxShadow: latest ? `0 0 0 4px ${dot}2e` : undefined,
                          }}
                        />
                        <span
                          className={cn('flex-1 w-[2px] bg-slate-200 my-1', i === events.length - 1 && 'opacity-0')}
                        />
                      </div>
                      <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-3 pb-[18px]">
                        <div className="min-w-0">
                          <div className="font-semibold text-ink">{e.status}</div>
                          <div className="text-[13px] text-muted mt-[3px] break-words">
                            {e.note || `Status milestone: ${e.status}`}
                          </div>
                        </div>
                        <div className="sm:text-right shrink-0">
                          <div className="font-mono text-[12px] text-ink-2">{formatStamp(e.timestamp)}</div>
                          {e.updatedBy && <div className="text-[12px] text-muted mt-[3px]">{e.updatedBy}</div>}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>

        {/* Right column */}
        <div className="flex flex-col gap-4 min-w-0">
          {/* Customer */}
          <section className={PANEL} style={{ animationDelay: '200ms' }} aria-label="Customer">
            <div className="flex items-center gap-3">
              <div
                className="w-[44px] h-[44px] rounded-full bg-info-ink text-on-brand font-semibold flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                {initials(delivery.customerName)}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[12px] text-muted">Customer</div>
                <div className="font-semibold text-[16px] text-ink truncate">{delivery.customerName}</div>
              </div>
              {delivery.customerId && (
                <span className="px-2.5 py-1 rounded-full bg-[rgb(139_152_169/0.16)] text-ink-2 text-[11px] font-mono max-w-[130px] truncate">
                  {delivery.customerId}
                </span>
              )}
            </div>
            <div className="flex flex-col gap-2.5 text-[13px] mt-4">
              <div className="flex gap-2.5">
                <MapPin className="w-4 h-4 text-muted shrink-0 mt-0.5" aria-hidden="true" />
                <span className="text-ink">{fullAddress || '—'}</span>
              </div>
              {delivery.customerPhone && (
                <a
                  href={`tel:${delivery.customerPhone}`}
                  className="flex gap-2.5 items-center text-ink hover:text-lime w-fit transition-colors"
                >
                  <Phone className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
                  {delivery.customerPhone}
                </a>
              )}
              {delivery.notes && (
                <div className="flex gap-2.5 px-3 py-2.5 rounded-[10px] bg-[rgb(255_159_67/0.1)] text-warn-ink">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span className="break-words">{delivery.notes}</span>
                </div>
              )}
            </div>
          </section>

          {/* Courier */}
          <section className={PANEL} style={{ animationDelay: '280ms' }} aria-label="Courier">
            {delivery.agentName ? (
              <>
                <div className="flex items-center gap-3">
                  <div
                    className="w-[44px] h-[44px] rounded-full bg-lime text-on-brand font-semibold flex items-center justify-center shrink-0"
                    aria-hidden="true"
                  >
                    {initials(delivery.agentName)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] text-muted truncate">
                      Courier{delivery.agentId ? ` · ${delivery.agentId}` : ''}
                    </div>
                    <div className="font-semibold text-[16px] text-ink truncate">{delivery.agentName}</div>
                  </div>
                  {agent && agent.rating > 0 && (
                    <div className="text-right shrink-0">
                      <div className="font-head font-semibold text-[18px] text-ink">
                        <span className="text-warn-ink" aria-hidden="true">★</span> {Number(agent.rating.toFixed(2))}
                      </div>
                      <div className="text-[12px] text-muted">rating</div>
                    </div>
                  )}
                </div>
                {agent && (
                  <div className="grid grid-cols-3 gap-2.5 mt-4">
                    <div className="p-3 rounded-xl bg-panel border border-line min-w-0">
                      <div className="text-[12px] text-muted">Vehicle</div>
                      <div className="font-semibold text-ink mt-1 truncate">{agent.vehicleType || '—'}</div>
                      {agent.vehicleNumber && (
                        <div className="text-[11px] text-muted font-mono mt-0.5 truncate">{agent.vehicleNumber}</div>
                      )}
                    </div>
                    <div className="p-3 rounded-xl bg-panel border border-line min-w-0">
                      <div className="text-[12px] text-muted">Success</div>
                      <div className="font-semibold text-ink mt-1">
                        {successPct === null ? '—' : `${successPct.toFixed(1)}%`}
                      </div>
                      <div className="text-[11px] text-muted mt-0.5 truncate">
                        {doneCount} done · {failedCount} failed
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-panel border border-line min-w-0">
                      <div className="text-[12px] text-muted">Cash held</div>
                      <div className="font-semibold text-warn-ink mt-1 truncate">
                        {formatINR(agent.pendingCashAmount)}
                      </div>
                      <div className="text-[11px] text-muted mt-0.5 truncate">
                        {agent.assignedDeliveriesCount || 0} assigned
                      </div>
                    </div>
                  </div>
                )}
                {delivery.agentPhone && (
                  <a
                    href={`tel:${delivery.agentPhone}`}
                    className="flex gap-2.5 items-center text-[13px] text-ink hover:text-lime w-fit mt-4 transition-colors"
                  >
                    <Phone className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
                    {delivery.agentPhone}
                  </a>
                )}
              </>
            ) : (
              <div className="flex items-center gap-3">
                <div
                  className="w-[44px] h-[44px] rounded-full bg-slate-200 text-muted flex items-center justify-center shrink-0"
                  aria-hidden="true"
                >
                  <UserX className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[12px] text-muted">Courier</div>
                  <div className="font-semibold text-[15px] text-ink">No agent assigned yet</div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="min-h-[40px]"
                  onClick={() => setIsAssignModalOpen(true)}
                >
                  Assign Agent Now
                </Button>
              </div>
            )}
          </section>

          {/* Payment */}
          <section className={PANEL} style={{ animationDelay: '320ms' }}>
            <div className="flex justify-between items-center gap-3">
              <h2 className={CARD_TITLE}>Payment</h2>
              <span className={cn('px-2.5 py-1 rounded-full text-[12px] whitespace-nowrap', payTone.chip)}>
                {payChip}
              </span>
            </div>
            <div className="flex justify-between items-end gap-3 mt-3">
              <div className="min-w-0">
                <div className="text-[12px] text-muted">COD amount</div>
                <div className="font-head text-[30px] font-semibold tracking-[-0.02em] leading-none mt-1.5 text-ink tabular-nums">
                  {formatINR(codDue)}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[12px] text-muted">Order value</div>
                <div className="text-[14px] font-semibold text-ink tabular-nums mt-1">{formatINR(delivery.amount)}</div>
              </div>
            </div>
            <div className="flex items-center justify-between gap-3 mt-4 pt-3 border-t border-[#18212C] text-[12px]">
              <span className="text-muted">Payment mode</span>
              <span className="font-mono uppercase text-ink-2">{delivery.paymentStatus}</span>
            </div>
          </section>

          {/* Package */}
          <section className={PANEL} style={{ animationDelay: '360ms' }}>
            <h2 className={CARD_TITLE}>Package</h2>
            <dl className="mt-2 flex flex-col text-[13px]">
              {[
                ['Category', delivery.packageType],
                ['Item', delivery.itemDescription || 'Standard Package'],
                ['Created', formatDay(delivery.date)],
                ...(delivery.scheduledDate ? [['Scheduled', formatDay(delivery.scheduledDate)]] : []),
                ...(delivery.updatedAt ? [['Last updated', formatStamp(delivery.updatedAt)]] : []),
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2.5 border-b border-[#18212C] last:border-b-0">
                  <dt className="text-muted shrink-0">{k}</dt>
                  <dd className="text-ink font-medium text-right break-words min-w-0">{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>

      {/* Status Update Modal */}
      <Modal
        isOpen={isStatusModalOpen}
        onClose={() => setIsStatusModalOpen(false)}
        title="Update Delivery Status"
        description={`Record next operational milestone for #${delivery.trackingNumber}.`}
        footer={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsStatusModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              isLoading={isUpdatingStatus}
              leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
              onClick={handleUpdateStatus}
            >
              Confirm Update
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <FormField label="Target Status" required>
            <Select
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value as DeliveryStatus)}
              options={[
                { value: 'Order Created', label: 'Order Created' },
                { value: 'Received at Hub', label: 'Received at Hub' },
                { value: 'Ready for Dispatch', label: 'Ready for Dispatch' },
                { value: 'Assigned', label: 'Assigned' },
                { value: 'Picked Up', label: 'Picked Up' },
                { value: 'Out for Delivery', label: 'Out for Delivery' },
                { value: 'Delivered', label: 'Delivered (Complete & Collect)' },
                { value: 'Failed', label: 'Failed (Customer Unavailable / Reject)' },
                { value: 'Returned to Hub', label: 'Returned to Hub' },
                { value: 'Returned to Merchant', label: 'Returned to Merchant' },
              ]}
            />
          </FormField>

          <FormField
            label="Audit Log Note (Optional)"
            helperText="Reason, dispatcher remark or OTP reference"
          >
            <Input
              placeholder="e.g. Package handed over to recipient. Cash collected."
              value={statusNote}
              onChange={(e) => setStatusNote(e.target.value)}
            />
          </FormField>
        </div>
      </Modal>

      {/* Agent Reassignment Modal */}
      <Modal
        isOpen={isAssignModalOpen}
        onClose={() => setIsAssignModalOpen(false)}
        title="Assign Delivery Agent"
        description={`Assign or transfer shipment #${delivery.trackingNumber} to a field agent.`}
        footer={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsAssignModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              isLoading={isReassigning}
              disabled={!selectedAgentId}
              onClick={handleReassignAgent}
            >
              Save Assignment
            </Button>
          </div>
        }
      >
        <FormField label="Select Agent" required>
          <Select
            value={selectedAgentId}
            onChange={(e) => setSelectedAgentId(e.target.value)}
            placeholder="-- Choose a field agent --"
            options={agents.map((a) => ({
              value: a.id,
              label: `${a.name} (${a.vehicleType} - ${a.hubLocation})`,
            }))}
          />
        </FormField>
      </Modal>

      {/* Electronic Proof of Delivery Modal */}
      <ProofOfDeliveryModal
        isOpen={isPodModalOpen}
        onClose={() => setIsPodModalOpen(false)}
        delivery={delivery}
        onConfirmDelivery={handleConfirmPOD}
      />

      {/* Print Shipping Waybill / Label Modal */}
      <PrintShippingLabelModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        delivery={delivery}
      />
    </div>
  );
};

export default DeliveryDetails;
