import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BatteryMedium, Eye, Gauge, MapPinOff, Navigation, Radio, Target } from 'lucide-react';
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
}

/** The agent has the parcel or is about to collect it. */
const TRACKABLE: DeliveryStatus[] = ['Assigned', 'Picked Up', 'Out for Delivery'];
const ENDED: DeliveryStatus[] = ['Delivered', 'Failed', 'Returned to Hub', 'Returned to Merchant'];

const BADGE: Record<LiveState, { label: string; className: string }> = {
  live: { label: 'Live', className: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
  stale: { label: 'No signal', className: 'text-amber-700 bg-amber-50 border-amber-200' },
  waiting: { label: 'Waiting for GPS', className: 'text-amber-700 bg-amber-50 border-amber-200' },
  off: { label: 'Off duty', className: 'text-slate-600 bg-slate-100 border-slate-200' },
};

/** Admin / Manager: the assigned agent, live. Agent: their own phone's position. */
export const DeliveryTrackingMap: React.FC<DeliveryTrackingMapProps> = ({ delivery }) => {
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

  return (
    <div className="bg-white rounded-2xl border border-line shadow-sm overflow-hidden">
      <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-1.5 rounded-lg bg-brand-50 text-brand-600 shrink-0">
            <Navigation className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-[15px] font-bold text-ink leading-snug">
              {isAgentView ? 'Your live location' : 'Live courier location'}
            </h3>
            <p className="text-[12px] text-muted truncate">
              {location ? `Updated ${formatAgo(location.recordedAt, now)}` : delivery.agentName || 'No agent assigned'}
              {!isAgentView && agent && (
                <>
                  {' · '}
                  <Link to={`/live-map?agent=${agent.agentId}`} className="text-brand-700 font-semibold hover:underline">
                    Open live map
                  </Link>
                </>
              )}
            </p>
          </div>
        </div>
        {trackable && state && (
          <span
            className={cn(
              'inline-flex items-center gap-1.5 text-[11px] font-semibold border px-2.5 py-1 rounded-full shrink-0',
              BADGE[state].className
            )}
          >
            {state === 'live' && <Radio className="w-3 h-3" />}
            {BADGE[state].label}
          </span>
        )}
      </div>

      <div className="relative h-64 sm:h-72">
        {emptyMessage === null && location ? (
          <LiveMap
            markers={markers}
            selectedId={agent?.agentId}
            follow
            fitKey={agent?.agentId}
            scrollWheelZoom={false}
            ariaLabel="Map showing the courier's live location"
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-canvas text-center px-6">
            {emptyMessage === null ? (
              <div className="w-8 h-8 rounded-full border-2 border-brand-200 border-t-brand-600 animate-spin" />
            ) : (
              <>
                <MapPinOff className="w-6 h-6 text-subtle" />
                <p className="text-[13px] text-muted max-w-sm">{emptyMessage}</p>
              </>
            )}
          </div>
        )}
      </div>

      {location && emptyMessage === null && (
        <div className="grid grid-cols-3 border-t border-line text-center">
          <div className="py-2.5">
            <div className="text-[10px] uppercase tracking-wide text-subtle inline-flex items-center gap-1">
              <Gauge className="w-3 h-3" /> Speed
            </div>
            <div className="text-[12px] font-semibold text-ink">{formatSpeed(location.speedMps) ?? '—'}</div>
          </div>
          <div className="py-2.5 border-x border-line">
            <div className="text-[10px] uppercase tracking-wide text-subtle inline-flex items-center gap-1">
              <Target className="w-3 h-3" /> Accuracy
            </div>
            <div className="text-[12px] font-semibold text-ink">
              {location.accuracyM != null ? `±${Math.round(location.accuracyM)} m` : '—'}
            </div>
          </div>
          <div className="py-2.5">
            <div className="text-[10px] uppercase tracking-wide text-subtle inline-flex items-center gap-1">
              <BatteryMedium className="w-3 h-3" /> Battery
            </div>
            <div className="text-[12px] font-semibold text-ink">
              {location.batteryPct != null ? `${location.batteryPct}%` : '—'}
            </div>
          </div>
        </div>
      )}

      {delivery.status === 'Out for Delivery' && (
        <div className="px-5 py-2.5 bg-brand-50/60 border-t border-brand-100 text-[12px] text-brand-800 flex items-center gap-2">
          <Eye className="w-3.5 h-3.5 shrink-0" />
          The customer can see this courier on their tracking link while the parcel is out for delivery.
        </div>
      )}

      <div className="p-3 bg-panel border-t border-line grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div className="flex items-start gap-2 text-slate-700 min-w-0">
          <div className="w-2 h-2 rounded-full bg-blue-600 mt-1.5 shrink-0" />
          <div className="min-w-0">
            <span className="text-subtle font-medium block text-[10px]">PICKUP</span>
            <span className="font-semibold block truncate">{origin}</span>
          </div>
        </div>
        <div className="flex items-start gap-2 text-slate-700 min-w-0">
          <div className="w-2 h-2 rounded-full bg-rose-600 mt-1.5 shrink-0" />
          <div className="min-w-0">
            <span className="text-subtle font-medium block text-[10px]">DELIVER TO</span>
            <span className="font-semibold block truncate">{destination || '—'}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DeliveryTrackingMap;
