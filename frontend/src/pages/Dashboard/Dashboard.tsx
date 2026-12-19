import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { AlertTriangle, Plus, RefreshCw, Search, Sparkles, UserPlus } from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { deliveryService } from '../../services/deliveryService';
import { agentService } from '../../services/agentService';
import { useToast, Skeleton, StatusBadge } from '../../components/common';
import { useCollections } from '../../hooks/queries/useCollectionQueries';
import { useNotifications } from '../../hooks/queries/useNotificationQueries';
import { cn } from '../../utils/cn';
import type { Delivery } from '../../types/delivery';
import type { Agent } from '../../types/agent';
import type { PaymentMode } from '../../types/collection';
import { SegTabs } from './SegTabs';
import { LiveFleetCard } from './LiveFleetCard';
import {
  GROUP_META,
  PIPELINE,
  avatarColor,
  formatClock,
  formatDayMonth,
  formatInr,
  formatUpdated,
  groupOf,
  initials,
  localDayKey,
  parseWhen,
  type StatusGroup,
} from './dashboardData';

type ShipmentTab = 'all' | StatusGroup;

const SHIPMENT_TABS: { id: ShipmentTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'transit', label: 'In transit' },
  { id: 'pre', label: 'Pre-dispatch' },
  { id: 'exc', label: 'Exceptions' },
  { id: 'done', label: 'Delivered' },
];

const MODE_COLORS: Record<PaymentMode, string> = { Card: '#C8F05A', Cash: '#5AB4FF', UPI: '#FF9F43' };
const MODES: PaymentMode[] = ['Card', 'Cash', 'UPI'];
const DONUT_C = 339.3; // 2πr, r = 54

const CARD = 'card-lift bg-surface border border-line rounded-2xl';
const CARD_TITLE = 'm-0 font-head text-[18px] font-semibold text-ink';
const KPI_CARD = `${CARD} animate-rise p-[20px] flex flex-col gap-[12px] min-w-0`;
const KPI_VALUE = 'font-head text-[36px] font-semibold tracking-[-0.03em] leading-none text-ink tabular-nums';

const createdAt = (d: Delivery) => parseWhen(d.createdAt ?? d.date);
const updatedAt = (d: Delivery) => parseWhen(d.updatedAt ?? d.createdAt ?? d.date);

export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { isGuest, role } = useAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [statusFilter, setStatusFilter] = useState<ShipmentTab>('all');
  const [loadedAt, setLoadedAt] = useState(() => new Date());
  const [fleetRefreshKey, setFleetRefreshKey] = useState(0);
  const [search, setSearch] = useState('');

  const { data: collectionData, isLoading: collectionsLoading, refetch: refetchCollections } = useCollections({
    pageSize: 100,
  });
  // Shared polled feed (same request as the sidebar badge and the bell)
  const { data: notifData } = useNotifications();

  const loadDashboardData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [delRes, agRes] = await Promise.all([
        deliveryService.getDeliveries({ pageSize: 100 }),
        agentService.getAgents({ pageSize: 50 }),
      ]);

      setDeliveries(delRes.data || []);
      setAgents(agRes.data || []);
      setLoadedAt(new Date());
    } catch {
      setError('Failed to load dashboard data. Please try again.');
      toast.error('Failed to load dashboard data. Please refresh.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  const refreshAll = () => {
    void loadDashboardData();
    void refetchCollections();
    setFleetRefreshKey((k) => k + 1);
  };

  const initialLoading = loading && deliveries.length === 0 && agents.length === 0;

  // ── Delivery metrics ──
  const stats = useMemo(() => {
    const byStatus = new Map<string, number>();
    const byGroup: Record<StatusGroup, number> = { pre: 0, transit: 0, done: 0, exc: 0 };
    let orderValue = 0;
    let codValue = 0;
    deliveries.forEach((d) => {
      byStatus.set(d.status, (byStatus.get(d.status) ?? 0) + 1);
      byGroup[groupOf(d.status)] += 1;
      orderValue += Number(d.amount) || 0;
      codValue += Number(d.codAmount ?? 0) || 0;
    });

    // Shipments created per day, last 5 days (sparkline), today last
    const days = [4, 3, 2, 1, 0].map((offset) => {
      const day = new Date(loadedAt);
      day.setHours(0, 0, 0, 0);
      day.setDate(day.getDate() - offset);
      return day;
    });
    const perDay = days.map(() => 0);
    const keys = days.map(localDayKey);
    deliveries.forEach((d) => {
      const at = createdAt(d);
      if (!at) return;
      const i = keys.indexOf(localDayKey(at));
      if (i >= 0) perDay[i] += 1;
    });

    const outForDelivery = byStatus.get('Out for Delivery') ?? 0;
    const finished = byGroup.done + byGroup.exc;
    return {
      byStatus,
      byGroup,
      orderValue,
      codValue,
      days,
      perDay,
      today: perDay[4],
      yesterday: perDay[3],
      outForDelivery,
      assignedOrPicked: byGroup.transit - outForDelivery,
      successRate: finished > 0 ? Math.round((byGroup.done / finished) * 100) : 0,
      finished,
    };
  }, [deliveries, loadedAt]);

  const cashWithCouriers = useMemo(() => {
    const holders = agents.filter((a) => (a.pendingCashAmount || 0) > 0);
    return { amount: holders.reduce((s, a) => s + (a.pendingCashAmount || 0), 0), holders: holders.length };
  }, [agents]);

  // ── Collections (same data as the Collections page) ──
  const collections = useMemo(() => {
    const list = collectionData?.data ?? [];
    const byMode: Record<PaymentMode, number> = { Card: 0, Cash: 0, UPI: 0 };
    const byStatus = {
      Settled: { n: 0, amount: 0 },
      Collected: { n: 0, amount: 0 },
      Pending: { n: 0, amount: 0 },
    };
    let total = 0;
    list.forEach((c) => {
      const amount = Number(c.amount) || 0;
      total += amount;
      if (c.paymentMode in byMode) byMode[c.paymentMode] += amount;
      if (c.status in byStatus) {
        byStatus[c.status].n += 1;
        byStatus[c.status].amount += amount;
      }
    });

    const live = MODES.filter((m) => byMode[m] > 0);
    const gap = live.length > 1 ? 3 : 0;
    const usable = DONUT_C - gap * live.length;
    // Each segment starts where the previous one (plus a small gap) ended
    const lens = live.map((m) => (total > 0 ? (byMode[m] / total) * usable : 0));
    const segments = live.map((m, i) => ({
      mode: m,
      len: lens[i],
      offset: -lens.slice(0, i).reduce((s, l) => s + l + gap, 0),
    }));

    return {
      count: list.length,
      total,
      byMode,
      byStatus,
      segments,
      settledPct: total > 0 ? Math.round((byStatus.Settled.amount / total) * 100) : 0,
    };
  }, [collectionData]);

  // ── Top couriers ──
  const topCouriers = useMemo(() => {
    const rated = agents.filter((a) => (a.rating || 0) > 0);
    const avgRating = rated.length ? rated.reduce((s, a) => s + a.rating, 0) / rated.length : null;
    const list = [...agents]
      .sort((a, b) => (b.completedDeliveriesCount || 0) - (a.completedDeliveriesCount || 0))
      .slice(0, 5)
      .map((a) => {
        const done = a.completedDeliveriesCount || 0;
        const attempts = done + (a.failedDeliveriesCount || 0);
        return { agent: a, done, rate: attempts > 0 ? Math.round((done / attempts) * 1000) / 10 : null };
      });
    return { list, avgRating };
  }, [agents]);

  // ── Activity: latest status changes across the loaded deliveries ──
  const activity = useMemo(() => {
    const events: { key: string; d: Delivery; status: string; note?: string; at: Date }[] = [];
    deliveries.forEach((d) => {
      if (d.timeline && d.timeline.length > 0) {
        d.timeline.forEach((e, i) => {
          const at = parseWhen(e.timestamp);
          if (at) events.push({ key: `${d.id}-${i}`, d, status: e.status, note: e.note, at });
        });
      } else {
        const at = updatedAt(d);
        if (at) events.push({ key: `${d.id}-now`, d, status: d.status, at });
      }
    });
    return events.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 7);
  }, [deliveries]);

  // ── Shipments table ──
  const tabCounts = useMemo(
    () => ({ all: deliveries.length, ...stats.byGroup }) as Record<ShipmentTab, number>,
    [deliveries.length, stats.byGroup]
  );
  const filteredDeliveries = useMemo(
    () => (statusFilter === 'all' ? deliveries : deliveries.filter((d) => groupOf(d.status) === statusFilter)),
    [deliveries, statusFilter]
  );

  const liveLine = useMemo(() => {
    const d = loadedAt;
    const weekday = d.toLocaleDateString('en-GB', { weekday: 'short' });
    return `${weekday} ${d.getDate()} ${d.toLocaleDateString('en-GB', { month: 'short' })} ${d.getFullYear()}, ${formatClock(d)}`;
  }, [loadedAt]);

  const sparkMax = Math.max(...stats.perDay, 1);
  const pipeMax = Math.max(...PIPELINE.map((p) => stats.byStatus.get(p.status) ?? 0), 1);
  const unread = notifData?.unreadCount ?? 0;

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = search.trim();
    navigate(q ? `/deliveries?search=${encodeURIComponent(q)}` : '/deliveries');
  };

  const deltaPct =
    stats.yesterday > 0 ? Math.round(((stats.today - stats.yesterday) / stats.yesterday) * 100) : null;

  return (
    <div className="flex flex-col gap-[20px]">
      {/* ── Header ── */}
      <header className="flex flex-wrap items-end justify-between gap-[16px]">
        <div className="flex flex-col gap-[6px] min-w-0">
          <div className="flex items-center gap-[8px] flex-wrap text-[12px] text-muted">
            <span className="w-[8px] h-[8px] rounded-full bg-lime animate-blink" aria-hidden="true" />
            <span>Live · {liveLine}</span>
            {isGuest && (
              <span className="inline-flex items-center gap-[4px] rounded-full bg-[rgb(200_240_90/0.12)] text-lime px-[8px] py-[2px] text-[11px] font-medium">
                <Sparkles className="w-[12px] h-[12px]" />
                Guest demo
              </span>
            )}
          </div>
          <h1 className="m-0 font-head text-[32px] font-semibold tracking-[-0.03em] leading-tight text-ink">
            Operations overview
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-[10px]">
          <form role="search" onSubmit={onSearch} className="w-[280px] max-w-full">
            <label className="flex items-center gap-[8px] h-[44px] px-[14px] bg-surface border border-slate-200 rounded-[12px] text-muted focus-within:border-line-strong focus-within:ring-4 focus-within:ring-brand-100 transition-colors">
              <Search className="w-[16px] h-[16px] shrink-0" aria-hidden="true" />
              <span className="sr-only">Search deliveries</span>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tracking, customer, courier"
                className="flex-1 min-w-0 bg-transparent border-0 outline-none text-[14px] text-ink placeholder:text-muted"
              />
            </label>
          </form>
          <button
            type="button"
            onClick={refreshAll}
            title="Refresh dashboard data"
            className="h-[44px] px-[14px] inline-flex items-center gap-[8px] bg-surface border border-slate-200 rounded-[12px] text-ink text-[14px] hover:bg-hover hover:border-line-strong transition-colors cursor-pointer"
          >
            <RefreshCw className={cn('w-[16px] h-[16px]', loading && 'animate-spin')} aria-hidden="true" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/customers/add')}
            className="h-[44px] px-[14px] inline-flex items-center gap-[8px] bg-surface border border-slate-200 rounded-[12px] text-ink text-[14px] hover:bg-hover hover:border-line-strong transition-colors cursor-pointer"
          >
            <UserPlus className="w-[16px] h-[16px]" aria-hidden="true" />
            <span>Add customer</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/deliveries/new')}
            className="h-[44px] px-[18px] inline-flex items-center gap-[8px] bg-lime hover:bg-brand-800 rounded-[12px] text-on-brand text-[14px] font-semibold transition-colors cursor-pointer"
          >
            <Plus className="w-[16px] h-[16px]" strokeWidth={2.4} aria-hidden="true" />
            <span>New delivery</span>
          </button>
        </div>
      </header>

      {/* In-page Error Banner */}
      {error && (
        <div
          role="alert"
          className="px-[16px] py-[12px] bg-[rgb(255_107_107/0.1)] border border-[rgb(255_107_107/0.3)] rounded-[12px] flex items-center justify-between gap-[12px] text-danger-ink text-[13px]"
        >
          <div className="flex items-center gap-[8px]">
            <AlertTriangle className="w-[16px] h-[16px] shrink-0" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={refreshAll} className="font-semibold underline cursor-pointer min-h-[32px]">
            Retry
          </button>
        </div>
      )}

      {/* ── KPIs ── */}
      <section aria-label="Key metrics" className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-[16px]">
        <div className={KPI_CARD} style={{ animationDelay: '50ms' }}>
          <div className="text-[13px] text-muted">Shipments today</div>
          <div className="flex items-end justify-between gap-[8px]">
            {initialLoading ? <Skeleton className="h-[36px] w-[64px]" /> : <div className={KPI_VALUE}>{stats.today}</div>}
            <div className="flex items-end gap-[4px] h-[40px]" aria-hidden="true">
              {stats.perDay.map((v, i) => (
                <div
                  key={i}
                  title={`${formatDayMonth(stats.days[i])}: ${v}`}
                  className="w-[9px] rounded-[3px] animate-grow-y origin-bottom"
                  style={{
                    height: `${Math.max(4, Math.round((v / sparkMax) * 40))}px`,
                    background: i === 4 ? '#C8F05A' : '#2E3D4F',
                    animationDelay: `${300 + i * 80}ms`,
                  }}
                />
              ))}
            </div>
          </div>
          <div className="text-[12px] text-muted">
            {deltaPct !== null && (
              <span className={cn('font-semibold', deltaPct >= 0 ? 'text-lime' : 'text-warn-ink')}>
                {deltaPct >= 0 ? '+' : ''}
                {deltaPct}%{' '}
              </span>
            )}
            vs {stats.yesterday} on {formatDayMonth(stats.days[3])}
          </div>
        </div>

        <div className={KPI_CARD} style={{ animationDelay: '100ms' }}>
          <div className="text-[13px] text-muted">Delivery success</div>
          {initialLoading ? (
            <Skeleton className="h-[36px] w-[80px]" />
          ) : (
            <div className={KPI_VALUE}>
              {stats.successRate}
              <span className="text-[22px] text-muted">%</span>
            </div>
          )}
          <div
            className="h-[6px] rounded-[3px] bg-slate-200 flex overflow-hidden"
            role="img"
            aria-label={`${stats.byGroup.done} delivered, ${stats.byGroup.exc} exceptions`}
          >
            {stats.finished > 0 && (
              <>
                <div
                  className="bg-lime animate-grow-x origin-left [animation-delay:300ms]"
                  style={{ width: `${(stats.byGroup.done / stats.finished) * 100}%` }}
                />
                <div
                  className="bg-warn animate-grow-x origin-left [animation-delay:500ms]"
                  style={{ width: `${(stats.byGroup.exc / stats.finished) * 100}%` }}
                />
              </>
            )}
          </div>
          <div className="text-[12px] text-muted">
            {stats.byGroup.done} delivered · {stats.byGroup.exc} exception{stats.byGroup.exc === 1 ? '' : 's'}
          </div>
        </div>

        <div className={KPI_CARD} style={{ animationDelay: '150ms' }}>
          <div className="text-[13px] text-muted">In transit</div>
          {initialLoading ? <Skeleton className="h-[36px] w-[48px]" /> : <div className={KPI_VALUE}>{stats.byGroup.transit}</div>}
          <div className="flex gap-[6px] flex-wrap text-[12px]">
            <span className="px-[8px] py-[3px] rounded-full bg-[rgb(90_180_255/0.14)] text-info-ink animate-pop [animation-delay:400ms]">
              {stats.outForDelivery} out for delivery
            </span>
            <span className="px-[8px] py-[3px] rounded-full bg-[rgb(167_139_250/0.16)] text-violet-ink animate-pop [animation-delay:500ms]">
              {stats.assignedOrPicked} assigned / picked
            </span>
          </div>
        </div>

        <div className={KPI_CARD} style={{ animationDelay: '200ms' }}>
          <div className="text-[13px] text-muted">Order value</div>
          {initialLoading ? (
            <Skeleton className="h-[36px] w-[120px]" />
          ) : (
            <div className={cn(KPI_VALUE, 'truncate')}>{formatInr(stats.orderValue)}</div>
          )}
          <div className="text-[12px] text-muted">
            <span className="text-ink font-semibold">{formatInr(stats.codValue)}</span> cash on delivery
            {stats.orderValue > 0 && ` · ${Math.round((stats.codValue / stats.orderValue) * 100)}%`}
          </div>
        </div>

        <div className={KPI_CARD} style={{ animationDelay: '250ms' }}>
          <div className="text-[13px] text-muted">Cash with couriers</div>
          {initialLoading ? (
            <Skeleton className="h-[36px] w-[120px]" />
          ) : (
            <div className={cn(KPI_VALUE, 'text-warn-ink truncate')}>{formatInr(cashWithCouriers.amount)}</div>
          )}
          <div className="text-[12px] text-muted">
            {cashWithCouriers.holders > 0
              ? `Held by ${cashWithCouriers.holders} courier${cashWithCouriers.holders === 1 ? '' : 's'}`
              : 'No cash held right now'}
            {role === 'Admin' && cashWithCouriers.holders > 0 && (
              <>
                {' · '}
                <Link to="/collections" className="text-lime hover:text-brand-800">
                  settle
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      {/* ── Pipeline + Collections ── */}
      <section className="flex flex-wrap gap-[16px]">
        <div
          className={cn(CARD, 'animate-rise [animation-delay:300ms] flex-[7_1_520px] min-w-0 p-[22px] flex flex-col gap-[18px]')}
        >
          <div className="flex justify-between items-baseline gap-[12px] flex-wrap">
            <div>
              <h2 className={CARD_TITLE}>Delivery pipeline</h2>
              <div className="text-[12px] text-muted mt-[4px]">
                {deliveries.length} shipment{deliveries.length === 1 ? '' : 's'} across all {PIPELINE.length} courier
                statuses
              </div>
            </div>
            <Link to="/deliveries" className="text-[13px] font-medium text-lime hover:text-brand-800">
              View board →
            </Link>
          </div>
          <div className="overflow-x-auto">
            <div className="min-w-[560px] flex flex-col gap-[10px]">
              <div className="grid grid-cols-10 gap-[8px] text-[11px] uppercase tracking-[0.08em]">
                {(['pre', 'transit', 'done', 'exc'] as StatusGroup[]).map((g) => (
                  <div
                    key={g}
                    className={cn('pb-[6px] border-b-2', GROUP_META[g].text)}
                    style={{
                      gridColumn: `span ${PIPELINE.filter((p) => p.group === g).length}`,
                      borderColor: GROUP_META[g].bar,
                    }}
                  >
                    {GROUP_META[g].label} · {stats.byGroup[g]}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-10 gap-[8px] items-end h-[180px]">
                {PIPELINE.map((p, i) => {
                  const n = stats.byStatus.get(p.status) ?? 0;
                  return (
                    <Link
                      key={p.status}
                      to={`/deliveries?status=${encodeURIComponent(p.status)}`}
                      aria-label={`${p.label}: ${n} shipment${n === 1 ? '' : 's'}. Open in deliveries`}
                      className="group flex flex-col items-stretch gap-[6px] rounded-[8px] outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
                    >
                      <div className="font-head text-[18px] font-semibold text-center text-ink tabular-nums">{n}</div>
                      <div
                        className="rounded-[8px_8px_4px_4px] animate-grow-y origin-bottom transition-[filter] duration-200 group-hover:brightness-125"
                        style={{
                          height: `${n > 0 ? Math.max(6, Math.round((n / pipeMax) * 130)) : 3}px`,
                          background: GROUP_META[p.group].bar,
                          opacity: n > 0 ? 1 : 0.35,
                          animationDelay: `${400 + i * 60}ms`,
                        }}
                      />
                    </Link>
                  );
                })}
              </div>
              <div className="grid grid-cols-10 gap-[8px] text-[11px] leading-[1.3] text-muted text-center" aria-hidden="true">
                {PIPELINE.map((p) => (
                  <div key={p.status}>{p.label}</div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div
          className={cn(CARD, 'animate-rise [animation-delay:350ms] flex-[5_1_380px] min-w-0 p-[22px] flex flex-col gap-[18px]')}
        >
          <div className="flex justify-between items-baseline gap-[12px]">
            <div>
              <h2 className={CARD_TITLE}>Collections</h2>
              <div className="text-[12px] text-muted mt-[4px]">
                {collectionsLoading
                  ? 'Loading…'
                  : `${collections.count} record${collections.count === 1 ? '' : 's'} · ${formatInr(collections.total)} total`}
              </div>
            </div>
            {role === 'Admin' && (
              <Link to="/collections" className="text-[13px] font-medium text-lime hover:text-brand-800">
                Settle →
              </Link>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-[24px]">
            <div className="relative w-[148px] h-[148px] flex-none">
              <svg
                width="148"
                height="148"
                viewBox="0 0 140 140"
                role="img"
                aria-label={`Payment mode split: ${MODES.map(
                  (m) => `${m} ${collections.total > 0 ? Math.round((collections.byMode[m] / collections.total) * 100) : 0}%`
                ).join(', ')}`}
                className="-rotate-90"
              >
                <circle cx="70" cy="70" r="54" fill="none" stroke="#1A2430" strokeWidth="16" />
                {collections.segments.map((s, i) => (
                  <circle
                    key={s.mode}
                    cx="70"
                    cy="70"
                    r="54"
                    fill="none"
                    stroke={MODE_COLORS[s.mode]}
                    strokeWidth="16"
                    strokeDasharray={`${s.len.toFixed(1)} ${DONUT_C}`}
                    strokeDashoffset={s.offset.toFixed(1)}
                    className="animate-seg"
                    style={{ animationDelay: `${400 + i * 200}ms` }}
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <div className="font-head text-[22px] font-semibold text-ink tabular-nums">{collections.settledPct}%</div>
                <div className="text-[11px] text-muted">settled</div>
              </div>
            </div>
            <ul className="flex-[1_1_160px] flex flex-col gap-[12px]">
              {MODES.map((m) => (
                <li key={m} className="flex items-center gap-[10px]">
                  <span className="w-[10px] h-[10px] rounded-[3px]" style={{ background: MODE_COLORS[m] }} />
                  <span className="flex-1 text-ink-2">{m}</span>
                  <span className="font-semibold text-ink tabular-nums">{formatInr(collections.byMode[m])}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="grid grid-cols-3 gap-[10px]">
            {(
              [
                ['Settled', 'text-lime'],
                ['Collected', 'text-info-ink'],
                ['Pending', 'text-warn-ink'],
              ] as const
            ).map(([k, color]) => (
              <div key={k} className="p-[12px] rounded-[12px] bg-panel border border-line min-w-0">
                <div className="text-[12px] text-muted">
                  {k} · {collections.byStatus[k].n}
                </div>
                <div className={cn('font-head text-[17px] font-semibold mt-[4px] truncate tabular-nums', color)}>
                  {formatInr(collections.byStatus[k].amount)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Fleet, couriers, activity ── */}
      <section className="flex flex-wrap gap-[16px]">
        <LiveFleetCard
          agents={agents}
          refreshKey={fleetRefreshKey}
          className="animate-rise [animation-delay:400ms] flex-[6_1_380px] min-w-0"
        />

        <div
          className={cn(CARD, 'animate-rise [animation-delay:450ms] flex-[3_1_240px] min-w-0 p-[22px] flex flex-col gap-[14px]')}
        >
          <div className="flex justify-between items-baseline gap-[8px]">
            <div>
              <h2 className={CARD_TITLE}>Top couriers</h2>
              <div className="text-[12px] text-muted mt-[4px]">
                Lifetime deliveries
                {topCouriers.avgRating !== null && ` · fleet avg ★ ${topCouriers.avgRating.toFixed(2)}`}
              </div>
            </div>
            <Link to="/agents" className="text-[13px] font-medium text-lime hover:text-brand-800 shrink-0">
              All →
            </Link>
          </div>
          {topCouriers.list.length > 0 ? (
            <ul className="flex flex-col">
              {topCouriers.list.map(({ agent: a, done, rate }, i) => (
                <li key={a.id} className="flex flex-col gap-[8px] py-[10px] border-t border-[#1A2330]">
                  <div className="flex items-center gap-[10px]">
                    <span
                      aria-hidden="true"
                      className="w-[34px] h-[34px] rounded-full text-on-brand text-[12px] font-semibold flex items-center justify-center flex-none"
                      style={{ background: avatarColor(a.id) }}
                    >
                      {initials(a.name)}
                    </span>
                    <div className="flex-1 min-w-0">
                      <Link
                        to={`/agents/${a.id}`}
                        className="block font-semibold text-ink truncate hover:text-lime transition-colors"
                      >
                        {a.name}
                      </Link>
                      <div className="text-[12px] text-muted truncate">
                        {a.hubLocation || a.vehicleType}
                        {a.rating > 0 && ` · ★ ${a.rating}`}
                      </div>
                    </div>
                    <div className="font-head font-semibold text-[16px] text-ink tabular-nums">{done}</div>
                  </div>
                  <div className="flex items-center gap-[8px]">
                    <div className="flex-1 h-[4px] rounded-[2px] bg-slate-200 overflow-hidden">
                      {rate !== null && (
                        <div
                          className="h-full bg-lime animate-grow-x origin-left"
                          style={{ width: `${rate}%`, animationDelay: `${600 + i * 100}ms` }}
                        />
                      )}
                    </div>
                    <span className="text-[11px] text-muted w-[40px] text-right tabular-nums">
                      {rate !== null ? `${rate}%` : '—'}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="py-[24px] text-center text-[13px] text-muted">
              {initialLoading ? 'Loading couriers…' : 'No field agents found.'}
            </div>
          )}
        </div>

        <div
          className={cn(CARD, 'animate-rise [animation-delay:500ms] flex-[3_1_240px] min-w-0 p-[22px] flex flex-col gap-[14px]')}
        >
          <div className="flex justify-between items-baseline gap-[8px]">
            <h2 className={CARD_TITLE}>Activity</h2>
            {unread > 0 ? (
              <Link to="/notifications" className="text-[12px] text-lime hover:text-brand-800">
                {unread} unread
              </Link>
            ) : (
              <span className="text-[12px] text-muted">Latest updates</span>
            )}
          </div>
          {activity.length > 0 ? (
            <ul className="list-stagger flex flex-col">
              {activity.map((e) => {
                const g = groupOf(e.status);
                const color = e.status === 'Failed' ? '#FF6B6B' : g === 'pre' ? '#8B98A9' : GROUP_META[g].bar;
                const ring = e.status === 'Failed' ? 'rgb(255 107 107 / 0.14)' : GROUP_META[g].ring;
                const sameDay = localDayKey(e.at) === localDayKey(loadedAt);
                return (
                  <li key={e.key} className="flex gap-[12px] py-[10px]">
                    <span
                      aria-hidden="true"
                      className="w-[10px] h-[10px] rounded-full mt-[4px] flex-none"
                      style={{ background: color, boxShadow: `0 0 0 4px ${ring}` }}
                    />
                    <div className="flex-1 min-w-0">
                      <Link
                        to={`/deliveries/${e.d.id}`}
                        className="block text-[13px] font-medium text-ink truncate hover:text-lime transition-colors"
                      >
                        {e.status} · <span className="font-mono text-[12px]">{e.d.trackingNumber}</span>
                      </Link>
                      <div className="text-[12px] text-muted mt-[2px] leading-[1.4] line-clamp-2">
                        {e.d.customerName}
                        {e.note ? ` — ${e.note}` : e.d.city ? `, ${e.d.city}` : ''}
                      </div>
                    </div>
                    <time
                      dateTime={e.at.toISOString()}
                      className="text-[11px] text-muted font-mono whitespace-nowrap"
                    >
                      {sameDay ? formatClock(e.at) : formatDayMonth(e.at)}
                    </time>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="py-[24px] text-center text-[13px] text-muted">
              {initialLoading ? 'Loading activity…' : 'No delivery updates yet.'}
            </div>
          )}
        </div>
      </section>

      {/* ── Shipments ── */}
      <section className="bg-surface border border-line rounded-2xl p-[22px] flex flex-col gap-[16px]">
        <div className="flex justify-between items-center gap-[12px] flex-wrap">
          <div>
            <h2 className={CARD_TITLE}>Shipments</h2>
            <div className="text-[12px] text-muted mt-[4px]">
              Showing {filteredDeliveries.length} of {deliveries.length} latest ·{' '}
              <Link to="/deliveries" className="text-lime hover:text-brand-800">
                all deliveries
              </Link>
            </div>
          </div>
          <SegTabs
            aria-label="Filter shipments"
            controls="dashboard-shipments"
            value={statusFilter}
            onChange={setStatusFilter}
            items={SHIPMENT_TABS.map((t) => ({ ...t, count: tabCounts[t.id] }))}
          />
        </div>

        <div
          id="dashboard-shipments"
          role="tabpanel"
          className="max-h-[560px] overflow-auto rounded-[12px] border border-line"
        >
          <table className="w-full min-w-[820px] border-separate border-spacing-0 text-[13px] text-left">
            <thead>
              <tr>
                {[
                  ['Shipment', 'w-[22%]'],
                  ['Customer', 'w-[24%]'],
                  ['Courier', 'w-[20%]'],
                  ['Status', 'w-[14%]'],
                  ['COD', 'w-[10%] text-right'],
                  ['Updated', 'w-[10%] text-right'],
                ].map(([label, cls]) => (
                  <th
                    key={label}
                    scope="col"
                    className={cn(
                      'sticky top-0 z-[1] px-[16px] py-[12px] bg-panel text-muted font-medium text-[12px] border-b border-line',
                      cls
                    )}
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="list-stagger">
              {initialLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 6 }).map((__, j) => (
                      <td key={j} className="px-[16px] py-[14px] border-b border-[#18212C]">
                        <Skeleton className="h-[12px] w-3/4" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : filteredDeliveries.length > 0 ? (
                filteredDeliveries.map((d) => {
                  const cod = Number(d.codAmount ?? d.amount ?? 0) || 0;
                  const upd = updatedAt(d);
                  return (
                    <tr key={d.id} className="transition-colors duration-200 hover:bg-raised [&:last-child>td]:border-b-0">
                      <td className="px-[16px] py-[12px] border-b border-[#18212C]">
                        <div className="flex flex-col gap-[2px] min-w-0">
                          <Link
                            to={`/deliveries/${d.id}`}
                            className="font-mono text-[12px] text-lime underline underline-offset-2 hover:text-brand-800 w-fit"
                          >
                            {d.trackingNumber || `DLV-${d.id.slice(-4)}`}
                          </Link>
                          <span className="text-muted text-[12px] truncate">{d.itemDescription || d.packageType}</span>
                        </div>
                      </td>
                      <td className="px-[16px] py-[12px] border-b border-[#18212C]">
                        <div className="flex flex-col gap-[2px] min-w-0">
                          <span className="font-medium text-ink truncate">{d.customerName}</span>
                          <span className="text-muted text-[12px] truncate max-w-[260px]">
                            {d.city || d.deliveryAddress}
                          </span>
                        </div>
                      </td>
                      <td className="px-[16px] py-[12px] border-b border-[#18212C]">
                        <div className="flex items-center gap-[8px] min-w-0">
                          <span
                            aria-hidden="true"
                            className={cn(
                              'w-[26px] h-[26px] rounded-full flex-none flex items-center justify-center text-[10px] font-semibold',
                              d.agentName ? 'text-on-brand' : 'bg-slate-200 text-muted'
                            )}
                            style={d.agentName ? { background: avatarColor(d.agentId || d.agentName) } : undefined}
                          >
                            {d.agentName ? initials(d.agentName) : '—'}
                          </span>
                          {d.agentName ? (
                            <span className="text-ink truncate">{d.agentName}</span>
                          ) : (
                            <span className="text-muted italic">Unassigned</span>
                          )}
                        </div>
                      </td>
                      <td className="px-[16px] py-[12px] border-b border-[#18212C]">
                        <StatusBadge status={d.status} />
                      </td>
                      <td
                        className={cn(
                          'px-[16px] py-[12px] border-b border-[#18212C] text-right tabular-nums',
                          cod > 0 ? 'text-ink font-medium' : 'text-muted'
                        )}
                      >
                        {cod > 0 ? formatInr(cod) : 'Prepaid'}
                      </td>
                      <td className="px-[16px] py-[12px] border-b border-[#18212C] text-right text-muted text-[12px] font-mono whitespace-nowrap">
                        {upd ? formatUpdated(upd, loadedAt) : '—'}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="px-[16px] py-[40px] text-center text-muted">
                    No shipments in this view. Pick another tab.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

export default Dashboard;
