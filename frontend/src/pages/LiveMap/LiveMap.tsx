import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BatteryMedium,
  Crosshair,
  Gauge,
  LocateFixed,
  MapPinOff,
  Package,
  Phone,
  Radio,
  RefreshCw,
  Scan,
  Search,
  UserRound,
  WifiOff,
  X,
} from 'lucide-react';
import LiveMap, { type MapMarker, type MapPath } from '../../components/map/LiveMap';
import { locationService } from '../../services/locationService';
import {
  MARKER_COLORS,
  applyFleetLocation,
  applyFleetStatus,
  distanceMeters,
  formatAgo,
  formatSpeed,
  initialsOf,
  liveStateOf,
  markerColorFor,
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

const matchesFilter = (state: LiveState, filter: Filter) =>
  filter === 'all' ||
  (filter === 'live' && state === 'live') ||
  (filter === 'nosignal' && (state === 'stale' || state === 'waiting')) ||
  (filter === 'off' && state === 'off');

const stateLabel = (agent: FleetAgent, state: LiveState, now: number) => {
  switch (state) {
    case 'live':
      return agent.activeDeliveries.length > 0 || agent.status === 'On Delivery' ? 'On delivery' : 'Available';
    case 'stale':
      return `No signal · ${formatAgo(agent.location?.recordedAt, now)}`;
    case 'waiting':
      return 'On duty · no GPS yet';
    default:
      return 'Off duty';
  }
};

export const LiveMapPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedId = searchParams.get('agent');

  const [agents, setAgents] = useState<FleetAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [now, setNow] = useState(() => Date.now());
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
        setNow(Date.now());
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
    const c = { all: withState.length, live: 0, nosignal: 0, off: 0 };
    withState.forEach(({ state }) => {
      if (state === 'live') c.live++;
      else if (state === 'off') c.off++;
      else c.nosignal++;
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
          color: markerColorFor(agent, now),
          label: initialsOf(agent.name),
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
    return [{ id: 'trail', points: pts, color: MARKER_COLORS.onDelivery }];
  }, [selected, trail]);

  const focusOn = (agent: FleetAgent) => {
    select(agent.agentId);
    if (agent.location) setFollow(true);
  };

  const onMap = markers.length;
  const selectedState = selected ? liveStateOf(selected, now) : null;

  return (
    <div className="h-full flex flex-col md:flex-row min-h-0 bg-white">
      {/* ── Agent list ─────────────────────────────────────────────── */}
      <section
        aria-label="Agents"
        className="order-2 md:order-1 flex-1 md:flex-none md:w-[340px] lg:w-[360px] min-h-0 flex flex-col border-t md:border-t-0 md:border-r border-line"
      >
        <div className="px-4 pt-4 pb-3 border-b border-line space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="font-head font-bold text-[17px] text-ink leading-tight">Live map</h1>
              <p className="text-[12px] text-muted mt-0.5">
                {counts.live} live · {counts.nosignal} no signal · {counts.off} off duty
              </p>
            </div>
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold border',
                connected
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              )}
              title={connected ? 'Receiving live updates' : 'Reconnecting; positions refresh every minute'}
            >
              {connected ? <Radio className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              {connected ? 'Live' : 'Reconnecting'}
            </span>
          </div>

          <label className="relative block">
            <span className="sr-only">Search agents</span>
            <Search className="w-4 h-4 text-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name, phone, vehicle or tracking no."
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-line bg-white text-[13px] text-ink placeholder:text-subtle outline-none focus:border-brand-300 focus:ring-4 focus:ring-brand-100"
            />
          </label>

          <div role="tablist" aria-label="Filter agents" className="flex gap-1.5 overflow-x-auto -mx-1 px-1">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={cn(
                  'shrink-0 h-7 px-3 rounded-full text-[12px] font-semibold border transition-colors cursor-pointer',
                  filter === f.id
                    ? 'bg-brand-600 text-white border-brand-600'
                    : 'bg-white text-muted border-line hover:text-ink hover:border-line-strong'
                )}
              >
                {f.label} <span className={filter === f.id ? 'text-white/80' : 'text-subtle'}>{counts[f.id]}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="p-4 space-y-3" aria-busy="true">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-14 rounded-xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : loadError ? (
            <div className="p-6 text-center text-[13px] text-muted space-y-3">
              <p>{loadError}</p>
              <button
                type="button"
                onClick={() => void load(true)}
                className="inline-flex items-center gap-1.5 text-brand-700 font-semibold cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" /> Try again
              </button>
            </div>
          ) : agents.length === 0 ? (
            <div className="p-6 text-center text-[13px] text-muted">
              No agents yet.{' '}
              <Link to="/agents" className="text-brand-700 font-semibold">
                Add agents
              </Link>
            </div>
          ) : list.length === 0 ? (
            <p className="p-6 text-center text-[13px] text-muted">No agents match this filter.</p>
          ) : (
            <ul className="divide-y divide-line">
              {list.map(({ agent, state }) => {
                const isSel = agent.agentId === selectedId;
                const color = markerColorFor(agent, now);
                return (
                  <li key={agent.agentId}>
                    <button
                      type="button"
                      onClick={() => (isSel ? select(null) : focusOn(agent))}
                      aria-pressed={isSel}
                      className={cn(
                        'w-full text-left px-4 py-3 flex items-center gap-3 transition-colors cursor-pointer outline-none focus-visible:bg-brand-50',
                        isSel ? 'bg-brand-50' : 'hover:bg-canvas'
                      )}
                    >
                      <span
                        className="relative w-9 h-9 rounded-full text-white text-[12px] font-bold flex items-center justify-center shrink-0"
                        style={{ background: color }}
                      >
                        {initialsOf(agent.name)}
                        {state === 'live' && (
                          <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-white" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-semibold text-ink truncate">{agent.name}</span>
                          {agent.location && state !== 'off' && (
                            <span className="text-[11px] text-subtle shrink-0">
                              {formatAgo(agent.location.recordedAt, now)}
                            </span>
                          )}
                        </span>
                        <span className="flex items-center gap-1.5 text-[12px] text-muted mt-0.5 min-w-0">
                          <span className="truncate">{stateLabel(agent, state, now)}</span>
                          {agent.activeDeliveries.length > 0 && (
                            <span className="inline-flex items-center gap-0.5 shrink-0 text-brand-700">
                              · <Package className="w-3 h-3" /> {agent.activeDeliveries.length}
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* ── Map ────────────────────────────────────────────────────── */}
      <section aria-label="Map" className="order-1 md:order-2 relative h-[46vh] md:h-auto md:flex-1 min-h-0">
        <LiveMap
          markers={markers}
          paths={paths}
          selectedId={selectedId}
          onMarkerClick={(id) => select(id === selectedId ? null : id)}
          follow={follow}
          fitKey={fitKey}
          ariaLabel="Live map of delivery agents"
        />

        {/* Top-left tools */}
        <div className="absolute top-3 left-3 z-[1000] flex flex-wrap items-center gap-2 pr-16">
          <button
            type="button"
            onClick={() => {
              setFollow(false);
              setFitKey((k) => k + 1);
            }}
            disabled={onMap === 0}
            className="h-9 px-3 inline-flex items-center gap-1.5 rounded-xl bg-white border border-line shadow-sm text-[12px] font-semibold text-ink hover:border-line-strong disabled:opacity-50 cursor-pointer"
          >
            <Scan className="w-4 h-4" /> Show all
          </button>
          {/* Legend */}
          <div className="hidden sm:flex items-center gap-3 rounded-xl bg-white/95 border border-line shadow-sm px-3 py-2 text-[11px] text-muted">
            {[
              ['On delivery', MARKER_COLORS.onDelivery],
              ['Available', MARKER_COLORS.available],
              ['No signal', MARKER_COLORS.stale],
            ].map(([label, color]) => (
              <span key={label} className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: color }} />
                {label}
              </span>
            ))}
          </div>
        </div>

        {/* Nobody to show */}
        {!loading && onMap === 0 && (
          <div className="absolute inset-0 z-[999] flex items-center justify-center p-6 pointer-events-none">
            <div className="max-w-sm text-center bg-white/95 border border-line rounded-2xl shadow-md px-5 py-4 pointer-events-auto">
              <MapPinOff className="w-6 h-6 text-subtle mx-auto mb-2" />
              <p className="text-[13px] font-semibold text-ink">No agent is sharing location right now</p>
              <p className="text-[12px] text-muted mt-1">
                Agents appear here when they switch to <strong>On duty</strong> in the app and allow location.
              </p>
            </div>
          </div>
        )}

        {/* Selected agent */}
        {selected && selectedState && (
          <div className="absolute z-[1000] left-3 right-3 bottom-3 sm:right-auto sm:w-[340px] bg-white border border-line rounded-2xl shadow-lg overflow-hidden animate-pop-in">
            <div className="flex items-start gap-3 p-4">
              <span
                className="w-10 h-10 rounded-full text-white text-[13px] font-bold flex items-center justify-center shrink-0"
                style={{ background: markerColorFor(selected, now) }}
              >
                {initialsOf(selected.name)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[14px] font-bold text-ink truncate">{selected.name}</h2>
                  <button
                    type="button"
                    onClick={() => select(null)}
                    aria-label="Close"
                    className="w-7 h-7 -mr-1 -mt-1 rounded-lg text-muted hover:text-ink hover:bg-canvas flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-[12px] text-muted">
                  {stateLabel(selected, selectedState, now)}
                  {selected.vehicleType ? ` · ${selected.vehicleType}` : ''}
                  {selected.vehicleNumber ? ` ${selected.vehicleNumber}` : ''}
                </p>
              </div>
            </div>

            {selected.location ? (
              <dl className="grid grid-cols-3 border-y border-line text-center">
                <div className="py-2.5">
                  <dt className="text-[10px] uppercase tracking-wide text-subtle">Updated</dt>
                  <dd className="text-[12px] font-semibold text-ink">{formatAgo(selected.location.recordedAt, now)}</dd>
                </div>
                <div className="py-2.5 border-x border-line">
                  <dt className="text-[10px] uppercase tracking-wide text-subtle inline-flex items-center gap-1">
                    <Gauge className="w-3 h-3" /> Speed
                  </dt>
                  <dd className="text-[12px] font-semibold text-ink">{formatSpeed(selected.location.speedMps) ?? '—'}</dd>
                </div>
                <div className="py-2.5">
                  <dt className="text-[10px] uppercase tracking-wide text-subtle inline-flex items-center gap-1">
                    <BatteryMedium className="w-3 h-3" /> Battery
                  </dt>
                  <dd
                    className={cn(
                      'text-[12px] font-semibold',
                      (selected.location.batteryPct ?? 100) < 20 ? 'text-rose-600' : 'text-ink'
                    )}
                  >
                    {selected.location.batteryPct != null ? `${selected.location.batteryPct}%` : '—'}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="px-4 pb-3 text-[12px] text-muted">
                {selected.onDuty ? 'On duty, but no GPS fix received yet.' : 'Off duty: location is not shared.'}
              </p>
            )}

            {selected.activeDeliveries.length > 0 && (
              <ul className="px-4 py-2.5 space-y-1.5 max-h-28 overflow-y-auto border-b border-line">
                {selected.activeDeliveries.map((d) => (
                  <li key={d.id} className="flex items-center gap-2 text-[12px]">
                    <Package className="w-3.5 h-3.5 text-brand-600 shrink-0" />
                    <Link to={`/deliveries/${d.id}`} className="font-semibold text-brand-700 hover:underline shrink-0">
                      {d.trackingNumber}
                    </Link>
                    <span className="text-muted truncate">
                      {d.status} · {d.customerName || d.deliveryAddress || ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex items-center gap-2 px-4 py-3 bg-panel">
              {selected.location && (
                <button
                  type="button"
                  onClick={() => setFollow((f) => !f)}
                  aria-pressed={follow}
                  className={cn(
                    'h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg border text-[12px] font-semibold cursor-pointer',
                    follow ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-ink border-line hover:border-line-strong'
                  )}
                >
                  {follow ? <LocateFixed className="w-3.5 h-3.5" /> : <Crosshair className="w-3.5 h-3.5" />}
                  {follow ? 'Following' : 'Follow'}
                </button>
              )}
              {selected.phone && (
                <a
                  href={`tel:${selected.phone}`}
                  className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg border border-line bg-white text-[12px] font-semibold text-ink hover:border-line-strong"
                >
                  <Phone className="w-3.5 h-3.5" /> Call
                </a>
              )}
              <Link
                to={`/agents/${selected.agentId}`}
                className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg border border-line bg-white text-[12px] font-semibold text-ink hover:border-line-strong"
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
    </div>
  );
};

export default LiveMapPage;
