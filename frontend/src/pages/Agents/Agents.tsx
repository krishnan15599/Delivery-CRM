import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Plus, Edit2, Trash2, Download, Bike, UsersRound } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  PageHeader,
  SearchBar,
  FilterBar,
  Button,
  Select,
  ConfirmDialog,
  EmptyState,
  Pagination,
  useToast,
} from '../../components/common';
import { agentService } from '../../services/agentService';
import { useAuth } from '../../context/AuthContext';
import { AddEditAgentModal } from './AddEditAgentModal';
import { KpiTile } from './KpiTile';
import {
  COURIER_STATUS,
  VEHICLE_ICON,
  avatarColorFor,
  initialsOf,
  successRate,
  successBarColor,
} from './courierUi';
import type { Agent, AgentStatus, VehicleType, CreateAgentInput } from '../../types/agent';

type StatusTab = 'all' | AgentStatus;
type SortKey = 'newest' | 'done' | 'rating' | 'cash';

const STATUS_TABS: { id: StatusTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'On Delivery', label: 'On delivery' },
  { id: 'Active', label: 'Available' },
  { id: 'Off Duty', label: 'Off duty' },
  { id: 'Inactive', label: 'Inactive' },
];

const SORTS: { id: SortKey; label: string }[] = [
  { id: 'newest', label: 'Newest' },
  { id: 'done', label: 'Deliveries' },
  { id: 'rating', label: 'Rating' },
  { id: 'cash', label: 'Cash held' },
];

const SORT_VALUE: Record<Exclude<SortKey, 'newest'>, (a: Agent) => number> = {
  done: (a) => a.completedDeliveriesCount,
  rating: (a) => a.rating,
  cash: (a) => a.pendingCashAmount,
};

const PAGE_SIZES = [12, 24, 48, 96];
/** The API returns at most 100 rows per page */
const ROSTER_PAGE_SIZE = 100;
const ROSTER_MAX_PAGES = 50;
const CASH_ALERT = 5000;

const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;

/** Every courier the user can see (all pages), for the summary, tab counts and export. */
const fetchRoster = async (): Promise<{ list: Agent[]; total: number }> => {
  const list: Agent[] = [];
  let page = 1;
  let totalPages = 1;
  let total = 0;
  do {
    const res = await agentService.getAgents({ page, pageSize: ROSTER_PAGE_SIZE });
    list.push(...res.data);
    totalPages = res.pagination.totalPages;
    total = res.pagination.totalItems;
    page++;
  } while (page <= totalPages && page <= ROSTER_MAX_PAGES);
  return { list, total: Math.max(total, list.length) };
};

const csvCell = (v: string | number) => {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const downloadRosterCsv = (agents: Agent[]) => {
  const headers = [
    'ID',
    'Name',
    'Phone',
    'Email',
    'Hub',
    'Vehicle',
    'Vehicle number',
    'Status',
    'Assigned',
    'Delivered',
    'Failed',
    'Success %',
    'Cash held',
    'Cash settled',
    'Rating',
    'Joined',
  ];
  const rows = agents.map((a) => {
    const rate = successRate(a);
    return [
      a.id,
      a.name,
      a.phone,
      a.email,
      a.hubLocation,
      a.vehicleType,
      a.vehicleNumber,
      a.status,
      a.assignedDeliveriesCount,
      a.completedDeliveriesCount,
      a.failedDeliveriesCount,
      rate === null ? '' : rate.toFixed(1),
      a.pendingCashAmount,
      a.settledCashAmount,
      a.rating,
      a.joiningDate,
    ];
  });
  const csv = [headers, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `courier-roster-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

/* ── Courier card (design: Couriers grid) ─────────────────────────────── */
const CourierCard: React.FC<{
  agent: Agent;
  delayMs: number;
  onEdit: () => void;
  onDelete: () => void;
}> = ({ agent, delayMs, onEdit, onDelete }) => {
  const status = COURIER_STATUS[agent.status] ?? COURIER_STATUS.Active;
  const rate = successRate(agent);
  const VehicleIcon = VEHICLE_ICON[agent.vehicleType] ?? Bike;
  const cash = agent.pendingCashAmount;

  return (
    <li className="animate-rise min-w-0" style={{ animationDelay: `${delayMs}ms` }}>
      <article className="card-lift relative h-full p-5 bg-surface border border-line rounded-[18px] flex flex-col gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative shrink-0">
            <div
              className="w-12 h-12 rounded-full text-on-brand font-semibold flex items-center justify-center"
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
          <div className="flex-1 min-w-0">
            <h3 className="m-0 font-sans text-[15px] font-semibold tracking-normal truncate">
              {/* Stretched link: the whole card opens the profile */}
              <Link
                to={`/agents/${agent.id}`}
                className="text-ink hover:text-lime transition-colors outline-none after:absolute after:inset-0 after:rounded-[18px] focus-visible:after:ring-4 focus-visible:after:ring-brand-100"
              >
                {agent.name}
              </Link>
            </h3>
            <div className="text-[12px] text-muted mt-0.5 truncate">
              {agent.hubLocation || 'No hub'}
              {agent.phone ? ` · ${agent.phone}` : ''}
            </div>
          </div>
          <span className={`text-[11px] px-[9px] py-[3px] rounded-full whitespace-nowrap shrink-0 ${status.chip}`}>
            {status.label}
          </span>
        </div>

        <dl className="grid grid-cols-3 gap-2">
          <div className="p-2.5 rounded-[10px] bg-panel min-w-0">
            <dt className="text-[11px] text-muted">Rating</dt>
            <dd className="font-semibold text-ink mt-[3px] truncate">★ {agent.rating.toFixed(2)}</dd>
          </div>
          <div className="p-2.5 rounded-[10px] bg-panel min-w-0">
            <dt className="text-[11px] text-muted">Delivered</dt>
            <dd className="font-semibold text-ink mt-[3px] truncate">
              {agent.completedDeliveriesCount.toLocaleString('en-IN')}
            </dd>
          </div>
          <div className="p-2.5 rounded-[10px] bg-panel min-w-0">
            <dt className="text-[11px] text-muted">Cash held</dt>
            <dd className={`font-semibold mt-[3px] truncate ${cash >= CASH_ALERT ? 'text-warn-ink' : 'text-ink'}`}>
              {cash > 0 ? rupees(cash) : '—'}
            </dd>
          </div>
        </dl>

        <div className="flex flex-col gap-1.5">
          <div className="flex justify-between gap-2 text-[12px] text-muted">
            <span className="truncate">
              Success rate ·{' '}
              {rate === null ? 'no finished deliveries' : `${agent.failedDeliveriesCount} failed`}
            </span>
            <b className="text-ink font-semibold">{rate === null ? '—' : `${rate.toFixed(1)}%`}</b>
          </div>
          <div className="h-1.5 rounded-[3px] bg-slate-200 overflow-hidden" aria-hidden="true">
            {rate !== null && (
              <div
                className="h-full origin-left animate-grow-x"
                style={{ width: `${rate}%`, background: successBarColor(rate), animationDelay: `${delayMs}ms` }}
              />
            )}
          </div>
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 pt-3 border-t border-[#1A2330] text-[12px] text-muted">
          <span className="flex items-center gap-1.5 min-w-0">
            <VehicleIcon className="w-3.5 h-3.5 shrink-0" />
            <span className="shrink-0">{agent.vehicleType}</span>
            {agent.vehicleNumber && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono truncate">{agent.vehicleNumber}</span>
              </>
            )}
          </span>
          <span className="flex items-center gap-1 shrink-0">
            <span className="mr-1">{agent.assignedDeliveriesCount} assigned</span>
            <button
              type="button"
              onClick={onEdit}
              aria-label={`Edit ${agent.name}`}
              title="Edit courier"
              className="relative z-10 w-9 h-9 rounded-[10px] flex items-center justify-center text-muted hover:text-ink hover:bg-hover transition-colors cursor-pointer outline-none focus-visible:ring-4 focus-visible:ring-brand-100"
            >
              <Edit2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              aria-label={`Delete ${agent.name}`}
              title="Delete courier"
              className="relative z-10 w-9 h-9 rounded-[10px] flex items-center justify-center text-muted hover:text-danger-ink hover:bg-[rgb(255_107_107/0.12)] transition-colors cursor-pointer outline-none focus-visible:ring-4 focus-visible:ring-red-200"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </span>
        </div>
      </article>
    </li>
  );
};

export const Agents: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const { role } = useAuth();

  const [loading, setLoading] = useState(true);
  const [agents, setAgents] = useState<Agent[]>([]);

  // Filter states
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [vehicleFilter, setVehicleFilter] = useState<string>('all');
  const [hubFilter, setHubFilter] = useState<string>('');
  const [sort, setSort] = useState<SortKey>('newest');

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0]);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  // Whole roster: summary tiles, tab counts, export
  const [roster, setRoster] = useState<Agent[]>([]);
  const [rosterTotal, setRosterTotal] = useState(0);
  const [rosterLoading, setRosterLoading] = useState(true);

  // Add/Edit modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [agentToEdit, setAgentToEdit] = useState<Agent | null>(null);

  useEffect(() => {
    if (searchParams.get('action') === 'add') {
      setAgentToEdit(null);
      setIsModalOpen(true);
    }
  }, [searchParams]);

  // Delete dialog state
  const [agentToDelete, setAgentToDelete] = useState<Agent | null>(null);

  const fetchAgents = useCallback(async () => {
    try {
      setLoading(true);
      const res = await agentService.getAgents({
        search: search.trim(),
        status: statusFilter !== 'all' ? (statusFilter as AgentStatus) : undefined,
        vehicleType: vehicleFilter !== 'all' ? (vehicleFilter as VehicleType) : undefined,
        hubLocation: hubFilter || undefined,
        page,
        pageSize,
      });

      setAgents(res.data);
      setTotalPages(res.pagination.totalPages);
      setTotalItems(res.pagination.totalItems);
    } catch {
      toast.error('Failed to load couriers');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, vehicleFilter, hubFilter, page, pageSize, toast]);

  useEffect(() => {
    fetchAgents();
  }, [fetchAgents]);

  const loadRoster = useCallback(async () => {
    try {
      setRosterLoading(true);
      const { list, total } = await fetchRoster();
      setRoster(list);
      setRosterTotal(total);
    } catch {
      // The list above already reports load errors; the summary just stays empty.
      setRoster([]);
      setRosterTotal(0);
    } finally {
      setRosterLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRoster();
  }, [loadRoster]);

  const handleSaveAgent = async (formData: CreateAgentInput) => {
    try {
      if (agentToEdit) {
        await agentService.updateAgent(agentToEdit.id, formData);
        toast.success(`Courier "${formData.name}" updated.`);
      } else {
        const created = await agentService.createAgent(formData);
        toast.success(`Courier "${created.name}" added.`);
      }
      setAgentToEdit(null);
      fetchAgents();
      loadRoster();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save courier profile');
    }
  };

  const handleDeleteAgent = async () => {
    if (!agentToDelete) return;
    try {
      await agentService.deleteAgent(agentToDelete.id);
      toast.success(`Courier "${agentToDelete.name}" deleted.`);
      setAgentToDelete(null);
      fetchAgents();
      loadRoster();
    } catch {
      toast.error('Failed to delete courier');
    }
  };

  const openAdd = () => {
    setAgentToEdit(null);
    setIsModalOpen(true);
  };

  const exportRoster = () => {
    if (roster.length === 0) return;
    downloadRosterCsv(roster);
    toast.success(`Exported ${roster.length} ${roster.length === 1 ? 'courier' : 'couriers'}.`);
  };

  /* ── Summary from the whole roster ── */
  const summary = useMemo(() => {
    const n = roster.length;
    const hubs = new Set(roster.map((a) => a.hubLocation.trim()).filter(Boolean)).size;
    const best = roster.reduce<Agent | null>((b, a) => (!b || a.rating > b.rating ? a : b), null);
    const avgRating = n ? roster.reduce((s, a) => s + a.rating, 0) / n : null;
    const done = roster.reduce((s, a) => s + a.completedDeliveriesCount, 0);
    const failed = roster.reduce((s, a) => s + a.failedDeliveriesCount, 0);
    const assigned = roster.reduce((s, a) => s + a.assignedDeliveriesCount, 0);
    const cash = roster.reduce((s, a) => s + a.pendingCashAmount, 0);
    const holding = roster.filter((a) => a.pendingCashAmount > 0).length;
    const byStatus: Record<StatusTab, number> = {
      all: rosterTotal,
      Active: 0,
      'On Delivery': 0,
      'Off Duty': 0,
      Inactive: 0,
    };
    roster.forEach((a) => {
      if (a.status in byStatus) byStatus[a.status]++;
    });
    return { n, hubs, best, avgRating, done, failed, assigned, cash, holding, byStatus };
  }, [roster, rosterTotal]);

  const finished = summary.done + summary.failed;
  const pending = rosterLoading ? '…' : null;

  const sortedAgents = useMemo(() => {
    if (sort === 'newest') return agents;
    const key = SORT_VALUE[sort];
    return [...agents].sort((a, b) => key(b) - key(a));
  }, [agents, sort]);

  return (
    <div className="space-y-5 pb-12">
      <PageHeader
        title="Couriers"
        subtitle="Your delivery fleet: status, vehicles, cash held and delivery performance."
        breadcrumbs={[{ label: 'Dashboard', path: '/dashboard' }, { label: 'Couriers' }]}
        actions={
          <>
            <Button
              variant="outline"
              className="h-11"
              leftIcon={<Download className="w-4 h-4" />}
              onClick={exportRoster}
              disabled={rosterLoading || roster.length === 0}
            >
              Export roster
            </Button>
            <Button variant="primary" className="h-11" leftIcon={<Plus className="w-4 h-4" />} onClick={openAdd}>
              Add courier
            </Button>
          </>
        }
      />

      {/* KPI summary */}
      <section aria-label="Fleet summary" className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3.5">
        <KpiTile
          label="Couriers"
          value={pending ?? summary.byStatus.all.toLocaleString('en-IN')}
          sub={pending ?? `across ${summary.hubs} ${summary.hubs === 1 ? 'hub' : 'hubs'}`}
          delayMs={50}
        />
        <KpiTile
          label="Average rating"
          value={pending ?? (summary.avgRating === null ? '—' : `★ ${summary.avgRating.toFixed(2)}`)}
          sub={pending ?? (summary.best ? `best: ${summary.best.name} ${summary.best.rating.toFixed(2)}` : 'No couriers yet')}
          delayMs={100}
        />
        <KpiTile
          label="Lifetime deliveries"
          value={pending ?? summary.done.toLocaleString('en-IN')}
          sub={
            pending ??
            (finished > 0
              ? `${Math.round((summary.done / finished) * 100)}% success · ${summary.failed.toLocaleString('en-IN')} failed`
              : 'No finished deliveries yet')
          }
          delayMs={150}
        />
        <KpiTile
          label="Assigned right now"
          value={pending ?? summary.assigned.toLocaleString('en-IN')}
          sub={pending ?? (summary.n ? `avg ${(summary.assigned / summary.n).toFixed(1)} per courier` : '—')}
          delayMs={200}
        />
        <KpiTile
          label="Cash held"
          value={pending ?? rupees(summary.cash)}
          sub={
            pending ??
            (summary.holding
              ? `${summary.holding} ${summary.holding === 1 ? 'courier' : 'couriers'} to settle${role === 'Admin' ? ' →' : ''}`
              : 'All settled')
          }
          delayMs={250}
          to={role === 'Admin' ? '/collections' : undefined}
        />
      </section>

      {/* Status tabs + sort */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Filter couriers by status" className="seg-tabs">
          {STATUS_TABS.map((t) => {
            const on = statusFilter === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => {
                  setStatusFilter(t.id);
                  setPage(1);
                }}
                className={`min-h-9 px-3 rounded-[9px] text-[13px] inline-flex items-center gap-1.5 cursor-pointer transition-colors outline-none focus-visible:ring-4 focus-visible:ring-brand-100 ${
                  on ? 'bg-lime text-on-brand font-semibold' : 'text-[#A3AFBF] hover:text-ink'
                }`}
              >
                {t.label}
                {!rosterLoading && <span className="text-[11px] opacity-75">{summary.byStatus[t.id]}</span>}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted" role="group" aria-label="Sort couriers">
          <span>Sort by</span>
          {SORTS.map((s) => {
            const on = sort === s.id;
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={on}
                onClick={() => setSort(s.id)}
                className={`min-h-9 px-3 rounded-[9px] border text-[13px] cursor-pointer transition-colors outline-none focus-visible:ring-4 focus-visible:ring-brand-100 ${
                  on ? 'bg-hover text-ink border-line-strong' : 'text-[#A3AFBF] border-slate-200 hover:text-ink'
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Search + vehicle + hub */}
      <FilterBar
        onClearAll={() => {
          setSearch('');
          setStatusFilter('all');
          setVehicleFilter('all');
          setHubFilter('');
          setPage(1);
        }}
        activeFilters={[
          ...(search ? [{ id: 'search', label: 'Search', value: search }] : []),
          ...(statusFilter !== 'all' ? [{ id: 'status', label: 'Status', value: statusFilter }] : []),
          ...(vehicleFilter !== 'all' ? [{ id: 'vehicle', label: 'Vehicle', value: vehicleFilter }] : []),
          ...(hubFilter ? [{ id: 'hub', label: 'Hub', value: hubFilter }] : []),
        ]}
        onRemoveFilter={(id) => {
          if (id === 'search') setSearch('');
          if (id === 'status') setStatusFilter('all');
          if (id === 'vehicle') setVehicleFilter('all');
          if (id === 'hub') setHubFilter('');
        }}
      >
        <SearchBar
          value={search}
          onChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          placeholder="Search name, phone, plate #..."
          className="w-full sm:w-64"
        />

        <Select
          aria-label="Vehicle"
          value={vehicleFilter}
          onChange={(e) => {
            setVehicleFilter(e.target.value);
            setPage(1);
          }}
          wrapperClassName="w-full sm:w-40"
          className="text-xs"
          options={[
            { value: 'all', label: 'All Vehicles' },
            { value: 'Bike', label: 'Motorbike' },
            { value: 'Scooter', label: 'Scooter' },
            { value: 'Van', label: 'Van' },
            { value: 'Truck', label: 'Truck' },
          ]}
        />

        <Select
          aria-label="Hub"
          value={hubFilter}
          onChange={(e) => {
            setHubFilter(e.target.value);
            setPage(1);
          }}
          wrapperClassName="w-full sm:w-40"
          className="text-xs"
          options={[
            { value: '', label: 'All Hubs' },
            { value: 'Indiranagar Hub', label: 'Indiranagar' },
            { value: 'Koramangala Hub', label: 'Koramangala' },
            { value: 'Whitefield Hub', label: 'Whitefield' },
            { value: 'Banjara Hub', label: 'Banjara' },
          ]}
        />
      </FilterBar>

      {/* Courier cards */}
      <section aria-label="Couriers" aria-busy={loading}>
        {loading ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-4">
            {Array.from({ length: Math.min(pageSize, 8) }, (_, i) => (
              <div key={i} className="h-[268px] rounded-[18px] bg-surface border border-line animate-pulse" />
            ))}
          </div>
        ) : sortedAgents.length === 0 ? (
          <div className="bg-surface border border-line rounded-[18px] py-6">
            <EmptyState
              icon={UsersRound}
              title="No couriers found matching criteria."
              description="Try another status, vehicle or hub, or clear the search."
              action={
                <Button variant="primary" size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={openAdd}>
                  Add courier
                </Button>
              }
            />
          </div>
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-4">
            {sortedAgents.map((agent, i) => (
              <CourierCard
                key={agent.id}
                agent={agent}
                delayMs={Math.min(i * 40, 480)}
                onEdit={() => {
                  setAgentToEdit(agent);
                  setIsModalOpen(true);
                }}
                onDelete={() => setAgentToDelete(agent)}
              />
            ))}
          </ul>
        )}
      </section>

      {totalItems > 0 && (
        <Pagination
          className="rounded-2xl border"
          currentPage={page}
          totalPages={totalPages}
          totalItems={totalItems}
          pageSize={pageSize}
          pageSizeOptions={PAGE_SIZES}
          onPageChange={(p) => setPage(p)}
          onPageSizeChange={(s) => {
            setPageSize(s);
            setPage(1);
          }}
        />
      )}

      {/* Add / Edit Modal */}
      <AddEditAgentModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setAgentToEdit(null);
          if (searchParams.get('action') === 'add') {
            const nextParams = new URLSearchParams(searchParams);
            nextParams.delete('action');
            setSearchParams(nextParams, { replace: true });
          }
        }}
        onSave={async (data) => {
          await handleSaveAgent(data);
          if (searchParams.get('action') === 'add') {
            const nextParams = new URLSearchParams(searchParams);
            nextParams.delete('action');
            setSearchParams(nextParams, { replace: true });
          }
        }}
        agentToEdit={agentToEdit}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={Boolean(agentToDelete)}
        onCancel={() => setAgentToDelete(null)}
        onConfirm={handleDeleteAgent}
        title="Delete courier?"
        message={`Are you sure you want to delete "${agentToDelete?.name}"? Historical delivery and collection audit logs will be retained.`}
        confirmText="Delete courier"
        variant="danger"
      />
    </div>
  );
};

export default Agents;
