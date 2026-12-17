import type { FleetAgent, FleetLocationEvent, FleetStatusEvent, GeoPoint, LiveState } from '../types/location';

/** Must match backend/src/utils/geo.js */
export const LOCATION_SETTINGS = {
  /** Send while moving at most every 5 s ... */
  MIN_SEND_INTERVAL_MS: 5_000,
  /** ... and only after moving this far */
  MIN_SEND_DISTANCE_M: 10,
  /** Standing still: still send a heartbeat this often */
  HEARTBEAT_MS: 30_000,
  /** Points kept while offline, sent when the connection is back */
  MAX_QUEUE: 50,
  /** Map shows "no signal" after this long without a fix */
  STALE_AFTER_MS: 2 * 60_000,
} as const;

const EARTH_RADIUS_M = 6_371_000;
const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance in metres. */
export const distanceMeters = (a: GeoPoint, b: GeoPoint): number => {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
};

/**
 * Should the phone send this fix now? Keeps data use and battery low:
 * moving -> every 5 s; standing still -> every 30 s.
 */
export const shouldSendFix = (
  last: { point: GeoPoint; at: number } | null,
  next: GeoPoint,
  now: number
): boolean => {
  if (!last) return true;
  const elapsed = now - last.at;
  if (elapsed >= LOCATION_SETTINGS.HEARTBEAT_MS) return true;
  if (elapsed < LOCATION_SETTINGS.MIN_SEND_INTERVAL_MS) return false;
  return distanceMeters(last.point, next) >= LOCATION_SETTINGS.MIN_SEND_DISTANCE_M;
};

export const ageMs = (iso: string | null | undefined, now: number): number | null => {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? Math.max(0, now - t) : null;
};

export const liveStateOf = (agent: Pick<FleetAgent, 'onDuty' | 'location'>, now: number): LiveState => {
  if (!agent.onDuty) return 'off';
  if (!agent.location) return 'waiting';
  const age = ageMs(agent.location.recordedAt, now);
  return age !== null && age <= LOCATION_SETTINGS.STALE_AFTER_MS ? 'live' : 'stale';
};

/** "just now", "45s ago", "3 min ago", "2 h ago" */
export const formatAgo = (iso: string | null | undefined, now: number): string => {
  const age = ageMs(iso, now);
  if (age === null) return 'never';
  const s = Math.floor(age / 1000);
  if (s < 5) return 'just now';
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.floor(h / 24)} d ago`;
};

export const formatSpeed = (speedMps: number | null | undefined): string | null =>
  speedMps === null || speedMps === undefined ? null : `${Math.round(speedMps * 3.6)} km/h`;

export const initialsOf = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('') || '?';

/** Total length of a route in km (for "distance travelled today"). */
export const routeDistanceKm = (points: GeoPoint[]): number => {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += distanceMeters(points[i - 1], points[i]);
  return total / 1000;
};

/** Map colours, one per state (see legend on the Live Map). */
export const MARKER_COLORS = {
  onDelivery: '#6e4fe0',
  available: '#12a150',
  stale: '#d97706',
  off: '#98a2b3',
} as const;

/** Apply a socket `fleet:location` event to an agent. */
export const applyFleetLocation = (agent: FleetAgent, evt: FleetLocationEvent): FleetAgent => ({
  ...agent,
  status: evt.status || agent.status,
  onDuty: true,
  isStale: false,
  location: {
    lat: evt.lat,
    lng: evt.lng,
    accuracyM: evt.accuracyM,
    heading: evt.heading,
    speedMps: evt.speedMps,
    batteryPct: evt.batteryPct,
    recordedAt: evt.recordedAt,
    deliveryId: evt.deliveryId ?? null,
  },
});

/** Apply a socket `fleet:agent_status` event (off duty hides the position). */
export const applyFleetStatus = (agent: FleetAgent, evt: FleetStatusEvent): FleetAgent => ({
  ...agent,
  status: evt.status,
  onDuty: evt.onDuty,
  location: evt.onDuty ? agent.location : null,
});

export const markerColorFor = (agent: FleetAgent, now: number): string => {
  const state = liveStateOf(agent, now);
  if (state === 'stale') return MARKER_COLORS.stale;
  if (state === 'off' || state === 'waiting') return MARKER_COLORS.off;
  return agent.activeDeliveries.length > 0 || agent.status === 'On Delivery'
    ? MARKER_COLORS.onDelivery
    : MARKER_COLORS.available;
};
