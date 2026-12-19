import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BatteryLow,
  Crosshair,
  LocateFixed,
  MapPinOff,
  Package,
  Phone,
  RefreshCw,
  Scan,
  Search,
  UserRound,
  X,
} from 'lucide-react';
import LiveMap, { type MapMarker, type MapPath } from '../../components/map/LiveMap';
import { MAP_COLORS, inkOn } from '../../components/map/mapTheme';
import { locationService } from '../../services/locationService';
import {
  applyFleetLocation,
  applyFleetStatus,
  distanceMeters,
  formatAgo,
  formatSpeed,
  initialsOf,
  liveStateOf,
  routeDistanceKm,
} from '../../utils/geo';
import { cn } from '../../utils/cn';
import type { FleetAgent, FleetLocationEvent, FleetStatusEvent, GeoPoint, LiveState, RoutePoint } from '../../types/location';

type Filter = 'all' | 'live' | 'nosignal' | 'off';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'live', label: 'Live' },
  { id: 'nosignal', label: 'No signal' },
  { id: 'off', label: 'Off duty' },
];

const STATE_ORDER: Record<LiveState, number> = { live: 0, stale: 1, waiting: 2, off: 3 };
const REFRESH_MS = 60_000;
const TRAIL_MIN_STEP_M = 15;
const LOW_BATTERY_PCT = 20;

/** How a courier is drawn: colour on the map + status chip (design colours) */
type Kind = 'onDelivery' | 'available' | 'stale' | 'waiting' | 'off' | 'inactive';

const KIND: Record<Kind, { color: string; chip: string; label: string }> = {
  onDelivery: { color: MAP_COLORS.onDelivery, chip: 'bg-[rgb(200_240_90/0.12)] text-lime', label: 'On delivery' },
  available: { color: MAP_COLORS.available, chip: 'bg-[rgb(90_180_255/0.14)] text-info-ink', label: 'Available' },
  stale: { color: MAP_COLORS.stale, chip: 'bg-[rgb(255_159_67/0.15)] text-warn-ink', label: 'No signal' },
  waiting: { color: MAP_COLORS.off, chip: 'bg-[rgb(255_159_67/0.15)] text-warn-ink', label: 'No GPS yet' },
  off: { color: MAP_COLORS.off, chip: 'bg-[rgb(139_152_169/0.16)] text-ink-2', label: 'Off duty' },
  inactive: { color: MAP_COLORS.inactive, chip: 'bg-[rgb(74_85_102/0.3)] text-muted', label: 'Inactive' },
};

const isOnDelivery = (agent: FleetAgent) => agent.activeDeliveries.length > 0 || agent.status === 'On Delivery';

const kindOf = (agent: FleetAgent, state: LiveState): Kind => {
  if (state === 'live') return isOnDelivery(agent) ? 'onDelivery' : 'available';
  if (state === 'stale') return 'stale';
  if (state === 'waiting') return 'waiting';
  return agent.status === 'Inactive' ? 'inactive' : 'off';
};

const matchesFilter = (state: LiveState, filter: Filter) =>
  filter === 'all' ||
  (filter === 'live' && state === 'live') ||
  (filter === 'nosignal' && (state === 'stale' || state === 'waiting')) ||
  (filter === 'off' && state === 'off');

const stateLabel = (agent: FleetAgent, state: LiveState, now: number) => {
  switch (state) {
    case 'live':
      return isOnDelivery(agent) ? 'On delivery' : 'Available';
    case 'stale':
      return `No signal · ${formatAgo(agent.location?.recordedAt, now)}`;
    case 'waiting':
      return 'On duty · no GPS yet';
    default:
      return agent.status === 'Inactive' ? 'Inactive' : 'Off duty';
  }
};

const speedText = (speedMps: number | null | undefined) => {
  if (speedMps === null || speedMps === undefined) return '—';
  return speedMps < 0.5 ? 'Parked' : formatSpeed(speedMps) ?? '—';
};

const batteryColor = (pct: number) =>
  pct < LOW_BATTERY_PCT ? 'var(--color-danger-ink)' : pct < 50 ? 'var(--color-warn-ink)' : 'var(--color-lime)';

const jobText = (agent: FleetAgent) => {
  const [first, ...rest] = agent.activeDeliveries;
  if (!first) return 'No active job';
  return rest.length ? `${first.trackingNumber} +${rest.length}` : first.trackingNumber;
};

const clockTime = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

const Battery: React.FC<{ pct: number | null }> = ({ pct }) =>
  pct === null ? (
    <b className="text-ink font-semibold">—</b>
  ) : (
    <span className="flex items-center gap-1.5">
      <span className="flex-1 h-[5px] rounded-[3px] bg-slate-200 overflow-hidden">
        <span
          className="block h-full origin-left animate-grow-x"
          style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: batteryColor(pct) }}
        />
      </span>
      <b className="font-semibold" style={{ color: batteryColor(pct) }}>
        {pct}%
      </b>
    </span>
  );

export const LiveMapPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedId = searchParams.get('agent');

  const [agents, setAgents] = useState<FleetAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [refreshedAt, setRefreshedAt] = useState<number | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [follow, setFollow] = useState(false);
  const [trail, setTrail] = useState<RoutePoint[]>([]);
  const [trailLoading, setTrailLoading] = useState(false);
  const [fitKey, setFitKey] = useState(0);

  const selectedRef = useRef(selectedId);
  const reloadTimer = useRef<number | null>(null);
  useEffect(() => {
    selectedRef.current = selectedId;
  }, [selectedId]);

  const load = useCallback(async (fit = false) => {
    try {
      const data = await locationService.getFleet();
      setAgents(data);
      setLoadError(null);
      setRefreshedAt(Date.now());
      if (fit) setFitKey((k) => k + 1);
    } catch {
      setLoadError('Could not load agent locations.');
    } finally {
      setLoading(false);
    }
  }, []);

  // First load + safety refresh (sockets can miss events while reconnecting)
  useEffect(() => {
    void load(true);
    const t = window.setInterval(() => void load(), REFRESH_MS);
    return () => window.clearInterval(t);
  }, [load]);

  // "seen 12s ago" labels
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(t);
  }, []);

  // Live updates
  useEffect(() => {
    const scheduleReload = () => {
      if (reloadTimer.current) return;
      reloadTimer.current = window.setTimeout(() => {
        reloadTimer.current = null;
        void load();
      }, 1500);
    };

    const unsubscribe = locationService.subscribeFleet({
      onConnection: setConnected,
      onLocation: (evt: FleetLocationEvent) => {
        setAgents((prev) => {
          const i = prev.findIndex((a) => a.agentId === evt.agentId);
          if (i < 0) {
            scheduleReload(); // new agent or new team member
            return prev;
          }
          const next = prev.slice();
          next[i] = applyFleetLocation(prev[i], evt);
          return next;
        });
        if (evt.agentId === selectedRef.current) {
          setTrail((prev) => {
            const last = prev[prev.length - 1];
            if (last && distanceMeters(last, evt) < TRAIL_MIN_STEP_M) return prev;
            return [
              ...prev,
              {
                lat: evt.lat,
                lng: evt.lng,
                accuracyM: evt.accuracyM,
                heading: evt.heading,
                speedMps: evt.speedMps,
                recordedAt: evt.recordedAt,
                deliveryId: evt.deliveryId ?? null,
              },
            ];
          });
        }
        const t = Date.now();
        setNow(t);
        setRefreshedAt(t);
      },
      onStatus: (evt: FleetStatusEvent) => {
        setAgents((prev) => prev.map((a) => (a.agentId === evt.agentId ? applyFleetStatus(a, evt) : a)));
        if (evt.status === 'Inactive') scheduleReload();
      },
    });
    return () => {
      unsubscribe();
      if (reloadTimer.current) window.clearTimeout(reloadTimer.current);
    };
  }, [load]);

  // Route of the selected agent (last 12 hours)
  useEffect(() => {
    setTrail([]);
    if (!selectedId) return;
    let active = true;
    setTrailLoading(true);
    locationService
      .getAgentHistory(selectedId)
      .then((h) => active && setTrail(h.points))
      .catch(() => active && setTrail([]))
      .finally(() => active && setTrailLoading(false));
    return () => {
      active = false;
    };
  }, [selectedId]);

  const selected = useMemo(() => agents.find((a) => a.agentId === selectedId) || null, [agents, selectedId]);

  const select = useCallback(
    (id: string | null) => {
      const next = new URLSearchParams(searchParams);
      if (id) next.set('agent', id);
      else next.delete('agent');
      setSearchParams(next, { replace: true });
      if (!id) setFollow(false);
    },
    [searchParams, setSearchParams]
  );

  const withState = useMemo(
    () => agents.map((a) => ({ agent: a, state: liveStateOf(a, now) })),
    [agents, now]
  );

  const counts = useMemo(() => {
    const c = { all: withState.length, live: 0, nosignal: 0, off: 0, onDelivery: 0, available: 0, lowBattery: 0 };
    withState.forEach(({ agent, state }) => {
      if (state === 'live') {
        c.live++;
        if (isOnDelivery(agent)) c.onDelivery++;
        else c.available++;
      } else if (state === 'off') c.off++;
      else c.nosignal++;
      const pct = agent.location?.batteryPct;
      if (state !== 'off' && pct !== null && pct !== undefined && pct < LOW_BATTERY_PCT) c.lowBattery++;
    });
    return c;
  }, [withState]);

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return withState
      .filter(({ state }) => matchesFilter(state, filter))
      .filter(
        ({ agent }) =>
          !q ||
          agent.name.toLowerCase().includes(q) ||
          (agent.phone || '').includes(q) ||
          (agent.vehicleNumber || '').toLowerCase().includes(q) ||
          agent.activeDeliveries.some((d) => d.trackingNumber.toLowerCase().includes(q))
      )
      .sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state] || a.agent.name.localeCompare(b.agent.name));
  }, [withState, filter, search]);

  const markers: MapMarker[] = useMemo(
    () =>
      withState
        .filter(({ agent }) => agent.location)
        .map(({ agent, state }) => ({
          id: agent.agentId,
          position: { lat: agent.location!.lat, lng: agent.location!.lng },
          color: KIND[kindOf(agent, state)].color,
          // Small dot as in the design; the name shows in the hover / focus tooltip
          label: '',
          title: `${agent.name} · ${stateLabel(agent, state, now)}`,
          heading: state === 'live' ? agent.location!.heading : null,
          pulse: state === 'live',
          accuracyM: agent.location!.accuracyM,
        })),
    [withState, now]
  );

  const paths: MapPath[] = useMemo(() => {
    if (!selected || trail.length === 0) return [];
    const pts: GeoPoint[] = trail.map((p) => ({ lat: p.lat, lng: p.lng }));
    if (selected.location) pts.push({ lat: selected.location.lat, lng: selected.location.lng });
    return [{ id: 'trail', points: pts, color: MAP_COLORS.onDelivery }];
  }, [selected, trail]);

  const focusOn = (agent: FleetAgent) => {
    select(agent.agentId);
    if (agent.location) setFollow(true);
  };

  const onMap = markers.length;
  const selectedState = selected ? liveStateOf(selected, now) : null;
  const selectedKind = selected && selectedState ? KIND[kindOf(selected, selectedState)] : null;

  const summaryChips: { label: string; count: number; color: string }[] = [
    { label: 'On delivery', count: counts.onDelivery, color: MAP_COLORS.onDelivery },
    { label: 'Available', count: counts.available, color: MAP_COLORS.available },
    { label: 'No signal', count: counts.nosignal, color: MAP_COLORS.stale },
    { label: 'Off duty', count: counts.off, color: MAP_COLORS.off },
  ];

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-[1480px] min-h-full lg:h-full flex flex-col gap-5 px-4 py-5 sm:px-8 sm:pt-7 pb-8">
        {/* ── Header ───────────────────────────────────────────────── */}
        <header className="animate-rise flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1.5 min-w-0">
            <div
              className="flex items-center gap-2 text-[12px] text-muted"
              title={connected ? 'Receiving live updates' : 'Reconnecting; positions refresh every minute'}
            >
              <span
                className={cn('w-2 h-2 rounded-full shrink-0', connected ? 'bg-lime animate-blink' : 'bg-warn')}
                aria-hidden="true"
              />
              <span>
                {connected ? 'Live GPS' : 'Reconnecting'}
                {refreshedAt !== null && ` · refreshed ${clockTime(refreshedAt)}`}
              </span>
            </div>
            <h1 className="m-0 font-head text-[26px] sm:text-[32px] font-semibold tracking-[-0.03em] text-ink leading-tight">
              Fleet map
            </h1>
          </div>

          <ul aria-label="Fleet status" className="flex flex-wrap gap-2.5">
            {summaryChips.map((c) => (
              <li
                key={c.label}
                className="flex items-center gap-2 h-11 px-3.5 rounded-xl bg-surface border border-line text-[13px] text-ink-2"
              >
                <span className="w-2 h-2 rounded-full" style={{ background: c.color }} aria-hidden="true" />
                {c.label} <b className="text-ink font-semibold">{c.count}</b>
              </li>
            ))}
            {counts.lowBattery > 0 && (
              <li className="flex items-center gap-2 h-11 px-3.5 rounded-xl bg-[rgb(255_107_107/0.1)] border border-[rgb(255_107_107/0.35)] text-[13px] text-danger-ink">
                <BatteryLow className="w-4 h-4" aria-hidden="true" />
                Low battery <b className="font-semibold">{counts.lowBattery}</b>
              </li>
            )}
          </ul>
        </header>

        {/* ── Filters ──────────────────────────────────────────────── */}
        <div className="animate-rise [animation-delay:50ms] flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="Filter couriers" className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => {
              const on = filter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setFilter(f.id)}
                  className={cn(
                    'min-h-10 px-4 rounded-full border text-[13px] inline-flex items-center gap-2 cursor-pointer transition-colors outline-none focus-visible:ring-4 focus-visible:ring-brand-100',
                    on
                      ? 'bg-[rgb(200_240_90/0.1)] text-lime border-lime'
                      : 'bg-surface text-[#A3AFBF] border-slate-200 hover:text-ink hover:border-line-strong'
                  )}
                >
                  {f.label}
                  <span className="text-[11px] opacity-80">{counts[f.id]}</span>
                </button>
              );
            })}
          </div>

          <label className="relative block w-full sm:w-[300px]">
            <span className="sr-only">Search couriers</span>
            <Search className="w-4 h-4 text-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name, phone, vehicle or tracking no."
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 bg-surface text-[13px] text-ink placeholder:text-subtle outline-none transition-colors hover:border-line-strong focus:border-brand-300 focus:ring-4 focus:ring-brand-100"
            />
          </label>
        </div>

        {/* ── Map + couriers ───────────────────────────────────────── */}
        <div className="flex flex-col lg:flex-row gap-4 lg:flex-1 lg:min-h-[440px]">
          <section
            aria-label="Map"
            className="animate-rise [animation-delay:100ms] relative min-w-0 h-[56vh] min-h-[340px] lg:h-auto lg:min-h-0 lg:flex-1 rounded-[18px] overflow-hidden border border-line bg-[#0C1218]"
          >
            <LiveMap
              markers={markers}
              paths={paths}
              selectedId={selectedId}
              onMarkerClick={(id) => select(id === selectedId ? null : id)}
              follow={follow}
              fitKey={fitKey}
              ariaLabel="Live map of delivery agents"
            />

            {/* Top-left: what is on the map + zoom to everyone */}
            <div className="absolute left-4 top-4 z-[1000] flex flex-col items-start gap-2.5 pointer-events-none pr-16">
              <div className="[text-shadow:0_1px_10px_rgb(0_0_0/0.9)]">
                <div className="font-head text-[20px] sm:text-[22px] font-semibold text-ink leading-tight">
                  {onMap} {onMap === 1 ? 'courier' : 'couriers'} on the map
                </div>
                <div className="text-[12px] text-ink-2 mt-0.5">
                  {counts.live} live · {counts.onDelivery} on delivery
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFollow(false);
                  setFitKey((k) => k + 1);
                }}
                disabled={onMap === 0}
                className="pointer-events-auto h-10 px-3 inline-flex items-center gap-1.5 rounded-[10px] bg-surface border border-slate-200 text-[12px] font-semibold text-ink shadow-[0_10px_24px_-14px_rgb(0_0_0/0.9)] transition-colors hover:bg-hover hover:border-line-strong disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer outline-none focus-visible:ring-4 focus-visible:ring-brand-100"
              >
                <Scan className="w-4 h-4" /> Show all
              </button>
            </div>

            {/* Nobody to show */}
            {!loading && onMap === 0 && (
              <div className="absolute inset-0 z-[999] flex items-center justify-center p-6 pointer-events-none">
                <div className="animate-rise max-w-sm text-center bg-surface/95 backdrop-blur border border-line rounded-2xl shadow-[0_18px_40px_-20px_rgb(0_0_0/0.8)] px-5 py-4 pointer-events-auto">
                  <MapPinOff className="w-6 h-6 text-subtle mx-auto mb-2" />
                  <p className="text-[13px] font-semibold text-ink">No agent is sharing location right now</p>
                  <p className="text-[12px] text-muted mt-1">
                    Agents appear here when they switch to <strong className="text-ink-2">On duty</strong> in the app and
                    allow location.
                  </p>
                </div>
              </div>
            )}

            {/* Selected courier */}
            {selected && selectedState && selectedKind && (
              <div
                key={selected.agentId}
                className="animate-rise absolute z-[1000] left-3 right-3 bottom-3 sm:right-auto sm:w-[360px] bg-surface/95 backdrop-blur border border-line rounded-2xl shadow-[0_18px_40px_-20px_rgb(0_0_0/0.85)] overflow-hidden"
              >
                <div className="flex items-start gap-3 p-4 pb-3">
                  <span
                    className="w-10 h-10 rounded-full text-[13px] font-semibold flex items-center justify-center shrink-0"
                    style={{ background: selectedKind.color, color: inkOn(selectedKind.color) }}
                  >
                    {initialsOf(selected.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="m-0 text-[15px] font-semibold text-ink truncate leading-snug">{selected.name}</h2>
                      <button
                        type="button"
                        onClick={() => select(null)}
                        aria-label="Close"
                        className="w-9 h-9 -mr-1.5 -mt-1.5 rounded-lg text-muted hover:text-ink hover:bg-hover flex items-center justify-center shrink-0 cursor-pointer transition-colors outline-none focus-visible:ring-4 focus-visible:ring-brand-100"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-[12px] text-muted -mt-0.5">
                      {stateLabel(selected, selectedState, now)}
                      {selected.vehicleType ? ` · ${selected.vehicleType}` : ''}
                      {selected.vehicleNumber ? (
                        <>
                          {' '}
                          <span className="font-mono">{selected.vehicleNumber}</span>
                        </>
                      ) : null}
                    </p>
                  </div>
                </div>

                {selected.location ? (
                  <dl className="grid grid-cols-3 gap-2 px-4 pb-3 text-[12px]">
                    <div className="rounded-[10px] bg-panel px-2.5 py-2">
                      <dt className="text-[11px] text-muted">Updated</dt>
                      <dd className="font-semibold text-ink font-mono mt-0.5 truncate">
                        {formatAgo(selected.location.recordedAt, now)}
                      </dd>
                    </div>
                    <div className="rounded-[10px] bg-panel px-2.5 py-2">
                      <dt className="text-[11px] text-muted">Speed</dt>
                      <dd className="font-semibold text-ink mt-0.5 truncate">{speedText(selected.location.speedMps)}</dd>
                    </div>
                    <div className="rounded-[10px] bg-panel px-2.5 py-2">
                      <dt className="text-[11px] text-muted">Battery</dt>
                      <dd className="mt-0.5">
                        <Battery pct={selected.location.batteryPct} />
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <p className="px-4 pb-3 text-[12px] text-muted">
                    {selected.onDuty ? 'On duty, but no GPS fix received yet.' : 'Off duty: location is not shared.'}
                  </p>
                )}

                {selected.activeDeliveries.length > 0 && (
                  <ul className="px-4 py-2.5 space-y-1.5 max-h-28 overflow-y-auto border-t border-line">
                    {selected.activeDeliveries.map((d) => (
                      <li key={d.id} className="flex items-center gap-2 text-[12px] min-w-0">
                        <Package className="w-3.5 h-3.5 text-lime shrink-0" />
                        <Link
                          to={`/deliveries/${d.id}`}
                          className="font-mono font-medium text-lime hover:text-brand-800 hover:underline shrink-0"
                        >
                          {d.trackingNumber}
                        </Link>
                        <span className="text-muted truncate">
                          {d.status} · {d.customerName || d.deliveryAddress || ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="flex flex-wrap items-center gap-2 px-4 py-3 bg-panel border-t border-line">
                  {selected.location && (
                    <button
                      type="button"
                      onClick={() => setFollow((f) => !f)}
                      aria-pressed={follow}
                      className={cn(
                        'h-10 px-3 inline-flex items-center gap-1.5 rounded-[10px] border text-[12px] font-semibold cursor-pointer transition-colors outline-none focus-visible:ring-4 focus-visible:ring-brand-100',
                        follow
                          ? 'bg-lime text-on-brand border-lime'
                          : 'bg-surface text-ink border-slate-200 hover:bg-hover hover:border-line-strong'
                      )}
                    >
                      {follow ? <LocateFixed className="w-3.5 h-3.5" /> : <Crosshair className="w-3.5 h-3.5" />}
                      {follow ? 'Following' : 'Follow'}
                    </button>
                  )}
                  {selected.phone && (
                    <a
                      href={`tel:${selected.phone}`}
                      className="h-10 px-3 inline-flex items-center gap-1.5 rounded-[10px] border border-slate-200 bg-surface text-[12px] font-semibold text-ink transition-colors hover:bg-hover hover:border-line-strong hover:text-ink outline-none focus-visible:ring-4 focus-visible:ring-brand-100"
                    >
                      <Phone className="w-3.5 h-3.5" /> Call
                    </a>
                  )}
                  <Link
                    to={`/agents/${selected.agentId}`}
                    className="h-10 px-3 inline-flex items-center gap-1.5 rounded-[10px] border border-slate-200 bg-surface text-[12px] font-semibold text-ink transition-colors hover:bg-hover hover:border-line-strong hover:text-ink outline-none focus-visible:ring-4 focus-visible:ring-brand-100"
                  >
                    <UserRound className="w-3.5 h-3.5" /> Profile
                  </Link>
                  <span className="ml-auto text-[11px] text-muted text-right">
                    {trailLoading
                      ? 'Loading route…'
                      : trail.length > 1
                      ? `${routeDistanceKm(trail).toFixed(1)} km in 12 h`
                      : 'No route yet'}
                  </span>
                </div>
              </div>
            )}
          </section>

          {/* ── Courier list ─────────────────────────────────────── */}
          <section
            aria-label="Couriers"
            className="animate-rise [animation-delay:150ms] min-w-0 lg:w-[360px] xl:w-[400px] lg:shrink-0 lg:min-h-0 flex flex-col bg-surface border border-line rounded-[18px] lg:overflow-hidden"
          >
            <div className="flex items-baseline justify-between gap-3 px-[22px] pt-[18px] pb-3">
              <h2 className="m-0 font-head text-[18px] font-semibold text-ink">Couriers</h2>
              <span className="text-[12px] text-muted">Click to locate</span>
            </div>

            <div className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto px-[18px] pb-[18px]">
              {loading ? (
                <div className="space-y-2.5" aria-busy="true">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="h-[104px] rounded-xl bg-panel border border-line animate-pulse" />
                  ))}
                </div>
              ) : loadError ? (
                <div className="p-6 text-center text-[13px] text-muted space-y-3">
                  <p>{loadError}</p>
                  <button
                    type="button"
                    onClick={() => void load(true)}
                    className="inline-flex items-center gap-1.5 min-h-10 px-3 rounded-[10px] text-lime font-semibold hover:bg-hover cursor-pointer transition-colors"
                  >
                    <RefreshCw className="w-4 h-4" /> Try again
                  </button>
                </div>
              ) : agents.length === 0 ? (
                <div className="p-6 text-center text-[13px] text-muted">
                  No agents yet.{' '}
                  <Link to="/agents" className="text-lime font-semibold hover:underline">
                    Add agents
                  </Link>
                </div>
              ) : list.length === 0 ? (
                <p className="p-6 text-center text-[13px] text-muted">No agents match this filter.</p>
              ) : (
                <ul className="list-stagger flex flex-col gap-2.5">
                  {list.map(({ agent, state }) => {
                    const isSel = agent.agentId === selectedId;
                    const kind = KIND[kindOf(agent, state)];
                    const loc = agent.location;
                    return (
                      <li key={agent.agentId}>
                        <button
                          type="button"
                          onClick={() => (isSel ? select(null) : focusOn(agent))}
                          aria-pressed={isSel}
                          className={cn(
                            'w-full text-left p-3 rounded-xl border flex flex-col gap-2.5 text-ink cursor-pointer transition-colors outline-none focus-visible:ring-4 focus-visible:ring-brand-100',
                            isSel ? 'bg-[#16202B] border-lime' : 'bg-panel border-line hover:bg-raised'
                          )}
                        >
                          <span className="flex items-center gap-2.5 w-full min-w-0">
                            <span
                              className="w-[34px] h-[34px] rounded-full text-[12px] font-semibold flex items-center justify-center shrink-0"
                              style={{ background: kind.color, color: inkOn(kind.color) }}
                              aria-hidden="true"
                            >
                              {initialsOf(agent.name)}
                            </span>
                            <span className="flex-1 min-w-0 flex flex-col">
                              <span className="font-semibold text-[14px] truncate">{agent.name}</span>
                              <span className="text-[12px] text-muted truncate">
                                {agent.vehicleType || 'No vehicle'} · {jobText(agent)}
                              </span>
                            </span>
                            <span
                              className={cn('text-[11px] px-2 py-[3px] rounded-full whitespace-nowrap shrink-0', kind.chip)}
                            >
                              {kind.label}
                            </span>
                          </span>

                          {loc && state !== 'off' ? (
                            <span className="grid grid-cols-3 gap-2 w-full text-[12px] text-muted">
                              <span className="min-w-0">
                                Speed
                                <br />
                                <b className="text-ink font-semibold">{speedText(loc.speedMps)}</b>
                              </span>
                              <span className="min-w-0">
                                Last fix
                                <br />
                                <b className="text-ink font-semibold font-mono text-[11px]">
                                  {formatAgo(loc.recordedAt, now)}
                                </b>
                              </span>
                              <span className="min-w-0">
                                Battery
                                <br />
                                <Battery pct={loc.batteryPct} />
                              </span>
                            </span>
                          ) : (
                            <span className="text-[12px] text-muted">
                              {state === 'waiting'
                                ? 'On duty · waiting for the first GPS fix'
                                : 'Location is not shared while off duty'}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

export default LiveMapPage;
