import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPinned, MapPinOff, Route } from 'lucide-react';
import LiveMap, { type MapMarker, type MapPath } from '../map/LiveMap';
import { MAP_COLORS, toMapColor } from '../map/mapTheme';
import { Card } from '../common';
import { useAgentLiveLocation } from '../../hooks/useAgentLiveLocation';
import { locationService } from '../../services/locationService';
import {
  distanceMeters,
  formatAgo,
  formatSpeed,
  initialsOf,
  liveStateOf,
  markerColorFor,
  routeDistanceKm,
} from '../../utils/geo';
import { cn } from '../../utils/cn';
import type { GeoPoint } from '../../types/location';

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

/** Agent profile: where they are now and the route they drove today. */
export const AgentLocationCard: React.FC<{ agentId: string }> = ({ agentId }) => {
  const { agent, loading, connected, now } = useAgentLiveLocation(agentId);
  const [route, setRoute] = useState<GeoPoint[]>([]);
  const [routeLoading, setRouteLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setRouteLoading(true);
    locationService
      .getAgentHistory(agentId, startOfToday(), new Date())
      .then((h) => active && setRoute(h.points.map((p) => ({ lat: p.lat, lng: p.lng }))))
      .catch(() => active && setRoute([]))
      .finally(() => active && setRouteLoading(false));
    return () => {
      active = false;
    };
  }, [agentId]);

  // Extend today's line as new fixes arrive
  const location = agent?.location || null;
  useEffect(() => {
    if (!location) return;
    setRoute((prev) => {
      const last = prev[prev.length - 1];
      if (last && distanceMeters(last, location) < 15) return prev;
      return [...prev, { lat: location.lat, lng: location.lng }];
    });
  }, [location]);

  const state = agent ? liveStateOf(agent, now) : null;

  const markers: MapMarker[] = useMemo(
    () =>
      agent && location
        ? [
            {
              id: agent.agentId,
              position: { lat: location.lat, lng: location.lng },
              color: toMapColor(markerColorFor(agent, now)),
              label: initialsOf(agent.name),
              title: agent.name,
              heading: state === 'live' ? location.heading : null,
              pulse: state === 'live',
            },
          ]
        : [],
    [agent, location, state, now]
  );

  const paths: MapPath[] = useMemo(
    () => (route.length > 1 ? [{ id: 'today', points: route, color: MAP_COLORS.onDelivery }] : []),
    [route]
  );

  const hasAnything = markers.length > 0 || paths.length > 0;
  const km = routeDistanceKm(route);

  const subtitle = (() => {
    if (loading) return 'Loading…';
    if (!agent) return 'Location not available';
    if (!agent.onDuty) return 'Off duty: location is not shared';
    if (!location) return 'On duty, no GPS fix yet';
    return `${state === 'live' ? 'Live' : 'No signal'} · updated ${formatAgo(location.recordedAt, now)}`;
  })();

  const battery = location?.batteryPct ?? null;

  return (
    <Card
      title={
        <span className="inline-flex items-center gap-2">
          Live location
          {state === 'live' && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium font-sans tracking-normal text-lime bg-[rgb(200_240_90/0.12)] px-2 py-0.5 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-lime animate-blink" aria-hidden="true" />
              {connected ? 'Live' : 'Live (reconnecting)'}
            </span>
          )}
        </span>
      }
      subtitle={subtitle}
      action={
        <Link
          to={`/live-map?agent=${agentId}`}
          className="inline-flex items-center gap-1.5 min-h-10 px-3 rounded-[10px] border border-slate-200 bg-surface text-[12px] font-semibold text-ink transition-colors hover:bg-hover hover:border-line-strong hover:text-ink outline-none focus-visible:ring-4 focus-visible:ring-brand-100"
        >
          <MapPinned className="w-3.5 h-3.5 text-lime" /> Open live map
        </Link>
      }
      bodyClassName="px-5 pt-3 pb-0"
    >
      <div className="relative h-72 rounded-xl overflow-hidden border border-line bg-[#0C1218]">
        {hasAnything ? (
          <LiveMap
            markers={markers}
            paths={paths}
            selectedId={agent?.agentId}
            fitKey={routeLoading ? undefined : `${agentId}-${paths.length}`}
            scrollWheelZoom={false}
            ariaLabel={`Map of ${agent?.name || 'agent'}'s location and route today`}
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center px-6">
            <MapPinOff className="w-6 h-6 text-subtle" />
            <p className="text-[13px] text-muted">
              {loading || routeLoading ? 'Loading…' : 'No location shared today.'}
            </p>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3.5 text-[12px] text-muted">
        <span className="inline-flex items-center gap-2">
          <Route className="w-3.5 h-3.5 text-lime" aria-hidden="true" />
          {routeLoading
            ? 'Loading today’s route…'
            : route.length > 1
            ? `Travelled about ${km.toFixed(1)} km today`
            : 'No route recorded today'}
        </span>
        {location && state !== 'off' && (
          <span className="inline-flex items-center gap-3">
            <span>
              Speed <b className="text-ink font-semibold">{formatSpeed(location.speedMps) ?? '—'}</b>
            </span>
            <span>
              Battery{' '}
              <b className={cn('font-semibold', battery !== null && battery < 20 ? 'text-danger-ink' : 'text-ink')}>
                {battery !== null ? `${battery}%` : '—'}
              </b>
            </span>
          </span>
        )}
      </div>
    </Card>
  );
};

export default AgentLocationCard;
