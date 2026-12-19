import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { locationService } from '../../services/locationService';
import { applyFleetLocation, applyFleetStatus, formatAgo, liveStateOf } from '../../utils/geo';
import { cn } from '../../utils/cn';
import type { Agent, AgentStatus } from '../../types/agent';
import type { FleetAgent } from '../../types/location';
import { AGENT_STATUS_META, formatClock } from './dashboardData';

interface LiveFleetCardProps {
  /** Full roster (legend counts, and the layout when no GPS is available) */
  agents: Agent[];
  /** Bumped by the dashboard's refresh button */
  refreshKey: number;
  className?: string;
}

interface Pin {
  id: string;
  name: string;
  status: AgentStatus;
  x: number;
  y: number;
  live: boolean;
  detail: string;
  to: string;
  callout?: string;
}

const ALL = '__all__';
const STATUS_ORDER: AgentStatus[] = ['On Delivery', 'Active', 'Off Duty', 'Inactive'];

// Stylised slots (design layout) for couriers without a GPS fix
const SLOT_X = [19.8, 31.9, 46.8, 61.8, 76.7];
const SLOT_Y = [84, 72.2, 60.4, 48.7, 36.9, 25.1, 13.4];

const hubOf = (h: string | null | undefined) => (h && h.trim()) || 'No hub';
const inHub = (hub: string, h: string | null | undefined) => hub === ALL || hubOf(h) === hub;

/**
 * "Live fleet" card: a stylised map with real courier positions (projected from lat/lng) that
 * follow live socket updates. Without any GPS fix it lays the roster out by status instead.
 */
export const LiveFleetCard: React.FC<LiveFleetCardProps> = ({ agents, refreshKey, className }) => {
  const [fleet, setFleet] = useState<FleetAgent[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [hubChoice, setHubChoice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    locationService
      .getFleet()
      .then((data) => {
        if (!active) return;
        setFleet(data);
        setFailed(false);
        setNow(Date.now());
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [refreshKey]);

  // Live positions (the same shared fleet socket the Live Map uses)
  useEffect(
    () =>
      locationService.subscribeFleet({
        onLocation: (evt) => {
          setFleet((prev) =>
            prev ? prev.map((a) => (a.agentId === evt.agentId ? applyFleetLocation(a, evt) : a)) : prev
          );
          setNow(Date.now());
        },
        onStatus: (evt) =>
          setFleet((prev) => (prev ? prev.map((a) => (a.agentId === evt.agentId ? applyFleetStatus(a, evt) : a)) : prev)),
      }),
    []
  );

  const located = useMemo(
    () =>
      (fleet ?? []).flatMap((agent) => (agent.location ? [{ agent, loc: agent.location }] : [])),
    [fleet]
  );
  const useGps = located.length > 0;

  // Hub chips: from the located couriers when we have GPS, else from the roster
  const hubs = useMemo(() => {
    const counts = new Map<string, number>();
    const source = useGps ? located.map((l) => l.agent.hubLocation) : agents.map((a) => a.hubLocation);
    source.forEach((h) => counts.set(hubOf(h), (counts.get(hubOf(h)) ?? 0) + 1));
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  }, [useGps, located, agents]);

  const showChips = hubs.length > 1;
  const hub = showChips ? (hubChoice && (hubChoice === ALL || hubs.some(([h]) => h === hubChoice)) ? hubChoice : hubs[0][0]) : ALL;

  const pins: Pin[] = useMemo(() => {
    if (useGps) {
      const list = located.filter((l) => inHub(hub, l.agent.hubLocation));
      if (list.length === 0) return [];
      const lats = list.map((l) => l.loc.lat);
      const lngs = list.map((l) => l.loc.lng);
      const spanLat = Math.max(Math.max(...lats) - Math.min(...lats), 0.01);
      const spanLng = Math.max(Math.max(...lngs) - Math.min(...lngs), 0.01);
      const midLat = (Math.max(...lats) + Math.min(...lats)) / 2;
      const midLng = (Math.max(...lngs) + Math.min(...lngs)) / 2;
      let calloutUsed = false;
      return list.map(({ agent: a, loc }) => {
        const state = liveStateOf(a, now);
        const live = state === 'live';
        const status = AGENT_STATUS_META[a.status] ? a.status : 'Active';
        const job = a.activeDeliveries[0];
        const callout = !calloutUsed && live && job ? `${job.trackingNumber} · ${job.status}` : undefined;
        if (callout) calloutUsed = true;
        return {
          id: a.agentId,
          name: a.name,
          status,
          x: 10 + ((loc.lng - (midLng - spanLng / 2)) / spanLng) * 80,
          // Bottom band stays clear for the legend
          y: 16 + ((midLat + spanLat / 2 - loc.lat) / spanLat) * 52,
          live,
          detail: `${AGENT_STATUS_META[status].label} · ${live ? 'live' : `seen ${formatAgo(loc.recordedAt, now)}`}`,
          to: `/live-map?agent=${encodeURIComponent(a.agentId)}`,
          callout,
        };
      });
    }
    // Roster layout, busiest first
    return agents
      .filter((a) => inHub(hub, a.hubLocation))
      .sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status))
      .slice(0, SLOT_X.length * SLOT_Y.length)
      .map((a, i) => {
        const status = AGENT_STATUS_META[a.status] ? a.status : 'Active';
        return {
          id: a.id,
          name: a.name,
          status,
          x: SLOT_X[i % SLOT_X.length],
          y: SLOT_Y[(i * 3 + Math.floor(i / SLOT_X.length)) % SLOT_Y.length],
          live: false,
          detail: `${AGENT_STATUS_META[status].label} · no GPS`,
          to: `/agents/${a.id}`,
        };
      });
  }, [useGps, located, agents, hub, now]);

  const legend = useMemo(() => {
    const counts: Record<AgentStatus, number> = { 'On Delivery': 0, Active: 0, 'Off Duty': 0, Inactive: 0 };
    const source: { status: AgentStatus; hubLocation: string | null | undefined }[] =
      agents.length > 0 ? agents : (fleet ?? []);
    source.filter((a) => inHub(hub, a.hubLocation)).forEach((a) => {
      if (a.status in counts) counts[a.status] += 1;
    });
    return counts;
  }, [agents, fleet, hub]);

  const lastFix = useMemo(() => {
    let t = 0;
    located.forEach(({ loc }) => {
      const ms = Date.parse(loc.recordedAt);
      if (!Number.isNaN(ms) && ms > t) t = ms;
    });
    return t ? formatClock(new Date(t)) : null;
  }, [located]);

  const subtitle = useGps
    ? `${pins.length} courier${pins.length === 1 ? '' : 's'} on the map${lastFix ? ` · last GPS fix ${lastFix}` : ''}`
    : fleet === null && !failed
      ? 'Loading live positions…'
      : `No live GPS right now · ${pins.length} courier${pins.length === 1 ? '' : 's'} by status`;

  return (
    <div
      className={cn(
        'card-lift p-[22px] bg-surface border border-line rounded-2xl flex flex-col gap-[16px]',
        className
      )}
    >
      <div className="flex justify-between items-center gap-[12px] flex-wrap">
        <div className="min-w-0">
          <h2 className="m-0 font-head text-[18px] font-semibold text-ink">
            Live fleet{hub !== ALL ? ` · ${hub}` : ''}
          </h2>
          <div className="text-[12px] text-muted mt-[4px]">{subtitle}</div>
        </div>
        <div className="flex gap-[6px] flex-wrap items-center">
          {showChips &&
            [[ALL, hubs.reduce((s, [, n]) => s + n, 0)] as [string, number], ...hubs].map(([h, n]) => {
              const selected = h === hub;
              return (
                <button
                  key={h}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setHubChoice(h)}
                  className={cn(
                    'h-[32px] px-[12px] rounded-full border text-[12px] cursor-pointer transition-colors',
                    selected
                      ? 'border-lime bg-[rgb(200_240_90/0.1)] text-lime'
                      : 'border-slate-200 text-[#A3AFBF] hover:text-ink hover:border-line-strong'
                  )}
                >
                  {h === ALL ? 'All' : h} {n}
                </button>
              );
            })}
          <Link to="/live-map" className="text-[13px] font-medium text-lime hover:text-brand-800 ml-[4px]">
            Open map →
          </Link>
        </div>
      </div>

      <div className="relative flex-1 min-h-[330px] rounded-[14px] overflow-hidden bg-[#0C1218] border border-[#18212C]">
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="absolute inset-0 w-full h-full"
        >
          <path
            d="M0 20 H100 M0 40 H100 M0 60 H100 M0 80 H100 M20 0 V100 M40 0 V100 M60 0 V100 M80 0 V100"
            fill="none"
            stroke="#18222E"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
          <path d="M0 70 C25 60 40 75 60 50 S90 30 100 28" fill="none" stroke="#1E2B3A" strokeWidth={8} vectorEffect="non-scaling-stroke" />
          <path d="M30 0 C35 30 25 55 45 100" fill="none" stroke="#1E2B3A" strokeWidth={6} vectorEffect="non-scaling-stroke" />
          <path d="M0 35 C30 40 60 20 100 45" fill="none" stroke="#19242F" strokeWidth={5} vectorEffect="non-scaling-stroke" />
          <path d="M55 0 C60 40 80 60 75 100" fill="none" stroke="#19242F" strokeWidth={4} vectorEffect="non-scaling-stroke" />
        </svg>

        {pins.map((p, i) => {
          const color = AGENT_STATUS_META[p.status].color;
          // Labels near an edge open inwards instead of being clipped
          const edge = p.x < 30 ? 'left' : p.x > 70 ? 'right' : 'center';
          return (
            <React.Fragment key={p.id}>
              {p.callout && (
                <div
                  aria-hidden="true"
                  className="absolute pointer-events-none flex flex-col items-center transition-[left,top] duration-[1500ms] ease-linear"
                  style={{
                    left: `${p.x}%`,
                    top: `${p.y}%`,
                    transform: `translate(${edge === 'left' ? '-14px' : edge === 'right' ? 'calc(-100% + 14px)' : '-50%'}, calc(-100% - 10px))`,
                  }}
                >
                  <div className="animate-pop [animation-delay:700ms] px-[8px] py-[4px] rounded-[8px] bg-lime text-on-brand text-[11px] font-semibold whitespace-nowrap font-mono">
                    {p.callout}
                  </div>
                </div>
              )}
              <Link
                to={p.to}
                aria-label={`${p.name}, ${p.detail}`}
                className="group absolute w-[28px] h-[28px] -ml-[14px] -mt-[14px] rounded-full outline-none focus-visible:ring-2 focus-visible:ring-brand-300 transition-[left,top] duration-[1500ms] ease-linear"
                style={{ left: `${p.x}%`, top: `${p.y}%` }}
              >
                {p.live && (
                  <span
                    aria-hidden="true"
                    className="absolute left-[8px] top-[8px] w-[12px] h-[12px] rounded-full animate-ping-soft"
                    style={{ background: color, animationDelay: `${(i * 0.27) % 2}s` }}
                  />
                )}
                <span
                  aria-hidden="true"
                  className="absolute left-[7px] top-[7px] w-[14px] h-[14px] rounded-full border-[3px] border-[#0C1218] animate-pop"
                  style={{ background: color, animationDelay: `${200 + Math.min(i, 20) * 40}ms` }}
                />
                <span
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute bottom-[30px] z-10 px-[10px] py-[6px] rounded-[8px] bg-ink text-on-brand text-[12px] whitespace-nowrap text-left opacity-0 translate-y-[4px] transition-[opacity,translate] duration-200 group-hover:opacity-100 group-hover:translate-y-0 group-focus-visible:opacity-100 group-focus-visible:translate-y-0",
                    edge === "left" ? "left-0" : edge === "right" ? "right-0" : "left-1/2 -translate-x-1/2"
                  )}
                >
                  <b>{p.name}</b> · {p.detail}
                </span>
              </Link>
            </React.Fragment>
          );
        })}

        {pins.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center text-[13px] text-muted">
            {fleet === null && !failed && agents.length === 0 ? 'Loading couriers…' : 'No couriers to show here yet.'}
          </div>
        )}

        <ul
          aria-label="Couriers by status"
          className="absolute left-[12px] bottom-[12px] right-[12px] w-fit flex gap-x-[14px] gap-y-[4px] flex-wrap px-[12px] py-[8px] rounded-[10px] bg-[rgb(10_14_19/0.85)] text-[12px] text-ink-2"
        >
          {STATUS_ORDER.map((s) => (
            <li key={s} className="flex items-center gap-[6px]">
              <span className="w-[8px] h-[8px] rounded-full" style={{ background: AGENT_STATUS_META[s].color }} />
              {AGENT_STATUS_META[s].label} {legend[s]}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

export default LiveFleetCard;
