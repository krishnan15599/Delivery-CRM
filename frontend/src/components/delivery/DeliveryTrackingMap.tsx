import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, MapPinOff } from 'lucide-react';
import LiveMap, { type MapMarker } from '../map/LiveMap';
import { useAuth } from '../../context/AuthContext';
import { useLocationSharing } from '../../context/LocationSharingContext';
import { useAgentLiveLocation } from '../../hooks/useAgentLiveLocation';
import { formatAgo, formatSpeed, initialsOf, liveStateOf, markerColorFor } from '../../utils/geo';
import { cn } from '../../utils/cn';
import type { Delivery, DeliveryStatus } from '../../types/delivery';
import type { AgentLivePosition, FleetAgent, LiveState } from '../../types/location';

export interface DeliveryTrackingMapProps {
  delivery: Delivery;
  className?: string;
  style?: React.CSSProperties;
}

/** The agent has the parcel or is about to collect it. */
const TRACKABLE: DeliveryStatus[] = ['Assigned', 'Picked Up', 'Out for Delivery'];
const ENDED: DeliveryStatus[] = ['Delivered', 'Failed', 'Returned to Hub', 'Returned to Merchant'];

const BADGE: Record<LiveState, { label: string; className: string }> = {
  live: { label: 'Live', className: 'bg-[rgb(200_240_90/0.12)] text-lime' },
  stale: { label: 'No signal', className: 'bg-[rgb(255_159_67/0.15)] text-warn-ink' },
  waiting: { label: 'Waiting for GPS', className: 'bg-[rgb(255_159_67/0.15)] text-warn-ink' },
  off: { label: 'Off duty', className: 'bg-[rgb(139_152_169/0.16)] text-ink-2' },
};

/** Decorative street grid shown behind the "no location" message (design: route card) */
const MapBackdrop: React.FC = () => (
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
      strokeWidth="1"
      vectorEffect="non-scaling-stroke"
    />
    <path d="M0 62 C30 58 50 70 100 40" fill="none" stroke="#1E2B3A" strokeWidth="10" vectorEffect="non-scaling-stroke" />
    <path d="M58 0 C55 40 70 70 66 100" fill="none" stroke="#1E2B3A" strokeWidth="7" vectorEffect="non-scaling-stroke" />
    <path d="M0 30 C40 36 60 18 100 22" fill="none" stroke="#19242F" strokeWidth="5" vectorEffect="non-scaling-stroke" />
    <path
      d="M12 70 L32 56 L52 44 L72 30 L86 18"
      fill="none"
      stroke="#2A3A4C"
      strokeWidth="3"
      strokeDasharray="6 6"
      strokeLinecap="round"
      vectorEffect="non-scaling-stroke"
      className="animate-dash"
    />
  </svg>
);

/** Admin / Manager: the assigned agent, live. Agent: their own phone's position. */
export const DeliveryTrackingMap: React.FC<DeliveryTrackingMapProps> = ({ delivery, className, style }) => {
  const { role } = useAuth();
  const sharing = useLocationSharing();
  const isAgentView = role === 'Agent';
  const trackable = Boolean(delivery.agentId) && TRACKABLE.includes(delivery.status);

  const remote = useAgentLiveLocation(trackable && !isAgentView ? delivery.agentId : null);

  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    if (!isAgentView) return;
    const t = window.setInterval(() => setTick(Date.now()), 5000);
    return () => window.clearInterval(t);
  }, [isAgentView]);

  // Same shape for both views
  const agent: FleetAgent | null = useMemo(() => {
    if (!isAgentView) return remote.agent;
    if (!sharing?.enabled) return null;
    return {
      agentId: delivery.agentId || 'me',
      name: delivery.agentName || 'You',
      phone: null,
      vehicleType: null,
      vehicleNumber: null,
      status: sharing.dutyStatus || 'Off Duty',
      teamId: null,
      hubLocation: null,
      avatarUrl: null,
      onDuty: sharing.onDuty,
      location: sharing.onDuty ? (sharing.lastFix as AgentLivePosition | null) : null,
      isStale: null,
      activeDeliveries: [],
    };
  }, [isAgentView, remote.agent, sharing, delivery.agentId, delivery.agentName]);

  const now = isAgentView ? tick : remote.now;
  const state: LiveState | null = agent ? liveStateOf(agent, now) : null;
  const location = agent?.location || null;

  const markers: MapMarker[] = useMemo(
    () =>
      agent && location
        ? [
            {
              id: agent.agentId,
              position: { lat: location.lat, lng: location.lng },
              color: markerColorFor({ ...agent, activeDeliveries: [] }, now),
              label: initialsOf(agent.name),
              title: agent.name,
              heading: state === 'live' ? location.heading : null,
              pulse: state === 'live',
              accuracyM: location.accuracyM,
            },
          ]
        : [],
    [agent, location, state, now]
  );

  const origin = delivery.pickupAddress || 'Pickup hub';
  const address = delivery.deliveryAddress || '';
  const destination =
    delivery.city && !address.toLowerCase().includes(delivery.city.toLowerCase())
      ? [address, delivery.city].filter(Boolean).join(', ')
      : address;

  const emptyMessage = (() => {
    if (!delivery.agentId) return 'Assign an agent to see their live location here.';
    if (ENDED.includes(delivery.status)) return `Live tracking ended: this delivery is ${delivery.status}.`;
    if (!trackable) return 'Live location starts once the parcel is assigned to an agent.';
    if (!isAgentView && remote.loading) return null;
    if (!isAgentView && remote.error) return remote.error;
    if (!agent) return 'Live location is not available.';
    if (!agent.onDuty) {
      return isAgentView ? 'You are off duty. Go on duty to share your location.' : `${agent.name} is off duty.`;
    }
    if (!location) {
      return isAgentView
        ? 'Waiting for your GPS. Allow location for this app if asked.'
        : `${agent.name} is on duty but has not shared a location yet.`;
    }
    return null;
  })();

  const showMap = emptyMessage === null && Boolean(location);
  const battery = location?.batteryPct;

  return (
    <section
      className={cn(
        'bg-surface border border-line rounded-2xl p-[22px] flex flex-col gap-4 transition-colors duration-300 hover:border-line-strong',
        className
      )}
      style={style}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="font-head text-[18px] font-semibold text-ink leading-snug">
              {isAgentView ? 'Your live location' : 'Live courier location'}
            </h2>
            {trackable && state && (
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 text-[12px] font-medium px-2.5 py-0.5 rounded-full shrink-0',
                  BADGE[state].className
                )}
              >
                <span
                  className={cn('w-[6px] h-[6px] rounded-full bg-current', state === 'live' && 'animate-blink')}
                  aria-hidden="true"
                />
                {BADGE[state].label}
              </span>
            )}
          </div>
          <p className="text-[12px] text-muted mt-1">
            {location ? `Updated ${formatAgo(location.recordedAt, now)}` : delivery.agentName || 'No agent assigned'}
            {!isAgentView && agent && (
              <>
                {' · '}
                <Link
                  to={`/live-map?agent=${agent.agentId}`}
                  className="text-lime font-semibold hover:text-brand-800 hover:underline"
                >
                  Open live map
                </Link>
              </>
            )}
          </p>
        </div>

        {showMap && location && (
          <dl className="flex gap-[18px] text-[12px] text-muted">
            <div>
              <dt>Speed</dt>
              <dd className="text-[15px] font-semibold text-ink mt-0.5">{formatSpeed(location.speedMps) ?? '—'}</dd>
            </div>
            <div>
              <dt>Accuracy</dt>
              <dd className="text-[15px] font-semibold text-ink mt-0.5">
                {location.accuracyM != null ? `±${Math.round(location.accuracyM)} m` : '—'}
              </dd>
            </div>
            <div>
              <dt>Phone battery</dt>
              <dd
                className={cn(
                  'text-[15px] font-semibold mt-0.5',
                  battery == null ? 'text-ink' : battery <= 20 ? 'text-warn-ink' : 'text-lime'
                )}
              >
                {battery != null ? `${battery}%` : '—'}
              </dd>
            </div>
          </dl>
        )}
      </div>

      <div className="relative h-[280px] sm:h-[340px] rounded-[14px] overflow-hidden bg-[#0C1218] border border-[#18212C]">
        {showMap ? (
          <LiveMap
            markers={markers}
            selectedId={agent?.agentId}
            follow
            fitKey={agent?.agentId}
            scrollWheelZoom={false}
            ariaLabel="Map showing the courier's live location"
          />
        ) : (
          <>
            <MapBackdrop />
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 text-center px-6">
              {emptyMessage === null ? (
                <div
                  className="w-8 h-8 rounded-full border-2 border-brand-200 border-t-brand-600 animate-spin"
                  role="status"
                  aria-label="Loading live location"
                />
              ) : (
                <div className="animate-rise flex flex-col items-center gap-2.5 max-w-sm px-5 py-4 rounded-xl bg-[rgb(10_14_19/0.88)] border border-line">
                  <MapPinOff className="w-5 h-5 text-muted" aria-hidden="true" />
                  <p className="text-[13px] text-ink-2">{emptyMessage}</p>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {delivery.status === 'Out for Delivery' && (
        <div className="px-3.5 py-2.5 rounded-xl bg-[rgb(90_180_255/0.1)] text-[12px] text-info-ink flex items-center gap-2">
          <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          The customer can see this courier on their tracking link while the parcel is out for delivery.
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[13px]">
        <div className="flex items-start gap-2.5 p-3 rounded-xl bg-panel border border-line min-w-0">
          <span className="w-[10px] h-[10px] rounded-full bg-info mt-1 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <span className="text-[11px] text-muted block">Pickup</span>
            <span className="font-medium text-ink block break-words">{origin}</span>
          </div>
        </div>
        <div className="flex items-start gap-2.5 p-3 rounded-xl bg-panel border border-line min-w-0">
          <span className="w-[10px] h-[10px] rounded-full bg-warn mt-1 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <span className="text-[11px] text-muted block">Deliver to</span>
            <span className="font-medium text-ink block break-words">{destination || '—'}</span>
          </div>
        </div>
      </div>
    </section>
  );
};

export default DeliveryTrackingMap;
