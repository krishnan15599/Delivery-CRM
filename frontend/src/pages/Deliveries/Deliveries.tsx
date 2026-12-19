import React, { useEffect, useState, useCallback } from 'react';
import {
  Plus,
  Eye,
  Trash2,
  Send,
  UserCheck,
  List,
  Download,
  Smartphone,
  Rows3,
  SquareKanban,
  Search,
  X,
} from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  PageHeader,
  DataTable,
  FilterBar,
  Button,
  Select,
  StatusBadge,
  Modal,
  FormField,
  ConfirmDialog,
  DateRangePicker,
  EmptyState,
  Pagination,
  Skeleton,
  useToast,
  type Column,
  type DateRange,
} from '../../components/common';
import { RiderMobileView } from '../../components/delivery/RiderMobileView';
import { deliveryService } from '../../services/deliveryService';
import { agentService } from '../../services/agentService';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../utils/cn';
import type { Delivery, DeliveryStatus } from '../../types/delivery';
import type { Agent } from '../../types/agent';
import {
  ALL_STATUSES,
  BOARD_COLOR,
  STAGES,
  avatarFill,
  formatDay,
  formatINR,
  initials,
  paymentLabel,
  paymentTone,
  stageOf,
  statusTone,
  type Stage,
  type StageKey,
} from './deliveryUi';

type ViewMode = 'table' | 'board' | 'cards';

const STAGE_COUNTS_KEY = ['deliveries', 'stage-counts'] as const;
const EXPORT_PAGE_SIZE = 100;
const EXPORT_MAX_PAGES = 50;

/** Spreadsheet-safe CSV cell (quotes, and no formula injection) */
const csvCell = (value: unknown) => {
  let s = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Courier avatar: initials on the design's accent fills, grey when unassigned */
const CourierAvatar: React.FC<{ name?: string; size?: 'sm' | 'md' }> = ({ name, size = 'md' }) => (
  <span
    aria-hidden="true"
    className={cn(
      'rounded-full shrink-0 flex items-center justify-center font-semibold',
      size === 'md' ? 'w-[26px] h-[26px] text-[10px]' : 'w-[22px] h-[22px] text-[9px]',
      name ? 'text-on-brand' : 'bg-slate-200 text-muted'
    )}
    style={name ? { background: avatarFill(name) } : undefined}
  >
    {name ? initials(name) : '—'}
  </span>
);

export const Deliveries: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { role } = useAuth();
  const isAgent = role === 'Agent';
  const [viewMode, setViewMode] = useState<ViewMode>(isAgent ? 'cards' : 'table');

  const [loading, setLoading] = useState(true);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);

  // Filter states
  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState<string>(
    searchParams.get('status') || 'all'
  );
  const [agentFilter, setAgentFilter] = useState<string>('');
  const [dateRange, setDateRange] = useState<DateRange>({
    startDate: '',
    endDate: '',
    preset: 'All Time',
  });

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(isAgent ? 50 : 10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  // Multi-selection for bulk assign
  const [selectedKeys, setSelectedKeys] = useState<(string | number)[]>([]);
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [bulkAgentId, setBulkAgentId] = useState('');
  const [bulkAssigning, setBulkAssigning] = useState(false);

  // Delete modal state
  const [deliveryToDelete, setDeliveryToDelete] = useState<Delivery | null>(null);

  const [exporting, setExporting] = useState(false);

  const refreshStageCounts = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: STAGE_COUNTS_KEY });
  }, [queryClient]);

  const handleStatusUpdate = async (
    deliveryId: string,
    newStatus: DeliveryStatus,
    note?: string
  ) => {
    try {
      await deliveryService.updateDeliveryStatus(deliveryId, newStatus, note);
      await fetchDeliveries();
      refreshStageCounts();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update delivery status');
      throw err;
    }
  };

  const fetchDeliveries = useCallback(async () => {
    try {
      setLoading(true);
      const res = await deliveryService.getDeliveries({
        search: search.trim(),
        status: statusFilter !== 'all' ? (statusFilter as DeliveryStatus) : undefined,
        agentId: agentFilter || undefined,
        startDate: dateRange.startDate || undefined,
        endDate: dateRange.endDate || undefined,
        page,
        pageSize,
      });

      setDeliveries(res.data);
      setTotalPages(res.pagination.totalPages);
      setTotalItems(res.pagination.totalItems);
    } catch {
      toast.error('Failed to load deliveries');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, agentFilter, dateRange, page, pageSize, toast]);

  useEffect(() => {
    agentService.getAgents().then((res) => setAgents(res.data));
  }, []);

  useEffect(() => {
    const statusParam = searchParams.get('status');
    if (statusParam) {
      setStatusFilter(statusParam);
    } else {
      setStatusFilter('all');
    }
    // ?search= comes from the top-bar search (Ctrl+K)
    setSearch(searchParams.get('search') || '');
    setPage(1);
  }, [searchParams]);

  useEffect(() => {
    fetchDeliveries();
  }, [fetchDeliveries]);

  // ── Stage cards: one count per status, under the same filters (search debounced) ──
  const [countSearch, setCountSearch] = useState(() => search.trim());
  useEffect(() => {
    const t = window.setTimeout(() => setCountSearch(search.trim()), 350);
    return () => window.clearTimeout(t);
  }, [search]);

  const showOverview = !isAgent && viewMode !== 'cards';
  const countFilter = {
    search: countSearch || undefined,
    agentId: agentFilter || undefined,
    startDate: dateRange.startDate || undefined,
    endDate: dateRange.endDate || undefined,
  };
  const { data: stageCounts } = useQuery({
    queryKey: [...STAGE_COUNTS_KEY, countFilter],
    queryFn: async () => {
      const base = { ...countFilter, page: 1, pageSize: 1 };
      const [all, ...perStatus] = await Promise.all([
        deliveryService.getDeliveries(base),
        ...ALL_STATUSES.map((s) => deliveryService.getDeliveries({ ...base, status: s })),
      ]);
      const byStatus = {} as Record<DeliveryStatus, number>;
      ALL_STATUSES.forEach((s, i) => {
        byStatus[s] = perStatus[i].pagination.totalItems;
      });
      return { all: all.pagination.totalItems, byStatus };
    },
    enabled: showOverview,
    placeholderData: (prev) => prev,
    staleTime: 30_000,
  });

  const countOf = (stage: Stage): number | undefined => {
    if (!stageCounts) return undefined;
    if (stage.key === 'all') return stageCounts.all;
    return stage.statuses.reduce((n, s) => n + (stageCounts.byStatus[s] ?? 0), 0);
  };

  const activeStage: StageKey | null = statusFilter === 'all' ? 'all' : stageOf(statusFilter);
  const activeStageDef = STAGES.find((s) => s.key === activeStage);

  const pickStage = (stage: Stage) => {
    if (stage.key === 'all' || activeStage === stage.key) {
      setStatusFilter('all');
    } else {
      // The API filters one status at a time: open the stage on its first status with shipments
      const first =
        stage.statuses.find((s) => (stageCounts?.byStatus[s] ?? 0) > 0) ?? stage.statuses[0];
      setStatusFilter(first);
    }
    setPage(1);
  };

  const handleBulkAssign = async () => {
    if (!bulkAgentId || selectedKeys.length === 0) return;
    try {
      setBulkAssigning(true);
      const ids = selectedKeys.map(String);
      await deliveryService.bulkAssignDeliveries(ids, bulkAgentId);
      toast.success(`Assigned ${ids.length} deliveries successfully!`);
      setIsBulkModalOpen(false);
      setSelectedKeys([]);
      setBulkAgentId('');
      fetchDeliveries();
      refreshStageCounts();
    } catch {
      toast.error('Failed to bulk assign deliveries');
    } finally {
      setBulkAssigning(false);
    }
  };

  const handleDelete = async () => {
    if (!deliveryToDelete) return;
    try {
      await deliveryService.deleteDelivery(deliveryToDelete.id);
      toast.success(`Delivery "${deliveryToDelete.trackingNumber}" deleted.`);
      setDeliveryToDelete(null);
      fetchDeliveries();
      refreshStageCounts();
    } catch {
      toast.error('Failed to delete delivery');
    }
  };

  /** Every delivery matching the current filters, as a CSV download */
  const handleExport = async () => {
    try {
      setExporting(true);
      const rows: Delivery[] = [];
      let p = 1;
      let pages = 1;
      do {
        const res = await deliveryService.getDeliveries({
          search: search.trim(),
          status: statusFilter !== 'all' ? (statusFilter as DeliveryStatus) : undefined,
          agentId: agentFilter || undefined,
          startDate: dateRange.startDate || undefined,
          endDate: dateRange.endDate || undefined,
          page: p,
          pageSize: EXPORT_PAGE_SIZE,
        });
        rows.push(...res.data);
        pages = res.pagination.totalPages;
        p += 1;
      } while (p <= pages && p <= EXPORT_MAX_PAGES);

      if (rows.length === 0) {
        toast.info('No deliveries match the current filters.');
        return;
      }

      const header = [
        'Tracking No',
        'Customer',
        'Phone',
        'Delivery Address',
        'City',
        'Pincode',
        'Pickup Address',
        'Package',
        'Item',
        'Agent',
        'Status',
        'Payment',
        'Amount',
        'COD Amount',
        'Date',
      ];
      const lines = rows.map((d) => [
        d.trackingNumber,
        d.customerName,
        d.customerPhone,
        d.deliveryAddress,
        d.city,
        d.pincode,
        d.pickupAddress,
        d.packageType,
        d.itemDescription,
        d.agentName || 'Unassigned',
        d.status,
        d.paymentStatus,
        d.amount,
        d.codAmount,
        String(d.date),
      ]);
      const csv = [header, ...lines].map((r) => r.map(csvCell).join(',')).join('\r\n');
      const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `deliveries-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success(`Exported ${rows.length} deliveries.`);
    } catch {
      toast.error('Failed to export deliveries');
    } finally {
      setExporting(false);
    }
  };

  const columns: Column<Delivery>[] = [
    {
      key: 'trackingNumber',
      header: 'Shipment',
      sortable: true,
      render: (row) => (
        <div className="flex flex-col gap-0.5 min-w-[150px]">
          <Link
            to={`/deliveries/${row.id}`}
            onClick={(e) => e.stopPropagation()}
            className="font-mono text-[12px] text-lime underline decoration-lime/40 underline-offset-2 hover:text-brand-800 hover:decoration-current w-fit"
          >
            {row.trackingNumber}
          </Link>
          <span className="text-[12px] text-muted truncate max-w-[220px]">
            {row.itemDescription ? `${row.packageType} · ${row.itemDescription}` : row.packageType}
          </span>
        </div>
      ),
    },
    {
      key: 'customerName',
      header: 'Customer',
      sortable: true,
      render: (row) => (
        <div className="flex flex-col gap-0.5 max-w-[260px]">
          <span className="font-medium text-ink">{row.customerName}</span>
          <span className="text-[12px] text-muted truncate">
            {[row.deliveryAddress, row.city].filter(Boolean).join(', ')}
          </span>
        </div>
      ),
    },
    {
      key: 'agentName',
      header: 'Courier',
      render: (row) => (
        <div className="flex items-center gap-2 whitespace-nowrap">
          <CourierAvatar name={row.agentName} />
          {row.agentName ? (
            <span className="text-ink">{row.agentName}</span>
          ) : (
            <span className="text-muted italic">Unassigned</span>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge status={row.status} size="sm" />,
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      sortable: true,
      render: (row) => {
        const cod = (row.codAmount ?? 0) > 0;
        return (
          <div className="flex flex-col items-end gap-0.5 whitespace-nowrap">
            <span className="font-medium text-ink tabular-nums">{formatINR(row.amount)}</span>
            <span className={cn('text-[11px]', paymentTone(row.paymentStatus).text)}>
              {cod ? 'COD' : 'Prepaid'} · {paymentLabel(row.paymentStatus)}
            </span>
          </div>
        );
      },
    },
    {
      key: 'date',
      header: 'Date',
      align: 'right',
      sortable: true,
      render: (row) => (
        <span className="font-mono text-[12px] text-muted whitespace-nowrap">{formatDay(row.date)}</span>
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      render: (row) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => navigate(`/deliveries/${row.id}`)}
            className="w-8 h-8 flex items-center justify-center text-muted hover:text-lime hover:bg-hover rounded-lg transition-colors cursor-pointer"
            title="View Details"
            aria-label={`View ${row.trackingNumber}`}
          >
            <Eye className="w-4 h-4" />
          </button>
          {role === 'Admin' && (
            <button
              type="button"
              onClick={() => setDeliveryToDelete(row)}
              className="w-8 h-8 flex items-center justify-center text-muted hover:text-danger-ink hover:bg-[rgb(255_107_107/0.12)] rounded-lg transition-colors cursor-pointer"
              title="Delete Delivery"
              aria-label={`Delete ${row.trackingNumber}`}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  if (isAgent || viewMode === 'cards') {
    return (
      <div className="space-y-4 pb-12">
        {!isAgent && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-panel border border-line rounded-2xl text-[13px]">
            <span className="flex items-center gap-2.5 text-ink-2">
              <span className="w-8 h-8 rounded-lg bg-[rgb(200_240_90/0.12)] text-lime flex items-center justify-center shrink-0">
                <Smartphone className="w-4 h-4" />
              </span>
              <span>
                <span className="font-semibold text-ink">Rider view preview</span>
                <span className="text-muted"> · what delivery riders see on their phones</span>
              </span>
            </span>
            <Button
              variant="outline"
              size="sm"
              className="min-h-[40px]"
              leftIcon={<List className="w-3.5 h-3.5" />}
              onClick={() => setViewMode('table')}
            >
              Back to Table View
            </Button>
          </div>
        )}
        <RiderMobileView
          deliveries={deliveries}
          loading={loading}
          onRefresh={fetchDeliveries}
          onStatusUpdate={handleStatusUpdate}
        />
      </div>
    );
  }

  const allCount = countOf(STAGES[0]);
  const boardColumns = STAGES.filter((s) => s.key !== 'all').map((stage) => ({
    stage,
    rows: deliveries.filter((d) => (stageOf(d.status) ?? 'pre') === stage.key),
  }));

  return (
    <div className="flex flex-col pb-12">
      <PageHeader
        title="Deliveries"
        breadcrumbs={[
          { label: 'Dashboard', path: '/dashboard' },
          { label: 'Deliveries' },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              className="min-h-[44px]"
              leftIcon={<Smartphone className="w-4 h-4" />}
              onClick={() => setViewMode('cards')}
            >
              Rider View
            </Button>
            <Button
              variant="outline"
              className="min-h-[44px]"
              isLoading={exporting}
              leftIcon={<Download className="w-4 h-4" />}
              onClick={handleExport}
            >
              Export CSV
            </Button>
            <Button
              variant="primary"
              className="min-h-[44px]"
              leftIcon={<Plus className="w-4 h-4" strokeWidth={2.4} />}
              onClick={() => navigate('/deliveries/new')}
            >
              New Delivery
            </Button>
          </div>
        }
      />

      {/* Stage cards (filter) */}
      <section
        aria-label="Filter by stage"
        className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3"
      >
        {STAGES.map((stage, i) => {
          const n = countOf(stage);
          const pct = n !== undefined && allCount ? Math.round((n / allCount) * 100) : 0;
          const selected = activeStage === stage.key;
          const delay = `${50 + i * 60}ms`;
          return (
            <button
              key={stage.key}
              type="button"
              aria-pressed={selected}
              onClick={() => pickStage(stage)}
              className={cn(
                'card-lift animate-rise text-left px-[18px] py-4 rounded-[16px] bg-surface border flex flex-col gap-2.5 cursor-pointer outline-none focus-visible:ring-4 focus-visible:ring-brand-100',
                !selected && 'border-line'
              )}
              style={{
                animationDelay: delay,
                ...(selected
                  ? { borderColor: stage.color, boxShadow: '0 0 0 3px rgb(200 240 90 / 0.08)' }
                  : {}),
              }}
            >
              <span className="flex items-center gap-2 text-[13px] text-[#A3AFBF]">
                <span className="w-[8px] h-[8px] rounded-full shrink-0" style={{ background: stage.color }} />
                {stage.label}
              </span>
              <span className="font-head text-[30px] font-semibold leading-none text-ink tabular-nums">
                {n === undefined ? (
                  <span className="block h-[30px] w-14 rounded-lg animate-pulse bg-slate-200/80" aria-hidden="true" />
                ) : (
                  n.toLocaleString('en-IN')
                )}
              </span>
              <span className="block h-[4px] rounded-sm bg-slate-200 overflow-hidden" aria-hidden="true">
                <span
                  className="block h-full origin-left animate-grow-x transition-[width] duration-700"
                  style={{ width: `${pct}%`, background: stage.color, animationDelay: delay }}
                />
              </span>
            </button>
          );
        })}
      </section>

      {/* Filters + table / board */}
      <section className="mt-5 p-4 sm:p-5 bg-surface border border-line rounded-2xl flex flex-col">
        <FilterBar
          actions={
            <div role="group" aria-label="View" className="seg-tabs">
              {(
                [
                  { key: 'table', label: 'Table', icon: Rows3 },
                  { key: 'board', label: 'Board', icon: SquareKanban },
                ] as const
              ).map(({ key, label, icon: Icon }) => {
                const on = viewMode === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setViewMode(key)}
                    className={cn(
                      'min-h-[36px] px-3.5 rounded-[9px] text-[13px] inline-flex items-center gap-1.5 transition-colors cursor-pointer outline-none focus-visible:ring-4 focus-visible:ring-brand-100',
                      on ? 'bg-lime text-on-brand font-semibold' : 'text-[#A3AFBF] hover:text-ink'
                    )}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    {label}
                  </button>
                );
              })}
            </div>
          }
          onClearAll={() => {
            setSearch('');
            setStatusFilter('all');
            setAgentFilter('');
            setDateRange({ startDate: '', endDate: '', preset: 'All Time' });
            setPage(1);
          }}
          activeFilters={[
            ...(search ? [{ id: 'search', label: 'Search', value: search }] : []),
            ...(statusFilter !== 'all'
              ? [{ id: 'status', label: 'Status', value: statusFilter }]
              : []),
            ...(agentFilter
              ? [
                  {
                    id: 'agent',
                    label: 'Agent',
                    value: agents.find((a) => a.id === agentFilter)?.name || agentFilter,
                  },
                ]
              : []),
            ...(dateRange.startDate && dateRange.endDate
              ? [
                  {
                    id: 'date',
                    label: 'Date',
                    value: `${dateRange.startDate} ~ ${dateRange.endDate}`,
                  },
                ]
              : []),
          ]}
          onRemoveFilter={(id) => {
            if (id === 'search') setSearch('');
            if (id === 'status') setStatusFilter('all');
            if (id === 'agent') setAgentFilter('');
            if (id === 'date')
              setDateRange({ startDate: '', endDate: '', preset: 'All Time' });
          }}
        >
          <div className="relative flex items-center w-full sm:w-[300px]">
            <Search className="w-4 h-4 text-muted absolute left-3.5 pointer-events-none" aria-hidden="true" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              aria-label="Search deliveries"
              placeholder="Search tracking, customer, courier…"
              className="w-full h-10 bg-panel border border-slate-200 rounded-xl text-[13px] text-ink placeholder:text-subtle pl-10 pr-9 transition-colors hover:border-line-strong focus:outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-100"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setPage(1);
                }}
                className="absolute right-2 w-7 h-7 flex items-center justify-center rounded-lg text-muted hover:text-ink hover:bg-hover transition-colors cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <Select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by status"
            wrapperClassName="w-full sm:w-44"
            className="text-xs"
            options={[
              { value: 'all', label: 'All Statuses' },
              { value: 'Order Created', label: 'Order Created' },
              { value: 'Received at Hub', label: 'Received at Hub' },
              { value: 'Ready for Dispatch', label: 'Ready for Dispatch' },
              { value: 'Assigned', label: 'Assigned' },
              { value: 'Picked Up', label: 'Picked Up' },
              { value: 'Out for Delivery', label: 'Out for Delivery' },
              { value: 'Delivered', label: 'Delivered' },
              { value: 'Failed', label: 'Failed' },
              { value: 'Returned to Hub', label: 'Returned to Hub' },
              { value: 'Returned to Merchant', label: 'Returned to Merchant' },
            ]}
          />

          <Select
            value={agentFilter}
            onChange={(e) => {
              setAgentFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by agent"
            wrapperClassName="w-full sm:w-44"
            className="text-xs"
            options={[
              { value: '', label: 'All Agents' },
              ...agents.map((a) => ({ value: a.id, label: a.name })),
            ]}
          />

          <DateRangePicker value={dateRange} onChange={setDateRange} />

          <span className="text-[13px] text-muted whitespace-nowrap" aria-live="polite">
            {loading
              ? 'Loading…'
              : `${totalItems.toLocaleString('en-IN')}${
                  statusFilter !== 'all' && allCount !== undefined
                    ? ` of ${allCount.toLocaleString('en-IN')}`
                    : ''
                } shipments`}
          </span>
        </FilterBar>

        {/* Statuses inside the selected stage */}
        {activeStageDef && activeStageDef.statuses.length > 1 && (
          <div
            key={activeStageDef.key}
            role="group"
            aria-label={`${activeStageDef.label} statuses`}
            className="animate-rise flex flex-wrap items-center gap-2 mb-4"
          >
            <span className="text-[12px] text-muted mr-1">{activeStageDef.label}:</span>
            {activeStageDef.statuses.map((s) => {
              const on = statusFilter.toLowerCase() === s.toLowerCase();
              const n = stageCounts?.byStatus[s];
              return (
                <button
                  key={s}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setStatusFilter(s);
                    setPage(1);
                  }}
                  className={cn(
                    'min-h-[32px] px-3 rounded-full text-[12px] border inline-flex items-center gap-1.5 transition-colors cursor-pointer outline-none focus-visible:ring-4 focus-visible:ring-brand-100',
                    on
                      ? 'bg-lime text-on-brand border-transparent font-semibold'
                      : 'bg-panel border-slate-200 text-[#A3AFBF] hover:text-ink hover:border-line-strong'
                  )}
                >
                  {s}
                  {n !== undefined && <span className="tabular-nums opacity-75">{n}</span>}
                </button>
              );
            })}
          </div>
        )}

        {viewMode === 'table' ? (
          <DataTable
            data={deliveries}
            columns={columns}
            loading={loading}
            selectable
            selectedKeys={selectedKeys}
            onSelectionChange={(keys) => setSelectedKeys(keys)}
            emptyText="No deliveries found matching current filters."
            onRowClick={(row) => navigate(`/deliveries/${row.id}`)}
            bulkActions={
              <Button
                variant="primary"
                size="xs"
                leftIcon={<Send className="w-3 h-3" />}
                onClick={() => setIsBulkModalOpen(true)}
              >
                Bulk Assign Agent ({selectedKeys.length})
              </Button>
            }
            pagination={{
              currentPage: page,
              totalPages,
              totalItems,
              pageSize,
              onPageChange: (p) => setPage(p),
              onPageSizeChange: (s) => {
                setPageSize(s);
                setPage(1);
              },
            }}
          />
        ) : (
          <div className="flex flex-col gap-3">
            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-64 rounded-[14px]" />
                ))}
              </div>
            ) : deliveries.length === 0 ? (
              <div className="rounded-xl border border-line bg-panel">
                <EmptyState title="No deliveries found matching current filters." />
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
                {boardColumns.map(({ stage, rows }) => (
                  <div
                    key={stage.key}
                    className="flex flex-col gap-2.5 p-3 rounded-[14px] bg-panel border border-line min-w-0"
                  >
                    <div
                      className="flex items-center justify-between px-1 pt-1 pb-2 border-b-2"
                      style={{ borderColor: BOARD_COLOR[stage.key as keyof typeof BOARD_COLOR] }}
                    >
                      <h3 className="font-sans text-[14px] font-semibold text-ink tracking-normal">
                        {stage.label}
                      </h3>
                      <span className="text-[12px] text-muted tabular-nums">{rows.length}</span>
                    </div>
                    {rows.length === 0 ? (
                      <p className="text-[12px] text-muted text-center py-6">Nothing here on this page</p>
                    ) : (
                      rows.map((d, i) => (
                        <Link
                          key={d.id}
                          to={`/deliveries/${d.id}`}
                          className="card-lift animate-rise block p-3.5 rounded-xl bg-surface border border-line outline-none focus-visible:ring-4 focus-visible:ring-brand-100"
                          style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}
                        >
                          <span className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[12px] text-ink-2 truncate">{d.trackingNumber}</span>
                            <span
                              className={cn(
                                'px-2 py-0.5 rounded-full text-[11px] whitespace-nowrap',
                                statusTone(d.status).chip
                              )}
                            >
                              {d.status}
                            </span>
                          </span>
                          <span className="block mt-2.5 font-semibold text-ink truncate">{d.customerName}</span>
                          <span className="block text-[12px] text-muted mt-0.5 truncate">
                            {d.itemDescription || d.packageType}
                          </span>
                          <span className="flex items-center justify-between gap-2 mt-2.5">
                            <span className="flex items-center gap-1.5 min-w-0">
                              <CourierAvatar name={d.agentName} size="sm" />
                              <span
                                className={cn(
                                  'text-[12px] truncate',
                                  d.agentName ? 'text-ink' : 'text-muted italic'
                                )}
                              >
                                {d.agentName || 'Unassigned'}
                              </span>
                            </span>
                            <span className="font-semibold text-[13px] text-ink tabular-nums">
                              {formatINR(d.amount)}
                            </span>
                          </span>
                        </Link>
                      ))
                    )}
                  </div>
                ))}
              </div>
            )}
            <Pagination
              currentPage={page}
              totalPages={totalPages}
              totalItems={totalItems}
              pageSize={pageSize}
              onPageChange={(p) => setPage(p)}
              onPageSizeChange={(s) => {
                setPageSize(s);
                setPage(1);
              }}
              className="rounded-xl border border-line"
            />
          </div>
        )}
      </section>

      {/* Bulk Assign Modal */}
      <Modal
        isOpen={isBulkModalOpen}
        onClose={() => setIsBulkModalOpen(false)}
        title="Bulk Assign Delivery Agent"
        description={`Assign ${selectedKeys.length} selected orders to a field delivery agent.`}
        footer={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsBulkModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              isLoading={bulkAssigning}
              disabled={!bulkAgentId}
              leftIcon={<UserCheck className="w-3.5 h-3.5" />}
              onClick={handleBulkAssign}
            >
              Confirm Assignment
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <FormField label="Select Delivery Agent" required>
            <Select
              value={bulkAgentId}
              onChange={(e) => setBulkAgentId(e.target.value)}
              placeholder="Choose an active agent"
              options={agents.map((a) => ({
                value: a.id,
                label: `${a.name} (${a.hubLocation} - ${a.status})`,
              }))}
            />
          </FormField>
          <div className="p-3 bg-[rgb(200_240_90/0.08)] border border-brand-100 rounded-xl text-[12px] text-ink-2 leading-relaxed">
            All {selectedKeys.length} deliveries will have their status updated to{' '}
            <strong className="text-lime font-semibold">Assigned</strong>, and timeline logs will be appended for tracking.
          </div>
        </div>
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(deliveryToDelete)}
        onCancel={() => setDeliveryToDelete(null)}
        onConfirm={handleDelete}
        title="Delete Delivery Order?"
        message={`Are you sure you want to delete delivery order "${deliveryToDelete?.trackingNumber}"?`}
        confirmText="Delete Order"
        variant="danger"
      />
    </div>
  );
};

export default Deliveries;
