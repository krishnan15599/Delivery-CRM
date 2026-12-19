import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Phone, Mail, MapPin, Star, CalendarDays, Edit2, Check, Bike } from 'lucide-react';
import {
  PageHeader,
  Card,
  DataTable,
  StatusBadge,
  Badge,
  Button,
  Skeleton,
  ConfirmDialog,
  useToast,
  type Column,
} from '../../components/common';
import { agentService } from '../../services/agentService';
import { collectionService } from '../../services/collectionService';
import { AddEditAgentModal } from './AddEditAgentModal';
import { KpiTile } from './KpiTile';
import { COURIER_STATUS, VEHICLE_ICON, avatarColorFor, initialsOf, successRate, successBarColor } from './courierUi';
import { AgentLocationCard } from '../../components/location/AgentLocationCard';
import { formatDate } from '../../utils/formatters';
import type { Agent, CreateAgentInput } from '../../types/agent';
import type { Delivery } from '../../types/delivery';
import type { Collection } from '../../types/collection';

const CASH_ALERT = 5000;
const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export const AgentDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [agent, setAgent] = useState<Agent | null>(null);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);

  // Modals
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isSettleDialogOpen, setIsSettleDialogOpen] = useState(false);
  const [isSettling, setIsSettling] = useState(false);

  const loadData = React.useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      const [agRes, delRes, colRes] = await Promise.all([
        agentService.getAgentById(id),
        agentService.getAgentDeliveries(id),
        agentService.getAgentCollections(id),
      ]);

      if (!agRes) {
        toast.error(`Courier ${id} not found.`);
        navigate('/agents');
        return;
      }

      setAgent(agRes);
      setDeliveries(delRes);
      setCollections(colRes);
    } catch {
      toast.error('Failed to load courier profile');
    } finally {
      setLoading(false);
    }
  }, [id, navigate, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleUpdateAgent = async (formData: CreateAgentInput) => {
    if (!id) return;
    try {
      const updated = await agentService.updateAgent(id, formData);
      setAgent(updated);
      toast.success('Courier profile updated!');
    } catch {
      toast.error('Failed to update courier');
    }
  };

  const handleSettleAgentCash = async () => {
    if (!agent) return;
    const pendingCols = collections.filter((c) => c.status === 'Pending' || c.status === 'Collected');
    if (pendingCols.length === 0) {
      toast.info('No pending collections to settle for this courier.');
      setIsSettleDialogOpen(false);
      return;
    }

    try {
      setIsSettling(true);
      const ids = pendingCols.map((c) => c.id);
      await collectionService.settleCollections({
        collectionIds: ids,
        settledBy: 'Admin (Indiranagar Desk)',
        notes: `Bulk settlement of ${ids.length} collections for ${agent.name}`,
      });

      toast.success(`Successfully settled ₹${agent.pendingCashAmount.toLocaleString()} with ${agent.name}!`);
      setIsSettleDialogOpen(false);
      loadData();
    } catch {
      toast.error('Failed to settle courier collections');
    } finally {
      setIsSettling(false);
    }
  };

  if (loading || !agent) {
    return (
      <div className="space-y-5 pb-16" aria-busy="true">
        <Skeleton className="h-10 w-72" />
        <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3.5">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-[112px] rounded-2xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <Skeleton className="h-[380px] rounded-2xl" />
          <Skeleton className="h-[380px] rounded-2xl lg:col-span-2" />
        </div>
      </div>
    );
  }

  const status = COURIER_STATUS[agent.status] ?? COURIER_STATUS.Active;
  const rate = successRate(agent);
  const VehicleIcon = VEHICLE_ICON[agent.vehicleType] ?? Bike;

  const deliveryColumns: Column<Delivery>[] = [
    {
      key: 'trackingNumber',
      header: 'Tracking No',
      render: (row) => <span className="font-mono text-[12px] font-medium text-ink">{row.trackingNumber}</span>,
    },
    {
      key: 'customerName',
      header: 'Customer',
      render: (row) => (
        <div className="min-w-0">
          <span className="font-medium text-ink text-[13px]">{row.customerName}</span>
          <p className="text-[12px] text-muted truncate max-w-xs">{row.deliveryAddress}</p>
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'COD Amount',
      align: 'right',
      render: (row) => <span className="font-semibold text-ink">{rupees(row.amount)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      align: 'center',
      render: (row) => <StatusBadge status={row.status} size="sm" />,
    },
    {
      key: 'action',
      header: '',
      align: 'right',
      render: (row) => (
        <Button variant="ghost" size="xs" onClick={() => navigate(`/deliveries/${row.id}`)}>
          View
        </Button>
      ),
    },
  ];

  const collectionColumns: Column<Collection>[] = [
    {
      key: 'trackingNumber',
      header: 'Tracking #',
      render: (row) => <span className="font-mono text-[12px] font-medium text-ink">{row.trackingNumber}</span>,
    },
    {
      key: 'customerName',
      header: 'Customer',
      render: (row) => <span className="text-[13px] text-ink-2">{row.customerName}</span>,
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      render: (row) => <span className="font-semibold text-ink">{rupees(row.amount)}</span>,
    },
    {
      key: 'paymentMode',
      header: 'Mode',
      render: (row) => (
        <Badge variant="neutral" size="sm">
          {row.paymentMode}
        </Badge>
      ),
    },
    {
      key: 'status',
      header: 'Collection Status',
      render: (row) => <StatusBadge status={row.status} size="sm" />,
    },
  ];

  const infoRows: { icon: React.ComponentType<{ className?: string }>; label: string; value: React.ReactNode }[] = [
    {
      icon: Phone,
      label: 'Phone',
      value: agent.phone ? (
        <a href={`tel:${agent.phone}`} className="text-ink hover:text-lime transition-colors">
          {agent.phone}
        </a>
      ) : (
        '—'
      ),
    },
    {
      icon: Mail,
      label: 'Email',
      value: agent.email ? (
        <a href={`mailto:${agent.email}`} className="text-ink hover:text-lime transition-colors break-all">
          {agent.email}
        </a>
      ) : (
        '—'
      ),
    },
    {
      icon: VehicleIcon,
      label: 'Vehicle',
      value: (
        <>
          {agent.vehicleType}
          {agent.vehicleNumber && <span className="font-mono text-ink-2"> · {agent.vehicleNumber}</span>}
        </>
      ),
    },
    { icon: MapPin, label: 'Hub', value: agent.hubLocation || '—' },
    { icon: Star, label: 'Rating', value: `★ ${agent.rating.toFixed(2)} / 5.0` },
    { icon: CalendarDays, label: 'Joined', value: formatDate(agent.joiningDate) },
  ];

  return (
    <div className="space-y-5 pb-16">
      <PageHeader
        title={agent.name}
        subtitle={`Courier · ${agent.hubLocation || 'No hub'} · ID ${agent.id}`}
        showBack
        breadcrumbs={[
          { label: 'Dashboard', path: '/dashboard' },
          { label: 'Couriers', path: '/agents' },
          { label: agent.name },
        ]}
        actions={
          <>
            <Button
              variant="outline"
              className="h-11"
              leftIcon={<Edit2 className="w-4 h-4" />}
              onClick={() => setIsEditModalOpen(true)}
            >
              Edit courier
            </Button>
            {agent.pendingCashAmount > 0 && (
              <Button
                variant="primary"
                className="h-11"
                leftIcon={<Check className="w-4 h-4" />}
                onClick={() => setIsSettleDialogOpen(true)}
              >
                Settle cash ({rupees(agent.pendingCashAmount)})
              </Button>
            )}
          </>
        }
      />

      {/* KPI tiles */}
      <section aria-label="Courier summary" className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3.5">
        <KpiTile
          label="Assigned right now"
          value={agent.assignedDeliveriesCount.toLocaleString('en-IN')}
          sub={`${deliveries.length} active ${deliveries.length === 1 ? 'delivery' : 'deliveries'} listed below`}
          delayMs={50}
        />
        <KpiTile
          label="Delivered"
          value={agent.completedDeliveriesCount.toLocaleString('en-IN')}
          sub={
            rate === null
              ? 'No finished deliveries yet'
              : `${rate.toFixed(1)}% success · ${agent.failedDeliveriesCount} failed`
          }
          delayMs={100}
        />
        <KpiTile
          label="Cash held"
          value={rupees(agent.pendingCashAmount)}
          valueClassName={agent.pendingCashAmount >= CASH_ALERT ? 'text-warn-ink' : undefined}
          sub={agent.pendingCashAmount > 0 ? 'waiting to be settled' : 'All settled'}
          delayMs={150}
        />
        <KpiTile
          label="Settled cash"
          value={rupees(agent.settledCashAmount)}
          sub="lifetime"
          delayMs={200}
        />
      </section>

      {/* Profile + live location */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        <Card
          title="Courier info"
          action={
            <span className={`text-[11px] px-[9px] py-[3px] rounded-full whitespace-nowrap ${status.chip}`}>
              {status.label}
            </span>
          }
          bodyClassName="px-5 pt-4 pb-5"
        >
          <div className="flex items-center gap-3 mb-4">
            <div className="relative shrink-0">
              <div
                className="w-14 h-14 rounded-full text-on-brand text-[17px] font-semibold flex items-center justify-center animate-pop"
                style={{ background: avatarColorFor(agent.id) }}
                aria-hidden="true"
              >
                {initialsOf(agent.name)}
              </div>
              <span
                className="absolute right-0 bottom-0 w-[18px] h-[18px] rounded-full border-[3px] border-surface"
                style={{ background: status.dot }}
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-[15px] text-ink truncate">{agent.name}</div>
              <div className="text-[12px] text-muted truncate">{agent.hubLocation || 'No hub'}</div>
            </div>
          </div>

          <dl className="list-stagger flex flex-col">
            {infoRows.map(({ icon: Icon, label, value }) => (
              <div key={label} className="flex items-start gap-3 py-2.5 border-t border-line text-[13px]">
                <Icon className="w-4 h-4 mt-0.5 text-lime shrink-0" aria-hidden="true" />
                <dt className="w-16 shrink-0 text-muted">{label}</dt>
                <dd className="min-w-0 flex-1 text-ink font-medium">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="flex flex-col gap-1.5 pt-3 border-t border-line">
            <div className="flex justify-between gap-2 text-[12px] text-muted">
              <span>Success rate · {agent.failedDeliveriesCount} failed</span>
              <b className="text-ink font-semibold">{rate === null ? '—' : `${rate.toFixed(1)}%`}</b>
            </div>
            <div className="h-1.5 rounded-[3px] bg-slate-200 overflow-hidden" aria-hidden="true">
              {rate !== null && (
                <div
                  className="h-full origin-left animate-grow-x [animation-delay:200ms]"
                  style={{ width: `${rate}%`, background: successBarColor(rate) }}
                />
              )}
            </div>
          </div>
        </Card>

        <div className="lg:col-span-2 min-w-0">
          <AgentLocationCard agentId={agent.id} />
        </div>
      </div>

      {/* Assigned deliveries */}
      <section aria-labelledby="courier-deliveries" className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 id="courier-deliveries" className="m-0 font-head text-[18px] font-semibold text-ink">
              Assigned active deliveries
            </h2>
            <p className="text-[12px] text-muted mt-1">Parcels this courier is carrying or about to collect</p>
          </div>
          <span className="text-[12px] text-muted">
            Total <b className="text-ink font-semibold">{deliveries.length}</b>
          </span>
        </div>
        <DataTable
          data={deliveries}
          columns={deliveryColumns}
          emptyText="No active deliveries currently assigned to this courier."
          onRowClick={(row) => navigate(`/deliveries/${row.id}`)}
        />
      </section>

      {/* Cash collections */}
      <section aria-labelledby="courier-collections" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="courier-collections" className="m-0 font-head text-[18px] font-semibold text-ink">
              COD cash collections
            </h2>
            <p className="text-[12px] text-muted mt-1">
              Audit log of cash and online receipts collected by {agent.name}
            </p>
          </div>
          {agent.pendingCashAmount > 0 && (
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Check className="w-3.5 h-3.5" />}
              onClick={() => setIsSettleDialogOpen(true)}
            >
              Settle pending collections
            </Button>
          )}
        </div>

        <DataTable data={collections} columns={collectionColumns} emptyText="No collections recorded for this courier." />
      </section>

      {/* Edit Courier Modal */}
      <AddEditAgentModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        onSave={handleUpdateAgent}
        agentToEdit={agent}
      />

      {/* Settle Cash Confirmation Dialog */}
      <ConfirmDialog
        isOpen={isSettleDialogOpen}
        onCancel={() => setIsSettleDialogOpen(false)}
        onConfirm={handleSettleAgentCash}
        isLoading={isSettling}
        title={`Settle Cash with ${agent.name}?`}
        message={`Confirm receipt of ₹${agent.pendingCashAmount.toLocaleString()} cash from ${agent.name}. All corresponding deliveries will be marked as Settled.`}
        confirmText="Confirm & Settle"
        variant="primary"
      />
    </div>
  );
};

export default AgentDetails;
