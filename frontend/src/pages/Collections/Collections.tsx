import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, UserCheck, Wallet } from 'lucide-react';
import {
  PageHeader,
  DataTable,
  FilterBar,
  SearchBar,
  Select,
  Button,
  Modal,
  FormField,
  Input,
  ConfirmDialog,
  DateRangePicker,
  useToast,
  type Column,
  type DateRange,
} from '../../components/common';
import { collectionService } from '../../services/collectionService';
import { agentService } from '../../services/agentService';
import type {
  Collection,
  CollectionStatus,
  CollectionSummary,
  PaymentMode,
} from '../../types/collection';
import type { Agent } from '../../types/agent';
import { cn } from '../../utils/cn';

const inr = (v: number) => `₹${(v || 0).toLocaleString('en-IN')}`;

/** "17 Dec, 16:30" for timestamps, "17 Dec" for plain dates; raw text if unparseable. */
const fmtWhen = (value?: string, withTime = true): string => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const hasTime = withTime && String(value).includes('T');
  return d.toLocaleString(
    'en-IN',
    hasTime
      ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }
      : { day: 'numeric', month: 'short' }
  );
};

const MODE_META: Record<PaymentMode, { swatch: string; chip: string; note: string }> = {
  Cash: {
    swatch: 'bg-info',
    chip: 'bg-[rgb(90_180_255/0.14)] text-info-ink',
    note: 'cash on delivery',
  },
  UPI: {
    swatch: 'bg-warn',
    chip: 'bg-[rgb(255_159_67/0.15)] text-warn-ink',
    note: 'UPI / QR at the door',
  },
  Card: {
    swatch: 'bg-lime',
    chip: 'bg-[rgb(200_240_90/0.12)] text-lime',
    note: 'card / mPOS',
  },
};

/** Status chips as drawn in the design (12px, tinted, dot in currentColor). */
const STATUS_CHIP: Record<CollectionStatus, string> = {
  Settled: 'bg-[rgb(200_240_90/0.12)] text-lime',
  Collected: 'bg-[rgb(90_180_255/0.14)] text-info-ink',
  Pending: 'bg-[rgb(255_159_67/0.15)] text-warn-ink',
};

/** Couriers holding at least this much cash are flagged in orange. */
const HIGH_CASH_HELD = 5000;

export const Collections: React.FC = () => {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [loading, setLoading] = useState(true);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [summary, setSummary] = useState<CollectionSummary | null>(null);
  const [agents, setAgents] = useState<Agent[]>([]);

  // Page-wide figures for the charts (independent of the table filters)
  const [allCollections, setAllCollections] = useState<Collection[]>([]);
  const [insightsLoading, setInsightsLoading] = useState(true);

  // Tabs & filters
  const initialTab = searchParams.get('tab')?.toLowerCase();
  const [activeTab, setActiveTab] = useState<string>(
    initialTab === 'pending'
      ? 'Pending'
      : initialTab === 'settled'
      ? 'Settled'
      : initialTab === 'collected'
      ? 'Collected'
      : 'all'
  );
  const [search, setSearch] = useState('');
  const [agentFilter, setAgentFilter] = useState('');
  const [modeFilter, setModeFilter] = useState<string>('all');
  const [dateRange, setDateRange] = useState<DateRange>({
    startDate: '',
    endDate: '',
    preset: 'All Time',
  });

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  // Selection & Settlement modal
  const [selectedKeys, setSelectedKeys] = useState<(string | number)[]>([]);
  const [isSettleModalOpen, setIsSettleModalOpen] = useState(false);
  const [settleAgentId, setSettleAgentId] = useState('');
  const [settleNotes, setSettleNotes] = useState('');
  const [isSettling, setIsSettling] = useState(false);

  // Single item settlement
  const [collectionToSettle, setCollectionToSettle] = useState<Collection | null>(null);

  const fetchCollections = useCallback(async () => {
    try {
      setLoading(true);
      const [colRes, sumRes] = await Promise.all([
        collectionService.getCollections({
          search: search.trim(),
          status: activeTab !== 'all' ? (activeTab as CollectionStatus) : undefined,
          agentId: agentFilter || undefined,
          paymentMode: modeFilter !== 'all' ? (modeFilter as PaymentMode) : undefined,
          startDate: dateRange.startDate || undefined,
          endDate: dateRange.endDate || undefined,
          page,
          pageSize,
        }),
        collectionService.getCollectionSummary(),
      ]);

      setCollections(colRes.data);
      setTotalPages(colRes.pagination.totalPages);
      setTotalItems(colRes.pagination.totalItems);
      setSummary(sumRes);
    } catch {
      toast.error('Failed to load collections data');
    } finally {
      setLoading(false);
    }
  }, [activeTab, search, agentFilter, modeFilter, dateRange, page, pageSize, toast]);

  // Agents (filter + cash held) and the unfiltered collection list (payment-mode split)
  const loadInsights = useCallback(async () => {
    setInsightsLoading(true);
    const [agentRes, allRes] = await Promise.allSettled([
      agentService.getAgents(),
      collectionService.getCollections({ pageSize: 1000 }),
    ]);
    if (agentRes.status === 'fulfilled') setAgents(agentRes.value.data);
    if (allRes.status === 'fulfilled') setAllCollections(allRes.value.data);
    setInsightsLoading(false);
  }, []);

  useEffect(() => {
    loadInsights();
  }, [loadInsights]);

  useEffect(() => {
    const tabParam = searchParams.get('tab')?.toLowerCase();
    if (tabParam === 'pending') setActiveTab('Pending');
    else if (tabParam === 'settled') setActiveTab('Settled');
    else if (tabParam === 'collected') setActiveTab('Collected');
    else if (!tabParam) setActiveTab('all');
  }, [searchParams]);

  useEffect(() => {
    fetchCollections();
  }, [fetchCollections]);

  const refreshAll = () => {
    fetchCollections();
    loadInsights();
  };

  // Bulk / Selected settlement
  const handleSettleSelected = async () => {
    if (selectedKeys.length === 0) return;
    try {
      setIsSettling(true);
      const ids = selectedKeys.map(String);
      await collectionService.settleCollections({
        collectionIds: ids,
        settledBy: 'Admin Krishnan',
        notes: settleNotes || 'Bulk cashier settlement',
      });

      toast.success(`Settled ${ids.length} collections successfully!`);
      setSelectedKeys([]);
      setIsSettleModalOpen(false);
      setSettleNotes('');
      refreshAll();
    } catch {
      toast.error('Failed to settle collections');
    } finally {
      setIsSettling(false);
    }
  };

  // Agent quick settle
  const handleSettleAgentAll = async () => {
    if (!settleAgentId) return;
    const agentCols = collections.filter(
      (c) => c.agentId === settleAgentId && c.status !== 'Settled'
    );
    if (agentCols.length === 0) {
      toast.info('No pending collections found for this agent in current view.');
      return;
    }

    try {
      setIsSettling(true);
      const ids = agentCols.map((c) => c.id);
      await collectionService.settleCollections({
        collectionIds: ids,
        settledBy: 'Admin Krishnan',
        notes: settleNotes || `Cashier desk settlement with agent`,
      });

      toast.success(`Settled ${ids.length} collections for agent!`);
      setIsSettleModalOpen(false);
      setSettleAgentId('');
      setSettleNotes('');
      refreshAll();
    } catch {
      toast.error('Failed to settle agent collections');
    } finally {
      setIsSettling(false);
    }
  };

  const changeTab = (tab: string) => {
    setActiveTab(tab);
    setPage(1);
    setSearchParams(tab === 'all' ? {} : { tab: tab.toLowerCase() });
  };

  // ── Derived figures ──────────────────────────────────────────────
  const totals = useMemo(() => {
    const pending = summary?.totalPendingAmount || 0;
    const collected = summary?.totalCollectedAmount || 0;
    const settled = summary?.totalSettledAmount || 0;
    const pendingCount = summary?.pendingCount || 0;
    const collectedCount = summary?.collectedCount || 0;
    const settledCount = summary?.settledCount || 0;
    return {
      amount: pending + collected + settled,
      count: pendingCount + collectedCount + settledCount,
      pending,
      collected,
      settled,
      pendingCount,
      collectedCount,
      settledCount,
    };
  }, [summary]);

  const kpis = useMemo(() => {
    const pct = (v: number) => (totals.amount ? (v / totals.amount) * 100 : 0);
    return [
      {
        label: 'Total collections',
        value: totals.amount,
        count: totals.count,
        text: 'text-ink',
        bar: 'bg-ink',
        pct: totals.amount ? 100 : 0,
      },
      {
        label: 'Settled',
        value: totals.settled,
        count: totals.settledCount,
        text: 'text-lime',
        bar: 'bg-lime',
        pct: pct(totals.settled),
      },
      {
        label: 'Collected, not settled',
        value: totals.collected,
        count: totals.collectedCount,
        text: 'text-info-ink',
        bar: 'bg-info-ink',
        // keep a sliver visible when there is any cash waiting
        pct: totals.collected ? Math.max(pct(totals.collected), 2) : 0,
      },
      {
        label: 'Pending',
        value: totals.pending,
        count: totals.pendingCount,
        text: 'text-warn-ink',
        bar: 'bg-warn-ink',
        pct: pct(totals.pending),
      },
    ];
  }, [totals]);

  const cashHeld = useMemo(
    () =>
      agents
        .filter((a) => a.pendingCashAmount > 0)
        .sort((a, b) => b.pendingCashAmount - a.pendingCashAmount),
    [agents]
  );
  const topHeld = cashHeld.slice(0, 10);
  const heldTotal = cashHeld.reduce((s, a) => s + a.pendingCashAmount, 0);
  const heldMax = topHeld[0]?.pendingCashAmount || 1;

  const modeStats = useMemo(() => {
    const total = allCollections.reduce((s, c) => s + c.amount, 0);
    const rows = (Object.keys(MODE_META) as PaymentMode[]).map((mode) => {
      const items = allCollections.filter((c) => c.paymentMode === mode);
      const amount = items.reduce((s, c) => s + c.amount, 0);
      return { mode, count: items.length, amount, pct: total ? (amount / total) * 100 : 0 };
    });
    rows.sort((a, b) => b.amount - a.amount);
    return { total, rows };
  }, [allCollections]);

  const columns: Column<Collection>[] = [
    {
      key: 'trackingNumber',
      header: 'Collection',
      sortable: true,
      render: (row) => (
        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="font-mono text-[12px] text-ink">{row.trackingNumber}</span>
          <span
            className="font-mono text-[11px] text-muted truncate max-w-[150px]"
            title={row.id}
          >
            {row.id}
          </span>
        </div>
      ),
    },
    {
      key: 'customerName',
      header: 'Customer',
      render: (row) => (
        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="font-medium text-ink">{row.customerName}</span>
          {row.notes && (
            <span className="text-[12px] text-muted truncate max-w-[220px]" title={row.notes}>
              {row.notes}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'agentName',
      header: 'Courier',
      render: (row) =>
        row.agentName && row.agentName !== 'Unassigned' ? (
          <span className="text-ink">{row.agentName}</span>
        ) : (
          <span className="italic text-muted">Unassigned</span>
        ),
    },
    {
      key: 'paymentMode',
      header: 'Mode',
      render: (row) => (
        <span
          className={cn(
            'inline-block px-[9px] py-[3px] rounded-md text-[12px] font-medium',
            MODE_META[row.paymentMode]?.chip || 'bg-[rgb(139_152_169/0.16)] text-ink-2'
          )}
        >
          {row.paymentMode}
        </span>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      sortable: true,
      render: (row) => (
        <span className="font-semibold text-ink tabular-nums">{inr(row.amount)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => {
        const when =
          row.status === 'Settled'
            ? row.settledAt
              ? `Settled ${fmtWhen(row.settledAt)}`
              : 'Settled'
            : row.status === 'Collected'
            ? row.collectedAt
              ? `Collected ${fmtWhen(row.collectedAt)}`
              : 'Cash with courier'
            : `Not collected yet · ${fmtWhen(row.createdAt, false)}`;
        return (
          <div className="flex flex-col items-start gap-[3px]">
            <span
              className={cn(
                'inline-flex items-center gap-[6px] px-[10px] py-[3px] rounded-full text-[12px] font-medium whitespace-nowrap',
                STATUS_CHIP[row.status] || 'bg-[rgb(139_152_169/0.16)] text-ink-2'
              )}
            >
              <span className="w-[6px] h-[6px] rounded-full bg-current" aria-hidden="true" />
              {row.status}
            </span>
            <span className="text-[11px] text-muted">{when}</span>
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      render: (row) =>
        row.status !== 'Settled' ? (
          <button
            type="button"
            aria-label={`Settle collection ${row.trackingNumber}`}
            title={row.status === 'Pending' ? 'Not collected yet — settle anyway' : undefined}
            onClick={(e) => {
              e.stopPropagation();
              setCollectionToSettle(row);
            }}
            className={cn(
              'min-h-[34px] px-[14px] rounded-[9px] text-[12px] font-semibold cursor-pointer transition-colors outline-none focus-visible:ring-4 focus-visible:ring-brand-100',
              row.status === 'Collected'
                ? 'bg-lime text-on-brand hover:bg-brand-800'
                : 'border border-slate-200 text-ink-2 hover:bg-hover hover:border-line-strong hover:text-ink'
            )}
          >
            Settle
          </button>
        ) : (
          <span className="inline-flex items-center justify-end gap-1 text-[12px] text-muted">
            <Check className="w-3 h-3 text-lime" aria-hidden="true" />
            {row.settledBy ? `by ${row.settledBy}` : 'Settled'}
          </span>
        ),
    },
  ];

  const tabItems = [
    { id: 'all', label: 'All', count: totals.count },
    { id: 'Pending', label: 'Pending', count: totals.pendingCount },
    { id: 'Collected', label: 'Collected', count: totals.collectedCount },
    { id: 'Settled', label: 'Settled', count: totals.settledCount },
  ];

  const selectedAgent = agents.find((a) => a.id === settleAgentId);

  return (
    <div className="space-y-[20px] pb-16">
      <PageHeader
        title="Collections"
        subtitle="Cash-on-delivery collections, cash held by couriers, and settlements."
        breadcrumbs={[
          { label: 'Dashboard', path: '/dashboard' },
          { label: 'Collections' },
        ]}
        actions={
          <Button
            variant="primary"
            leftIcon={<UserCheck className="w-4 h-4" />}
            className="min-h-[44px]"
            onClick={() => setIsSettleModalOpen(true)}
          >
            Settle with agent
          </Button>
        }
      />

      {/* Totals */}
      <section
        aria-label="Totals"
        className="grid gap-[16px] grid-cols-[repeat(auto-fit,minmax(210px,1fr))]"
      >
        {kpis.map((k, i) => (
          <div
            key={k.label}
            className="card-lift animate-rise p-[20px] bg-surface border border-line rounded-[18px] flex flex-col gap-[10px]"
            style={{ animationDelay: `${50 + i * 60}ms` }}
          >
            <div className="flex justify-between gap-2 text-[13px] text-muted">
              <span>{k.label}</span>
              <span className="shrink-0">
                {summary ? `${k.count} ${k.count === 1 ? 'record' : 'records'}` : '—'}
              </span>
            </div>
            <div
              className={cn(
                'font-head text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] leading-none tabular-nums',
                k.text
              )}
            >
              {summary ? inr(k.value) : '—'}
            </div>
            <div className="h-[4px] rounded-[2px] bg-slate-200 overflow-hidden">
              {summary && (
                <div
                  className={cn(
                    'h-full animate-grow-x origin-left transition-[width] duration-700',
                    k.bar
                  )}
                  style={{ width: `${k.pct.toFixed(1)}%`, animationDelay: `${50 + i * 60}ms` }}
                />
              )}
            </div>
          </div>
        ))}
      </section>

      {/* Cash held + payment mode */}
      <div className="flex flex-wrap gap-[16px]">
        <section
          aria-labelledby="cash-held-title"
          className="card-lift animate-rise [animation-delay:250ms] flex-[7_1_480px] min-w-0 p-[22px] bg-surface border border-line rounded-[18px] flex flex-col gap-[14px]"
        >
          <div>
            <h2 id="cash-held-title" className="font-head text-[18px] font-semibold text-ink">
              Cash held by couriers
            </h2>
            <p className="text-[12px] text-muted mt-[4px]">
              {insightsLoading && agents.length === 0
                ? 'Loading couriers…'
                : cashHeld.length === 0
                ? 'No courier is holding cash right now'
                : `${
                    cashHeld.length > topHeld.length
                      ? `Top ${topHeld.length} of ${cashHeld.length} couriers`
                      : `${cashHeld.length} ${cashHeld.length === 1 ? 'courier' : 'couriers'}`
                  } · ${inr(heldTotal)} to be handed over`}
            </p>
          </div>

          {cashHeld.length === 0 && !insightsLoading ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-2 py-8 text-center">
              <span className="w-11 h-11 rounded-xl bg-brand-50 text-lime flex items-center justify-center">
                <Wallet className="w-5 h-5" aria-hidden="true" />
              </span>
              <span className="text-[13px] text-muted">All collected cash has been handed over.</span>
            </div>
          ) : (
            <ul className="flex flex-col gap-[14px]" aria-label="Cash held per courier">
              {topHeld.map((a, i) => (
                <li
                  key={a.id}
                  className="grid grid-cols-[minmax(0,140px)_minmax(0,1fr)_auto] items-center gap-[12px]"
                >
                  <span className="text-[13px] text-ink truncate" title={a.name}>
                    {a.name}
                  </span>
                  <div className="h-[18px] rounded-md bg-panel overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-md animate-grow-x origin-left',
                        a.pendingCashAmount >= HIGH_CASH_HELD ? 'bg-warn' : 'bg-info'
                      )}
                      style={{
                        width: `${((a.pendingCashAmount / heldMax) * 100).toFixed(1)}%`,
                        animationDelay: `${350 + i * 50}ms`,
                      }}
                    />
                  </div>
                  <span className="min-w-[72px] text-right text-[13px] font-semibold text-ink tabular-nums">
                    {inr(a.pendingCashAmount)}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {topHeld.length > 0 && (
            <div className="mt-auto pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-[8px] h-[8px] rounded-[2px] bg-warn" aria-hidden="true" />
                {inr(HIGH_CASH_HELD)} or more
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-[8px] h-[8px] rounded-[2px] bg-info" aria-hidden="true" />
                Under {inr(HIGH_CASH_HELD)}
              </span>
            </div>
          )}
        </section>

        <section
          aria-labelledby="payment-mode-title"
          className="card-lift animate-rise [animation-delay:300ms] flex-[5_1_340px] min-w-0 p-[22px] bg-surface border border-line rounded-[18px] flex flex-col gap-[16px]"
        >
          <div>
            <h2 id="payment-mode-title" className="font-head text-[18px] font-semibold text-ink">
              By payment mode
            </h2>
            <p className="text-[12px] text-muted mt-[4px]">
              {insightsLoading && allCollections.length === 0
                ? 'Loading…'
                : `Share of ${inr(modeStats.total)} across ${allCollections.length} ${
                    allCollections.length === 1 ? 'record' : 'records'
                  }`}
            </p>
          </div>

          <div
            className="flex h-[14px] rounded-[7px] overflow-hidden gap-[3px] bg-panel"
            role="img"
            aria-label={modeStats.rows
              .map((r) => `${r.mode} ${r.pct.toFixed(1)}%`)
              .join(', ')}
          >
            {modeStats.rows
              .filter((r) => r.amount > 0)
              .map((r, i) => (
                <div
                  key={r.mode}
                  className={cn('h-full animate-grow-x origin-left', MODE_META[r.mode].swatch)}
                  style={{ width: `${r.pct}%`, animationDelay: `${400 + i * 150}ms` }}
                />
              ))}
          </div>

          <ul className="list-stagger flex flex-col gap-[12px]">
            {modeStats.rows.map((r) => (
              <li
                key={r.mode}
                className="flex items-center gap-[12px] p-[14px] rounded-xl bg-panel border border-line"
              >
                <span
                  className={cn('w-[10px] h-[10px] rounded-[3px] shrink-0', MODE_META[r.mode].swatch)}
                  aria-hidden="true"
                />
                <span className="flex-1 min-w-0">
                  <span className="block font-semibold text-ink">{r.mode}</span>
                  <span className="block text-[12px] text-muted truncate">
                    {r.count} {r.count === 1 ? 'payment' : 'payments'} · {MODE_META[r.mode].note}
                  </span>
                </span>
                <span className="text-right shrink-0">
                  <span className="block font-semibold text-ink tabular-nums">{inr(r.amount)}</span>
                  <span className="block text-[12px] text-muted">{r.pct.toFixed(1)}%</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* All collections */}
      <section
        aria-labelledby="all-collections-title"
        className="p-[16px] sm:p-[20px] bg-surface border border-line rounded-[18px] space-y-[16px]"
      >
        <div className="flex flex-wrap justify-between items-center gap-3">
          <h2 id="all-collections-title" className="font-head text-[18px] font-semibold text-ink">
            All collections
          </h2>
          <div role="tablist" aria-label="Filter collections by status" className="seg-tabs">
            {tabItems.map((t) => {
              const selected = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => changeTab(t.id)}
                  className={cn(
                    'min-h-[36px] px-[12px] rounded-[9px] text-[13px] flex items-center gap-1.5 cursor-pointer transition-colors outline-none focus-visible:ring-4 focus-visible:ring-brand-100',
                    selected ? 'bg-lime text-on-brand font-semibold' : 'text-[#A3AFBF] hover:text-ink'
                  )}
                >
                  {t.label}
                  {summary && <span className="text-[11px] opacity-75">{t.count}</span>}
                </button>
              );
            })}
          </div>
        </div>

        {/* Filters */}
        <FilterBar
          totalResults={totalItems}
          onClearAll={() => {
            setSearch('');
            setAgentFilter('');
            setModeFilter('all');
            setDateRange({ startDate: '', endDate: '', preset: 'All Time' });
            setPage(1);
          }}
          activeFilters={[
            ...(search ? [{ id: 'search', label: 'Search', value: search }] : []),
            ...(agentFilter
              ? [
                  {
                    id: 'agent',
                    label: 'Agent',
                    value: agents.find((a) => a.id === agentFilter)?.name || agentFilter,
                  },
                ]
              : []),
            ...(modeFilter !== 'all'
              ? [{ id: 'mode', label: 'Payment Mode', value: modeFilter }]
              : []),
          ]}
          onRemoveFilter={(id) => {
            if (id === 'search') setSearch('');
            if (id === 'agent') setAgentFilter('');
            if (id === 'mode') setModeFilter('all');
          }}
        >
          <SearchBar
            value={search}
            onChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
            placeholder="Search tracking #, customer..."
            className="max-w-xs"
          />

          <Select
            value={agentFilter}
            onChange={(e) => {
              setAgentFilter(e.target.value);
              setPage(1);
            }}
            wrapperClassName="w-full sm:w-40"
            className="text-xs"
            options={[
              { value: '', label: 'All Agents' },
              ...agents.map((a) => ({ value: a.id, label: a.name })),
            ]}
          />

          <Select
            value={modeFilter}
            onChange={(e) => {
              setModeFilter(e.target.value);
              setPage(1);
            }}
            wrapperClassName="w-full sm:w-36"
            className="text-xs"
            options={[
              { value: 'all', label: 'All Modes' },
              { value: 'Cash', label: 'Cash' },
              { value: 'UPI', label: 'UPI' },
              { value: 'Card', label: 'Card' },
            ]}
          />

          <DateRangePicker value={dateRange} onChange={setDateRange} />
        </FilterBar>

        {/* Collections Table */}
        <DataTable
          data={collections}
          columns={columns}
          loading={loading}
          selectable
          selectedKeys={selectedKeys}
          onSelectionChange={(keys) => setSelectedKeys(keys)}
          emptyText="No collection records found."
          bulkActions={
            <Button
              variant="primary"
              size="xs"
              leftIcon={<Check className="w-3 h-3" />}
              onClick={handleSettleSelected}
              isLoading={isSettling}
            >
              Settle Selected ({selectedKeys.length})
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
      </section>

      {/* Settle With Agent Modal */}
      <Modal
        isOpen={isSettleModalOpen}
        onClose={() => setIsSettleModalOpen(false)}
        title="Settle Cash with Delivery Agent"
        description="Reconcile and close pending cash-on-delivery collections received from an agent."
        footer={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsSettleModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              isLoading={isSettling}
              disabled={!settleAgentId}
              leftIcon={<Check className="w-3.5 h-3.5" />}
              onClick={handleSettleAgentAll}
            >
              Reconcile & Settle
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <FormField label="Choose Agent to Settle" required>
            <Select
              value={settleAgentId}
              onChange={(e) => setSettleAgentId(e.target.value)}
              placeholder="-- Select field agent --"
              options={agents.map((a) => ({
                value: a.id,
                label: `${a.name} — Pending Cash: ₹${a.pendingCashAmount.toLocaleString()}`,
              }))}
            />
          </FormField>

          {settleAgentId && (
            <div className="animate-rise p-[14px] rounded-xl bg-[rgb(255_159_67/0.10)] border border-[rgb(255_159_67/0.28)] text-[12px] text-warn-ink leading-relaxed">
              Agent <strong className="text-ink">{selectedAgent?.name}</strong> currently has an
              outstanding cash balance of
              <strong className="block mt-1 font-head text-[22px] font-semibold text-ink tabular-nums">
                {inr(selectedAgent?.pendingCashAmount || 0)}
              </strong>
            </div>
          )}

          <FormField label="Cashier Desk / Settlement Remarks">
            <Input
              placeholder="e.g. Verified and counted at Indiranagar counter"
              value={settleNotes}
              onChange={(e) => setSettleNotes(e.target.value)}
            />
          </FormField>
        </div>
      </Modal>

      {/* Single Item Settle Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(collectionToSettle)}
        onCancel={() => setCollectionToSettle(null)}
        onConfirm={async () => {
          if (!collectionToSettle) return;
          await collectionService.settleCollections({
            collectionIds: [collectionToSettle.id],
            settledBy: 'Admin Krishnan',
          });
          toast.success(`Settled #${collectionToSettle.trackingNumber}!`);
          setCollectionToSettle(null);
          refreshAll();
        }}
        title="Settle Single Collection?"
        message={`Mark collection of ₹${collectionToSettle?.amount.toLocaleString()} for #${collectionToSettle?.trackingNumber} as Settled?`}
        confirmText="Confirm Settlement"
        variant="primary"
      />
    </div>
  );
};

export default Collections;
