/**
 * Agent live-location rules.
 *
 * Pure functions only (no database, no sockets) so every rule is unit-tested
 * in tests/location.test.js.
 *
 * Who sees an agent's location:
 *   Admin    : every on-duty agent in the business
 *   Manager  : on-duty agents in the teams they manage
 *   Agent    : only themselves
 *   Customer : the agent carrying their parcel, only while it is "Out for Delivery"
 * Off-duty agents are never tracked or shown (Onfleet does the same).
 */

const LOCATION_RULES = Object.freeze({
  /** Fixes worse than this are dropped (indoor/cell-tower guesses). */
  MAX_ACCURACY_M: 1000,
  /** Phone clock may be a little ahead of the server. */
  MAX_FUTURE_SKEW_MS: 2 * 60 * 1000,
  /** Points buffered while offline are accepted up to this age. */
  MAX_POINT_AGE_MS: 6 * 60 * 60 * 1000,
  /** ~324 km/h: anything faster is a GPS glitch. */
  MAX_SPEED_MPS: 90,
  /** Points per message (offline buffer flush). */
  MAX_BATCH: 50,
  /** One message per agent per second at most. */
  MIN_MESSAGE_INTERVAL_MS: 1000,

  /** Route history: one breadcrumb every 20 s, or sooner after moving 100 m. */
  HISTORY_MIN_INTERVAL_MS: 20 * 1000,
  HISTORY_MIN_DISTANCE_M: 100,
  HISTORY_MIN_GAP_MS: 5 * 1000,

  /** Latest-position row is rewritten at most this often (memory is always fresher). */
  LIVE_DB_MIN_INTERVAL_MS: 10 * 1000,
  /** Dashboards/customers get at most one update per agent per 2 s. */
  BROADCAST_MIN_INTERVAL_MS: 2 * 1000,

  /** Shown as "no signal" on the map after this long without a fix. */
  STALE_AFTER_MS: 2 * 60 * 1000,
  /** Customers stop seeing a fix older than this. */
  CUSTOMER_MAX_AGE_MS: 10 * 60 * 1000,

  /** Route history requests: default window and hard limits. */
  HISTORY_DEFAULT_WINDOW_MS: 12 * 60 * 60 * 1000,
  HISTORY_MAX_WINDOW_MS: 48 * 60 * 60 * 1000,
  HISTORY_MAX_POINTS: 5000,
});

const ON_DUTY_STATUSES = Object.freeze(['Active', 'On Delivery']);
/** The agent is carrying the parcel. */
const ACTIVE_DELIVERY_STATUSES = Object.freeze(['Picked Up', 'Out for Delivery']);
/** The customer may see the rider (Swiggy / Uber pattern: only once on the way). */
const CUSTOMER_VISIBLE_STATUSES = Object.freeze(['Out for Delivery']);

const isOnDuty = (status) => ON_DUTY_STATUSES.includes(status);

const EARTH_RADIUS_M = 6371000;
const toRad = (deg) => (deg * Math.PI) / 180;

/** Great-circle distance in metres between two { lat, lng } points. */
const distanceMeters = (a, b) => {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
};

/** null/undefined/'' -> null; otherwise a finite number or NaN. */
const optionalNumber = (value) => {
  if (value === null || value === undefined || value === '') return null;
  return Number(value);
};

const parseTimestamp = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const ms = typeof value === 'number' ? value : Date.parse(String(value));
  return Number.isFinite(ms) ? ms : NaN;
};

/**
 * Validate one GPS fix from a phone.
 * Accepts { lat, lng, accuracy?, heading?, speed?, battery?, recordedAt? }
 * (latitude/longitude and timestamp are accepted as aliases).
 * @returns {{ value: object } | { error: string }}
 */
const normalizeLocationPoint = (raw, nowMs = Date.now()) => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { error: 'Each location point must be an object.' };
  }

  const lat = Number(raw.lat ?? raw.latitude);
  const lng = Number(raw.lng ?? raw.longitude);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return { error: 'lat must be a number between -90 and 90.' };
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return { error: 'lng must be a number between -180 and 180.' };
  }
  if (lat === 0 && lng === 0) {
    return { error: 'Position 0,0 is not a real fix.' };
  }

  const accuracy = optionalNumber(raw.accuracy ?? raw.accuracyM);
  if (accuracy !== null && (!Number.isFinite(accuracy) || accuracy < 0)) {
    return { error: 'accuracy must be a positive number of metres.' };
  }
  if (accuracy !== null && accuracy > LOCATION_RULES.MAX_ACCURACY_M) {
    return { error: `GPS accuracy is too low (over ${LOCATION_RULES.MAX_ACCURACY_M} m).` };
  }

  // Optional extras: bad values are dropped, not fatal
  let heading = optionalNumber(raw.heading);
  if (heading !== null && (!Number.isFinite(heading) || heading < 0 || heading > 360)) heading = null;

  let speed = optionalNumber(raw.speed ?? raw.speedMps);
  if (speed !== null && (!Number.isFinite(speed) || speed < 0 || speed > LOCATION_RULES.MAX_SPEED_MPS)) speed = null;

  let battery = optionalNumber(raw.battery ?? raw.batteryPct);
  if (battery !== null && (!Number.isFinite(battery) || battery < 0 || battery > 100)) battery = null;
  if (battery !== null) battery = Math.round(battery);

  let recordedAtMs = parseTimestamp(raw.recordedAt ?? raw.timestamp);
  if (Number.isNaN(recordedAtMs)) return { error: 'recordedAt must be an ISO date or epoch milliseconds.' };
  if (recordedAtMs === null) recordedAtMs = nowMs;
  if (recordedAtMs > nowMs + LOCATION_RULES.MAX_FUTURE_SKEW_MS) {
    return { error: 'recordedAt is in the future. Check the phone clock.' };
  }
  if (recordedAtMs < nowMs - LOCATION_RULES.MAX_POINT_AGE_MS) {
    return { error: 'Location point is too old.' };
  }
  // A phone clock slightly ahead is clamped to server time
  recordedAtMs = Math.min(recordedAtMs, nowMs);

  return {
    value: {
      lat,
      lng,
      accuracyM: accuracy,
      heading,
      speedMps: speed,
      batteryPct: battery,
      recordedAtMs,
      recordedAt: new Date(recordedAtMs).toISOString(),
    },
  };
};

/**
 * Validate a message from the phone: one point, or { points: [...] } (offline buffer).
 * Invalid points are skipped and counted; points come back oldest first.
 * @returns {{ points: object[], rejected: number, firstError?: string } | { error: string }}
 */
const normalizeLocationBatch = (body, nowMs = Date.now()) => {
  if (!body || typeof body !== 'object') return { error: 'Location payload is required.' };

  const list = Array.isArray(body.points) ? body.points : [body];
  if (list.length === 0) return { error: 'No location points sent.' };
  if (list.length > LOCATION_RULES.MAX_BATCH) {
    return { error: `Send at most ${LOCATION_RULES.MAX_BATCH} points at a time.` };
  }

  const points = [];
  let rejected = 0;
  let firstError;
  for (const raw of list) {
    const res = normalizeLocationPoint(raw, nowMs);
    if (res.error) {
      rejected += 1;
      if (!firstError) firstError = res.error;
    } else {
      points.push(res.value);
    }
  }

  points.sort((a, b) => a.recordedAtMs - b.recordedAtMs);
  const unique = points.filter((p, i) => i === 0 || p.recordedAtMs !== points[i - 1].recordedAtMs);
  rejected += points.length - unique.length;

  return { points: unique, rejected, ...(firstError ? { firstError } : {}) };
};

/** Should this fix be saved as a route breadcrumb? (keeps history small) */
const shouldStoreHistory = (lastStored, point) => {
  if (!lastStored) return true;
  const dt = point.recordedAtMs - lastStored.recordedAtMs;
  if (dt <= 0) return false;
  if (dt >= LOCATION_RULES.HISTORY_MIN_INTERVAL_MS) return true;
  return (
    dt >= LOCATION_RULES.HISTORY_MIN_GAP_MS &&
    distanceMeters(lastStored, point) >= LOCATION_RULES.HISTORY_MIN_DISTANCE_M
  );
};

/**
 * One agent as the fleet map sees it.
 * The position is only included while the agent is on duty.
 * @param agent  agents row (snake_case)
 * @param live   { lat, lng, accuracyM, heading, speedMps, batteryPct, recordedAt } | null
 * @param activeDeliveries deliveries rows the agent is carrying
 */
const buildFleetEntry = (agent, live, activeDeliveries = [], nowMs = Date.now()) => {
  const onDuty = isOnDuty(agent.status);
  const location = onDuty && live ? live : null;
  const ageMs = location ? Math.max(0, nowMs - Date.parse(location.recordedAt)) : null;

  return {
    agentId: agent.id,
    name: agent.name,
    phone: agent.phone || null,
    vehicleType: agent.vehicle_type || null,
    vehicleNumber: agent.vehicle_number || null,
    status: agent.status,
    teamId: agent.team_id || null,
    hubLocation: agent.hub_location || null,
    avatarUrl: agent.avatar_url || null,
    onDuty,
    location: location
      ? {
          lat: location.lat,
          lng: location.lng,
          accuracyM: location.accuracyM ?? null,
          heading: location.heading ?? null,
          speedMps: location.speedMps ?? null,
          batteryPct: location.batteryPct ?? null,
          recordedAt: location.recordedAt,
          deliveryId: location.deliveryId ?? null,
        }
      : null,
    isStale: ageMs === null ? null : ageMs > LOCATION_RULES.STALE_AFTER_MS,
    activeDeliveries: activeDeliveries.map((d) => ({
      id: d.id,
      trackingNumber: d.tracking_number,
      status: d.status,
      customerName: d.customer_name || null,
      deliveryAddress: d.delivery_address || null,
      city: d.city || null,
    })),
  };
};

/** What a customer may see: position and direction only, never agent details. */
const toPublicLocation = (point) =>
  point
    ? {
        lat: point.lat,
        lng: point.lng,
        heading: point.heading ?? null,
        recordedAt: point.recordedAt,
      }
    : null;

/** Customer sees the rider only while the parcel is out for delivery and the fix is fresh. */
const canCustomerSeeLocation = (deliveryStatus, agentStatus, point, nowMs = Date.now()) => {
  if (!CUSTOMER_VISIBLE_STATUSES.includes(deliveryStatus)) return false;
  if (!isOnDuty(agentStatus)) return false;
  if (!point) return false;
  return nowMs - Date.parse(point.recordedAt) <= LOCATION_RULES.CUSTOMER_MAX_AGE_MS;
};

/**
 * Route history window from query params.
 * @returns {{ fromIso: string, toIso: string } | { error: string }}
 */
const resolveHistoryWindow = (from, to, nowMs = Date.now()) => {
  const toMs = to ? Date.parse(String(to)) : nowMs;
  if (!Number.isFinite(toMs)) return { error: "'to' must be an ISO date." };
  const fromMs = from ? Date.parse(String(from)) : toMs - LOCATION_RULES.HISTORY_DEFAULT_WINDOW_MS;
  if (!Number.isFinite(fromMs)) return { error: "'from' must be an ISO date." };
  if (fromMs >= toMs) return { error: "'from' must be before 'to'." };
  if (toMs - fromMs > LOCATION_RULES.HISTORY_MAX_WINDOW_MS) {
    return { error: 'You can load at most 48 hours of route history at a time.' };
  }
  return { fromIso: new Date(fromMs).toISOString(), toIso: new Date(toMs).toISOString() };
};

module.exports = {
  LOCATION_RULES,
  ON_DUTY_STATUSES,
  ACTIVE_DELIVERY_STATUSES,
  CUSTOMER_VISIBLE_STATUSES,
  isOnDuty,
  distanceMeters,
  normalizeLocationPoint,
  normalizeLocationBatch,
  shouldStoreHistory,
  buildFleetEntry,
  toPublicLocation,
  canCustomerSeeLocation,
  resolveHistoryWindow,
};
