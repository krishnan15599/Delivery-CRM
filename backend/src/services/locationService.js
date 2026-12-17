/**
 * Agent live location: receive GPS fixes from agents' phones, keep the latest
 * position, save route breadcrumbs, and push updates to dashboards and customers.
 *
 * Rules live in utils/geo.js (pure, unit-tested). This file does the I/O.
 *
 * Memory state below assumes ONE backend instance (Render web service).
 * Running several instances needs the Socket.IO Redis adapter and a shared
 * store for `liveState`; see docs/live-location-tracking.md.
 */
const { supabase } = require('../config/supabase');
const {
  applyAgentScope,
  applyDeliveryScope,
  canSeeAgent,
  isAdmin,
  isManager,
  isAgent,
  httpError,
} = require('../utils/access');
const geo = require('../utils/geo');
const { emitToFleet, emitToTracking } = require('../realtime/socketServer');

const { LOCATION_RULES } = geo;

const AGENT_CACHE_MS = 60 * 1000;
const DELIVERY_CACHE_MS = 20 * 1000;
const AGENT_COLUMNS =
  'id, organization_id, team_id, name, phone, status, vehicle_type, vehicle_number, hub_location, avatar_url';
const DELIVERY_COLUMNS =
  'id, tracking_number, tracking_token, status, agent_id, customer_name, delivery_address, city';
const ID_CHUNK = 200;

/** agentId -> { agent, expiresAt } */
const agentCache = new Map();
/** agentId -> { deliveries, expiresAt } */
const deliveryCache = new Map();
/**
 * agentId -> {
 *   organizationId, teamId, point, deliveryId,
 *   lastHistory, lastDbWriteMs, lastBroadcastMs, lastMessageMs
 * }
 */
const liveState = new Map();

const canViewFleet = (user) => isAdmin(user) || isManager(user);

const chunk = (list, size) => {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
};

// ── Loaders (cached) ────────────────────────────────────────────────────────

const loadAgent = async (organizationId, agentId) => {
  const cached = agentCache.get(agentId);
  if (cached && cached.expiresAt > Date.now() && cached.agent.organization_id === organizationId) {
    return cached.agent;
  }
  const { data, error } = await supabase
    .from('agents')
    .select(AGENT_COLUMNS)
    .eq('organization_id', organizationId)
    .eq('id', agentId)
    .maybeSingle();
  if (error) throw error;
  if (data) agentCache.set(agentId, { agent: data, expiresAt: Date.now() + AGENT_CACHE_MS });
  return data;
};

/** Deliveries the agent is carrying right now (Picked Up / Out for Delivery). */
const loadActiveDeliveries = async (organizationId, agentId) => {
  const cached = deliveryCache.get(agentId);
  if (cached && cached.expiresAt > Date.now()) return cached.deliveries;
  const { data, error } = await supabase
    .from('deliveries')
    .select(DELIVERY_COLUMNS)
    .eq('organization_id', organizationId)
    .eq('agent_id', agentId)
    .in('status', geo.ACTIVE_DELIVERY_STATUSES)
    .order('updated_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  const deliveries = data || [];
  deliveryCache.set(agentId, { deliveries, expiresAt: Date.now() + DELIVERY_CACHE_MS });
  return deliveries;
};

const rowToPoint = (row) =>
  row
    ? {
        lat: Number(row.lat),
        lng: Number(row.lng),
        accuracyM: row.accuracy_m ?? null,
        heading: row.heading ?? null,
        speedMps: row.speed_mps ?? null,
        batteryPct: row.battery_pct ?? null,
        recordedAt: new Date(row.recorded_at).toISOString(),
        recordedAtMs: Date.parse(row.recorded_at),
        deliveryId: row.delivery_id ?? null,
      }
    : null;

/** Freshest of: memory (every fix) and database (written every ~10 s). */
const freshestPoint = (agentId, dbRow) => {
  const fromDb = rowToPoint(dbRow);
  const mem = liveState.get(agentId);
  const fromMem = mem?.point ? { ...mem.point, deliveryId: mem.deliveryId ?? null } : null;
  if (!fromMem) return fromDb;
  if (!fromDb) return fromMem;
  return fromMem.recordedAtMs >= fromDb.recordedAtMs ? fromMem : fromDb;
};

const loadLivePoint = async (organizationId, agentId) => {
  const { data, error } = await supabase
    .from('agent_live_locations')
    .select('*')
    .eq('organization_id', organizationId)
    .eq('agent_id', agentId)
    .maybeSingle();
  if (error) throw error;
  return freshestPoint(agentId, data);
};

// ── Agent phone -> server ───────────────────────────────────────────────────

/**
 * Save GPS fixes sent by the signed-in agent (socket `location:update` or
 * POST /api/agents/me/location). Off-duty agents are refused (onDuty: false),
 * so the phone knows to stop.
 */
const recordAgentLocation = async (user, body) => {
  if (!isAgent(user) || !user.agentId) {
    throw httpError(403, 'Only delivery agents can share their location.');
  }

  const agentId = user.agentId;
  const nowMs = Date.now();
  const state = liveState.get(agentId) || {
    point: null,
    deliveryId: null,
    lastHistory: null,
    lastDbWriteMs: 0,
    lastBroadcastMs: 0,
    lastMessageMs: 0,
  };
  if (nowMs - state.lastMessageMs < LOCATION_RULES.MIN_MESSAGE_INTERVAL_MS) {
    throw httpError(429, 'Too many location updates. Send at most one per second.');
  }
  state.lastMessageMs = nowMs;
  liveState.set(agentId, state);

  const batch = geo.normalizeLocationBatch(body, nowMs);
  if (batch.error) throw httpError(400, batch.error);

  const agent = await loadAgent(user.organizationId, agentId);
  if (!agent) throw httpError(404, 'Your agent profile was not found.');

  if (!geo.isOnDuty(agent.status)) {
    liveState.delete(agentId);
    return { accepted: 0, rejected: batch.points.length + batch.rejected, onDuty: false, status: agent.status };
  }

  if (batch.points.length === 0) {
    return { accepted: 0, rejected: batch.rejected, onDuty: true, status: agent.status, error: batch.firstError };
  }

  const deliveries = await loadActiveDeliveries(user.organizationId, agentId);
  // Tag breadcrumbs with a delivery only when it is unambiguous
  const deliveryId = deliveries.length === 1 ? deliveries[0].id : null;

  const historyRows = [];
  for (const p of batch.points) {
    if (geo.shouldStoreHistory(state.lastHistory, p)) {
      historyRows.push({
        organization_id: user.organizationId,
        agent_id: agentId,
        delivery_id: deliveryId,
        lat: p.lat,
        lng: p.lng,
        accuracy_m: p.accuracyM,
        heading: p.heading,
        speed_mps: p.speedMps,
        recorded_at: p.recordedAt,
      });
      state.lastHistory = p;
    }
  }

  const latest = batch.points[batch.points.length - 1];
  const isNewer = !state.point || latest.recordedAtMs >= state.point.recordedAtMs;
  if (isNewer) {
    state.point = latest;
    state.deliveryId = deliveryId;
  }
  state.organizationId = user.organizationId;
  state.teamId = agent.team_id;

  if (historyRows.length > 0) {
    const { error } = await supabase.from('agent_location_history').insert(historyRows);
    if (error) console.warn('[location] history insert failed:', error.message);
  }

  if (isNewer && nowMs - state.lastDbWriteMs >= LOCATION_RULES.LIVE_DB_MIN_INTERVAL_MS) {
    state.lastDbWriteMs = nowMs;
    const { error } = await supabase.from('agent_live_locations').upsert(
      {
        agent_id: agentId,
        organization_id: user.organizationId,
        delivery_id: deliveryId,
        lat: latest.lat,
        lng: latest.lng,
        accuracy_m: latest.accuracyM,
        heading: latest.heading,
        speed_mps: latest.speedMps,
        battery_pct: latest.batteryPct,
        recorded_at: latest.recordedAt,
        updated_at: new Date(nowMs).toISOString(),
      },
      { onConflict: 'agent_id' }
    );
    if (error) {
      state.lastDbWriteMs = 0; // retry on the next fix
      console.warn('[location] live upsert failed:', error.message);
    }
  }

  if (isNewer && nowMs - state.lastBroadcastMs >= LOCATION_RULES.BROADCAST_MIN_INTERVAL_MS) {
    state.lastBroadcastMs = nowMs;
    emitToFleet(user.organizationId, agent.team_id, 'fleet:location', {
      agentId,
      status: agent.status,
      deliveryId,
      lat: latest.lat,
      lng: latest.lng,
      accuracyM: latest.accuracyM,
      heading: latest.heading,
      speedMps: latest.speedMps,
      batteryPct: latest.batteryPct,
      recordedAt: latest.recordedAt,
    });

    const publicPoint = geo.toPublicLocation(latest);
    for (const d of deliveries) {
      if (d.tracking_token && geo.canCustomerSeeLocation(d.status, agent.status, latest, nowMs)) {
        emitToTracking(d.tracking_token, 'track:location', publicPoint);
      }
    }
  }

  return {
    accepted: batch.points.length,
    rejected: batch.rejected,
    onDuty: true,
    status: agent.status,
  };
};

// ── Dashboards ──────────────────────────────────────────────────────────────

/** Live Map: every non-blocked agent the user may see, with position when on duty. */
const getFleet = async (user) => {
  if (!canViewFleet(user)) throw httpError(403, 'Only Admins and Managers can view the live map.');

  const scoped = applyAgentScope(supabase.from('agents').select(AGENT_COLUMNS), user);
  if (!scoped) return [];
  const { data: agents, error } = await scoped.neq('status', 'Inactive').order('name', { ascending: true });
  if (error) throw error;
  if (!agents || agents.length === 0) return [];

  const ids = agents.map((a) => a.id);
  const liveRows = new Map();
  const deliveriesByAgent = new Map();

  for (const part of chunk(ids, ID_CHUNK)) {
    const [liveRes, delRes] = await Promise.all([
      supabase
        .from('agent_live_locations')
        .select('*')
        .eq('organization_id', user.organizationId)
        .in('agent_id', part),
      (applyDeliveryScope(supabase.from('deliveries').select(DELIVERY_COLUMNS), user) || null)
        ?.in('agent_id', part)
        .in('status', geo.ACTIVE_DELIVERY_STATUSES)
        .order('updated_at', { ascending: false }),
    ]);
    if (liveRes.error) throw liveRes.error;
    (liveRes.data || []).forEach((row) => liveRows.set(row.agent_id, row));
    if (delRes?.error) throw delRes.error;
    (delRes?.data || []).forEach((d) => {
      if (!deliveriesByAgent.has(d.agent_id)) deliveriesByAgent.set(d.agent_id, []);
      deliveriesByAgent.get(d.agent_id).push(d);
    });
  }

  const nowMs = Date.now();
  return agents.map((a) =>
    geo.buildFleetEntry(a, freshestPoint(a.id, liveRows.get(a.id)), deliveriesByAgent.get(a.id) || [], nowMs)
  );
};

/** One agent's latest position. Admin/Manager: agents in scope. Agent: only themselves. */
const getAgentLocation = async (user, agentId) => {
  const agent = await loadAgent(user.organizationId, agentId);
  if (!agent || !canSeeAgent(user, agent)) return null;

  const [point, deliveries] = await Promise.all([
    loadLivePoint(user.organizationId, agentId),
    loadActiveDeliveries(user.organizationId, agentId),
  ]);
  return geo.buildFleetEntry(agent, point, deliveries);
};

/** Route breadcrumbs between two times (default: last 12 hours). */
const getAgentLocationHistory = async (user, agentId, { from, to } = {}) => {
  if (!canViewFleet(user)) throw httpError(403, 'Only Admins and Managers can view route history.');

  const agent = await loadAgent(user.organizationId, agentId);
  if (!agent || !canSeeAgent(user, agent)) return null;

  const window = geo.resolveHistoryWindow(from, to);
  if (window.error) throw httpError(400, window.error);

  // Supabase returns at most 1000 rows per request: page through
  const PAGE = 1000;
  const points = [];
  for (let offset = 0; offset < LOCATION_RULES.HISTORY_MAX_POINTS; offset += PAGE) {
    const { data, error } = await supabase
      .from('agent_location_history')
      .select('lat, lng, accuracy_m, heading, speed_mps, recorded_at, delivery_id')
      .eq('organization_id', user.organizationId)
      .eq('agent_id', agentId)
      .gte('recorded_at', window.fromIso)
      .lte('recorded_at', window.toIso)
      .order('recorded_at', { ascending: true })
      .range(offset, offset + PAGE - 1);
    if (error) throw error;
    (data || []).forEach((r) =>
      points.push({
        lat: Number(r.lat),
        lng: Number(r.lng),
        accuracyM: r.accuracy_m ?? null,
        heading: r.heading ?? null,
        speedMps: r.speed_mps ?? null,
        recordedAt: new Date(r.recorded_at).toISOString(),
        deliveryId: r.delivery_id ?? null,
      })
    );
    if (!data || data.length < PAGE) break;
  }

  return { agentId, from: window.fromIso, to: window.toIso, points };
};

// ── Customer tracking page (public, token-gated) ────────────────────────────

const getPublicTrackingLocation = async (trackingToken) => {
  if (!trackingToken || typeof trackingToken !== 'string') {
    throw httpError(400, 'trackingToken is required.');
  }
  const { data: delivery, error } = await supabase
    .from('deliveries')
    .select('id, organization_id, agent_id, status')
    .eq('tracking_token', trackingToken)
    .maybeSingle();
  if (error) throw error;
  if (!delivery) throw httpError(404, 'Tracking link not found or expired.');

  const visible = geo.CUSTOMER_VISIBLE_STATUSES.includes(delivery.status) && Boolean(delivery.agent_id);
  if (!visible) return { visible: false, location: null };

  const agent = await loadAgent(delivery.organization_id, delivery.agent_id);
  const point = agent ? await loadLivePoint(delivery.organization_id, delivery.agent_id) : null;
  const canSee = agent && geo.canCustomerSeeLocation(delivery.status, agent.status, point);
  return { visible: true, location: canSee ? geo.toPublicLocation(point) : null };
};

// ── Hooks from other services ───────────────────────────────────────────────

/**
 * Call after an agent row changes (status, team, ...).
 * Going off duty / blocked removes the shared position at once (privacy).
 */
const onAgentChanged = async (organizationId, agentRow) => {
  if (!agentRow?.id) return;
  agentCache.delete(agentRow.id);

  emitToFleet(organizationId, agentRow.team_id, 'fleet:agent_status', {
    agentId: agentRow.id,
    status: agentRow.status,
    onDuty: geo.isOnDuty(agentRow.status),
  });

  if (!geo.isOnDuty(agentRow.status)) {
    liveState.delete(agentRow.id);
    try {
      const { error } = await supabase
        .from('agent_live_locations')
        .delete()
        .eq('organization_id', organizationId)
        .eq('agent_id', agentRow.id);
      if (error) console.warn('[location] could not clear live position:', error.message);
    } catch (err) {
      console.warn('[location] could not clear live position:', err.message);
    }
  }
};

const onAgentDeleted = (agentId) => {
  agentCache.delete(agentId);
  deliveryCache.delete(agentId);
  liveState.delete(agentId);
};

/** Call when a delivery's agent or status changes, so the next fix uses fresh data. */
const onDeliveryChanged = (...agentIds) => {
  agentIds.filter(Boolean).forEach((id) => deliveryCache.delete(id));
};

// ── Retention ───────────────────────────────────────────────────────────────

const purgeOldHistory = async (days) => {
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const { error, count } = await supabase
    .from('agent_location_history')
    .delete({ count: 'exact' })
    .lt('recorded_at', cutoff);
  if (error) throw error;
  return count || 0;
};

/** Deletes route history older than LOCATION_HISTORY_DAYS (default 30), every 6 hours. */
const startRetentionJob = (days) => {
  if (!supabase || !Number.isFinite(days) || days <= 0) return null;
  const run = async () => {
    try {
      const removed = await purgeOldHistory(days);
      if (removed > 0) console.log(`[location] removed ${removed} route points older than ${days} days`);
    } catch (err) {
      console.warn('[location] retention clean-up failed:', err.message);
    }
  };
  const first = setTimeout(run, 60 * 1000);
  const timer = setInterval(run, 6 * 60 * 60 * 1000);
  first.unref?.();
  timer.unref?.();
  return timer;
};

module.exports = {
  canViewFleet,
  recordAgentLocation,
  getFleet,
  getAgentLocation,
  getAgentLocationHistory,
  getPublicTrackingLocation,
  onAgentChanged,
  onAgentDeleted,
  onDeliveryChanged,
  purgeOldHistory,
  startRetentionJob,
};
