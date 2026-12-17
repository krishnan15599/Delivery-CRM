import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPinned, MapPinOff, Radio, Route } from 'lucide-react';
import LiveMap, { type MapMarker, type MapPath } from '../map/LiveMap';
import { Card } from '../common';
import { useAgentLiveLocation } from '../../hooks/useAgentLiveLocation';
import { locationService } from '../../services/locationService';
import {
  MARKER_COLORS,
  distanceMeters,
  formatAgo,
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
              color: markerColorFor(agent, now),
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
    () => (route.length > 1 ? [{ id: 'today', points: route, color: MARKER_COLORS.onDelivery }] : []),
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

  return (
    <Card
      title={
        <span className="inline-flex items-center gap-2">
          Live location
          {state === 'live' && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
              <Radio className="w-3 h-3" /> {connected ? 'Live' : 'Live (reconnecting)'}
            </span>
          )}
        </span>
      }
      subtitle={subtitle}
      action={
        <Link
          to={`/live-map?agent=${agentId}`}
          className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-brand-700 hover:underline"
        >
          <MapPinned className="w-3.5 h-3.5" /> Open live map
        </Link>
      }
      bodyClassName="p-0"
    >
      <div className="relative h-72">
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
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-canvas text-center px-6">
            <MapPinOff className="w-6 h-6 text-subtle" />
            <p className="text-[13px] text-muted">
              {loading || routeLoading ? 'Loading…' : 'No location shared today.'}
            </p>
          </div>
        )}
      </div>
      <div className={cn('px-5 py-3 border-t border-line text-[12px] text-muted flex items-center gap-2')}>
        <Route className="w-3.5 h-3.5 text-brand-600" />
        {routeLoading
          ? 'Loading today’s route…'
          : route.length > 1
          ? `Travelled about ${km.toFixed(1)} km today`
          : 'No route recorded today'}
      </div>
    </Card>
  );
};

export default AgentLocationCard;
