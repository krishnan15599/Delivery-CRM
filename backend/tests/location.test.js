/**
 * Agent live location tests.
 *  1. Pure rules (src/utils/geo.js)
 *  2. locationService against an in-memory fake database + fake sockets
 * No network or real database needed.
 */
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-only-secret';

const assert = require('assert');
const path = require('path');
const geo = require('../src/utils/geo');

let failures = 0;
const results = [];
const test = (label, fn) => results.push({ label, fn });
const run = async () => {
  for (const { label, fn } of results) {
    try {
      await fn();
      console.log(`   ✅ ${label}`);
    } catch (err) {
      console.error(`   ❌ ${label}\n      ${err.message}`);
      failures++;
    }
  }
};

const NOW = Date.parse('2026-12-17T10:00:00.000Z');
const CHENNAI = { lat: 13.0827, lng: 80.2707 };

console.log('\n==================================================');
console.log('🧪 Agent live location');
console.log('==================================================');

// ── 1. Pure rules ───────────────────────────────────────────────────────────

test('valid fix is normalised (aliases accepted, extras kept)', () => {
  const res = geo.normalizeLocationPoint(
    { latitude: 13.08, longitude: 80.27, accuracy: 12, heading: 90, speed: 8, battery: 76.4, timestamp: NOW - 1000 },
    NOW
  );
  assert.ok(res.value, res.error);
  assert.strictEqual(res.value.lat, 13.08);
  assert.strictEqual(res.value.lng, 80.27);
  assert.strictEqual(res.value.accuracyM, 12);
  assert.strictEqual(res.value.batteryPct, 76);
  assert.strictEqual(res.value.recordedAt, new Date(NOW - 1000).toISOString());
});

test('out-of-range and 0,0 positions are rejected', () => {
  assert.ok(geo.normalizeLocationPoint({ lat: 91, lng: 10 }, NOW).error);
  assert.ok(geo.normalizeLocationPoint({ lat: 10, lng: -181 }, NOW).error);
  assert.ok(geo.normalizeLocationPoint({ lat: 'abc', lng: 10 }, NOW).error);
  assert.ok(geo.normalizeLocationPoint({ lat: 0, lng: 0 }, NOW).error);
  assert.ok(geo.normalizeLocationPoint(null, NOW).error);
  assert.ok(geo.normalizeLocationPoint([13, 80], NOW).error);
});

test('very inaccurate fixes are rejected', () => {
  assert.ok(geo.normalizeLocationPoint({ ...CHENNAI, accuracy: 5000 }, NOW).error);
  assert.ok(geo.normalizeLocationPoint({ ...CHENNAI, accuracy: -1 }, NOW).error);
  assert.ok(geo.normalizeLocationPoint({ ...CHENNAI, accuracy: 900 }, NOW).value);
});

test('timestamps: future rejected, small skew clamped, too old rejected, missing = now', () => {
  assert.ok(geo.normalizeLocationPoint({ ...CHENNAI, recordedAt: NOW + 10 * 60 * 1000 }, NOW).error);
  assert.strictEqual(geo.normalizeLocationPoint({ ...CHENNAI, recordedAt: NOW + 30 * 1000 }, NOW).value.recordedAtMs, NOW);
  assert.ok(geo.normalizeLocationPoint({ ...CHENNAI, recordedAt: NOW - 7 * 60 * 60 * 1000 }, NOW).error);
  assert.ok(geo.normalizeLocationPoint({ ...CHENNAI, recordedAt: 'not a date' }, NOW).error);
  assert.strictEqual(geo.normalizeLocationPoint({ ...CHENNAI }, NOW).value.recordedAtMs, NOW);
});

test('bad optional values are dropped, not fatal', () => {
  const v = geo.normalizeLocationPoint({ ...CHENNAI, heading: 999, speed: 500, battery: 150 }, NOW).value;
  assert.strictEqual(v.heading, null);
  assert.strictEqual(v.speedMps, null);
  assert.strictEqual(v.batteryPct, null);
});

test('batch: sorted oldest first, duplicates and invalid points counted', () => {
  const res = geo.normalizeLocationBatch(
    {
      points: [
        { ...CHENNAI, recordedAt: NOW - 1000 },
        { ...CHENNAI, recordedAt: NOW - 5000 },
        { ...CHENNAI, recordedAt: NOW - 5000 },
        { lat: 999, lng: 1 },
      ],
    },
    NOW
  );
  assert.strictEqual(res.points.length, 2);
  assert.ok(res.points[0].recordedAtMs < res.points[1].recordedAtMs);
  assert.strictEqual(res.rejected, 2);
  assert.ok(res.firstError);
});

test('batch: too many points or empty payload is an error', () => {
  const many = Array.from({ length: geo.LOCATION_RULES.MAX_BATCH + 1 }, () => ({ ...CHENNAI }));
  assert.ok(geo.normalizeLocationBatch({ points: many }, NOW).error);
  assert.ok(geo.normalizeLocationBatch({ points: [] }, NOW).error);
  assert.ok(geo.normalizeLocationBatch(undefined, NOW).error);
});

test('distance: one degree of latitude is ~111 km', () => {
  const d = geo.distanceMeters({ lat: 13, lng: 80 }, { lat: 14, lng: 80 });
  assert.ok(Math.abs(d - 111195) < 200, `got ${d}`);
  assert.strictEqual(geo.distanceMeters(CHENNAI, CHENNAI), 0);
});

test('history: first point stored, then every 20 s or after 100 m', () => {
  const p = (dtMs, dLat = 0) => ({ lat: CHENNAI.lat + dLat, lng: CHENNAI.lng, recordedAtMs: NOW + dtMs });
  assert.ok(geo.shouldStoreHistory(null, p(0)));
  assert.ok(!geo.shouldStoreHistory(p(0), p(5000)), 'same place 5 s later');
  assert.ok(geo.shouldStoreHistory(p(0), p(20000)), '20 s later');
  assert.ok(geo.shouldStoreHistory(p(0), p(6000, 0.002)), '~220 m after 6 s');
  assert.ok(!geo.shouldStoreHistory(p(0), p(2000, 0.002)), 'moved but only 2 s');
  assert.ok(!geo.shouldStoreHistory(p(10000), p(5000)), 'out of order');
});

test('fleet entry: off-duty agents never expose a position', () => {
  const live = { ...CHENNAI, recordedAt: new Date(NOW - 1000).toISOString() };
  const onDuty = geo.buildFleetEntry({ id: 'AG1', name: 'A', status: 'Active' }, live, [], NOW);
  const offDuty = geo.buildFleetEntry({ id: 'AG1', name: 'A', status: 'Off Duty' }, live, [], NOW);
  assert.ok(onDuty.location && onDuty.onDuty);
  assert.strictEqual(offDuty.location, null);
  assert.strictEqual(offDuty.onDuty, false);
  assert.strictEqual(offDuty.isStale, null);
});

test('fleet entry: stale after 2 minutes, active deliveries mapped', () => {
  const old = { ...CHENNAI, recordedAt: new Date(NOW - 3 * 60 * 1000).toISOString() };
  const e = geo.buildFleetEntry(
    { id: 'AG1', name: 'A', status: 'On Delivery' },
    old,
    [{ id: 'D1', tracking_number: 'TRK1', status: 'Out for Delivery', customer_name: 'C', tracking_token: 'secret' }],
    NOW
  );
  assert.strictEqual(e.isStale, true);
  assert.deepStrictEqual(e.activeDeliveries[0], {
    id: 'D1',
    trackingNumber: 'TRK1',
    status: 'Out for Delivery',
    customerName: 'C',
    deliveryAddress: null,
    city: null,
  });
  assert.ok(!JSON.stringify(e).includes('secret'), 'tracking token must not leak');
});

test('customer sees the rider only while Out for Delivery, on duty, and fresh', () => {
  const fresh = { ...CHENNAI, recordedAt: new Date(NOW - 60 * 1000).toISOString() };
  const stale = { ...CHENNAI, recordedAt: new Date(NOW - 11 * 60 * 1000).toISOString() };
  assert.ok(geo.canCustomerSeeLocation('Out for Delivery', 'On Delivery', fresh, NOW));
  assert.ok(!geo.canCustomerSeeLocation('Picked Up', 'On Delivery', fresh, NOW));
  assert.ok(!geo.canCustomerSeeLocation('Delivered', 'Active', fresh, NOW));
  assert.ok(!geo.canCustomerSeeLocation('Out for Delivery', 'Off Duty', fresh, NOW));
  assert.ok(!geo.canCustomerSeeLocation('Out for Delivery', 'Active', stale, NOW));
  assert.ok(!geo.canCustomerSeeLocation('Out for Delivery', 'Active', null, NOW));
});

test('public location carries no agent details', () => {
  const pub = geo.toPublicLocation({ ...CHENNAI, heading: 10, recordedAt: 'x', batteryPct: 50, speedMps: 3, accuracyM: 5 });
  assert.deepStrictEqual(Object.keys(pub).sort(), ['heading', 'lat', 'lng', 'recordedAt']);
});

test('history window: default 12 h, max 48 h, from < to', () => {
  const w = geo.resolveHistoryWindow(undefined, undefined, NOW);
  assert.strictEqual(Date.parse(w.toIso) - Date.parse(w.fromIso), 12 * 60 * 60 * 1000);
  assert.ok(geo.resolveHistoryWindow('2026-12-10T00:00:00Z', '2026-12-17T00:00:00Z', NOW).error);
  assert.ok(geo.resolveHistoryWindow('2026-12-17T05:00:00Z', '2026-12-17T04:00:00Z', NOW).error);
  assert.ok(geo.resolveHistoryWindow('garbage', undefined, NOW).error);
});

// ── 2. locationService with a fake database ─────────────────────────────────

const db = {
  agents: [
    { id: 'AG1', organization_id: 'A', team_id: 'T1', name: 'Ravi Kumar', status: 'On Delivery' },
    { id: 'AG2', organization_id: 'A', team_id: 'T2', name: 'Sara', status: 'Off Duty' },
    { id: 'AG3', organization_id: 'A', team_id: 'T2', name: 'Blocked', status: 'Inactive' },
    { id: 'BG1', organization_id: 'B', team_id: 'TB', name: 'Other Biz', status: 'Active' },
  ],
  deliveries: [
    { id: 'D1', organization_id: 'A', team_id: 'T1', agent_id: 'AG1', status: 'Out for Delivery', tracking_token: 'tok-out', tracking_number: 'TRK1' },
    { id: 'D2', organization_id: 'A', team_id: 'T1', agent_id: 'AG1', status: 'Picked Up', tracking_token: 'tok-picked', tracking_number: 'TRK2' },
    { id: 'D3', organization_id: 'A', team_id: 'T2', agent_id: 'AG2', status: 'Out for Delivery', tracking_token: 'tok-offduty', tracking_number: 'TRK3' },
  ],
  agent_live_locations: [],
  agent_location_history: [],
};

const fakeSupabase = {
  from(table) {
    const q = { filters: [], op: 'select', payload: null, single: false };
    const builder = {
      select: () => builder,
      eq: (c, v) => (q.filters.push((r) => r[c] === v), builder),
      neq: (c, v) => (q.filters.push((r) => r[c] !== v), builder),
      in: (c, v) => (q.filters.push((r) => v.includes(r[c])), builder),
      gte: (c, v) => (q.filters.push((r) => r[c] >= v), builder),
      lte: (c, v) => (q.filters.push((r) => r[c] <= v), builder),
      lt: (c, v) => (q.filters.push((r) => r[c] < v), builder),
      order: () => builder,
      limit: () => builder,
      range: () => builder,
      maybeSingle: () => ((q.single = true), builder),
      single: () => ((q.single = true), builder),
      insert: (rows) => ((q.op = 'insert'), (q.payload = rows), builder),
      upsert: (row) => ((q.op = 'upsert'), (q.payload = row), builder),
      delete: () => ((q.op = 'delete'), builder),
      then(resolve) {
        const rows = db[table];
        const match = (r) => q.filters.every((f) => f(r));
        if (q.op === 'insert') {
          rows.push(...[].concat(q.payload));
          return resolve({ data: null, error: null });
        }
        if (q.op === 'upsert') {
          const i = rows.findIndex((r) => r.agent_id === q.payload.agent_id);
          if (i >= 0) rows[i] = q.payload;
          else rows.push(q.payload);
          return resolve({ data: null, error: null });
        }
        if (q.op === 'delete') {
          const removed = rows.filter(match);
          db[table] = rows.filter((r) => !match(r));
          return resolve({ data: removed, error: null, count: removed.length });
        }
        const found = rows.filter(match);
        return resolve({ data: q.single ? found[0] || null : found, error: null });
      },
    };
    return builder;
  },
};

const emitted = [];
const inject = (relPath, exportsObj) => {
  const file = require.resolve(path.join('..', 'src', relPath));
  require.cache[file] = { id: file, filename: file, loaded: true, exports: exportsObj };
};
inject('config/supabase', { supabase: fakeSupabase, isDbConfigured: () => true });
inject('realtime/socketServer', {
  emitToFleet: (org, team, event, payload) => emitted.push({ kind: 'fleet', org, team, event, payload }),
  emitToTracking: (token, event, payload) => emitted.push({ kind: 'track', token, event, payload }),
});
const locationService = require('../src/services/locationService');

const agentUser = { id: 'U1', role: 'Agent', organizationId: 'A', teamIds: ['T1'], agentId: 'AG1' };
const offDutyAgentUser = { id: 'U2', role: 'Agent', organizationId: 'A', teamIds: ['T2'], agentId: 'AG2' };
const adminA = { id: 'UA', role: 'Admin', organizationId: 'A', teamIds: [] };
const managerT2 = { id: 'UM', role: 'Manager', organizationId: 'A', teamIds: ['T2'] };
const adminB = { id: 'UB', role: 'Admin', organizationId: 'B', teamIds: [] };

const expectHttpError = async (promise, status) => {
  try {
    await promise;
  } catch (err) {
    assert.strictEqual(err.status, status, `expected ${status}, got ${err.status}: ${err.message}`);
    return;
  }
  throw new Error(`expected HTTP ${status} error`);
};

test('service: only agents can send locations', async () => {
  await expectHttpError(locationService.recordAgentLocation(adminA, { ...CHENNAI }), 403);
});

test('service: on-duty agent fix is saved and pushed to dashboards and the right customer', async () => {
  emitted.length = 0;
  const res = await locationService.recordAgentLocation(agentUser, { ...CHENNAI, accuracy: 8 });
  assert.strictEqual(res.accepted, 1);
  assert.strictEqual(res.onDuty, true);
  assert.strictEqual(db.agent_live_locations.length, 1);
  assert.strictEqual(db.agent_location_history.length, 1);

  const fleet = emitted.filter((e) => e.kind === 'fleet');
  assert.strictEqual(fleet.length, 1);
  assert.strictEqual(fleet[0].org, 'A');
  assert.strictEqual(fleet[0].team, 'T1');

  const track = emitted.filter((e) => e.kind === 'track');
  assert.deepStrictEqual(track.map((e) => e.token), ['tok-out'], 'Picked Up customer must not see the rider');
  assert.deepStrictEqual(Object.keys(track[0].payload).sort(), ['heading', 'lat', 'lng', 'recordedAt']);
});

test('service: more than one message per second is refused', async () => {
  await expectHttpError(locationService.recordAgentLocation(agentUser, { ...CHENNAI }), 429);
});

test('service: off-duty agent is told to stop and nothing is saved', async () => {
  const before = db.agent_location_history.length;
  const res = await locationService.recordAgentLocation(offDutyAgentUser, { ...CHENNAI });
  assert.strictEqual(res.onDuty, false);
  assert.strictEqual(res.accepted, 0);
  assert.strictEqual(db.agent_location_history.length, before);
});

test('service: Admin sees the live agent; Manager of another team does not', async () => {
  const fleetA = await locationService.getFleet(adminA);
  const ag1 = fleetA.find((e) => e.agentId === 'AG1');
  assert.ok(ag1 && ag1.location, 'admin sees AG1 position');
  assert.ok(!fleetA.some((e) => e.agentId === 'AG3'), 'blocked agents are hidden');
  assert.strictEqual(fleetA.find((e) => e.agentId === 'AG2').location, null, 'off-duty has no position');

  const fleetM = await locationService.getFleet(managerT2);
  assert.ok(!fleetM.some((e) => e.agentId === 'AG1'), 'manager of T2 cannot see T1 agent');

  const fleetB = await locationService.getFleet(adminB);
  assert.ok(!fleetB.some((e) => e.agentId === 'AG1'), 'other business cannot see AG1');

  await expectHttpError(locationService.getFleet(agentUser), 403);
});

test('service: single-agent lookup respects scope', async () => {
  assert.ok((await locationService.getAgentLocation(agentUser, 'AG1')).location, 'agent sees self');
  assert.strictEqual(await locationService.getAgentLocation(managerT2, 'AG1'), null);
  assert.strictEqual(await locationService.getAgentLocation(adminB, 'AG1'), null);
});

test('service: customer link shows the rider only while Out for Delivery', async () => {
  const out = await locationService.getPublicTrackingLocation('tok-out');
  assert.ok(out.visible && out.location);
  const picked = await locationService.getPublicTrackingLocation('tok-picked');
  assert.strictEqual(picked.visible, false);
  assert.strictEqual(picked.location, null);
  const offDuty = await locationService.getPublicTrackingLocation('tok-offduty');
  assert.strictEqual(offDuty.location, null);
  await expectHttpError(locationService.getPublicTrackingLocation('nope'), 404);
});

test('service: going off duty clears the shared position', async () => {
  emitted.length = 0;
  db.agents[0].status = 'Off Duty';
  await locationService.onAgentChanged('A', db.agents[0]);
  assert.strictEqual(db.agent_live_locations.length, 0);
  assert.ok(emitted.some((e) => e.event === 'fleet:agent_status' && e.payload.onDuty === false));
  const fleetA = await locationService.getFleet(adminA);
  assert.strictEqual(fleetA.find((e) => e.agentId === 'AG1').location, null, 'memory copy cleared too');
  const out = await locationService.getPublicTrackingLocation('tok-out');
  assert.strictEqual(out.location, null);
});

// ── 3. HTTP routes (real Express app, same fake database) ───────────────────

test('routes: role checks and route order', async () => {
  const { signJWT } = require('../src/middlewares/auth');
  const app = require('../src/app');
  const server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const token = (u) => `Bearer ${signJWT({ sub: u.id, ...u })}`;
  const call = (method, url, user, body) =>
    fetch(base + url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(user ? { Authorization: token(user) } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));

  try {
    db.agents[0].status = 'On Delivery';
    await locationService.onAgentChanged('A', db.agents[0]);

    const fleetAdmin = await call('GET', '/agents/locations', adminA);
    assert.strictEqual(fleetAdmin.status, 200, JSON.stringify(fleetAdmin.json));
    assert.ok(Array.isArray(fleetAdmin.json.data), "'/locations' must not be read as an agent id");

    assert.strictEqual((await call('GET', '/agents/locations', agentUser)).status, 403);
    assert.strictEqual((await call('GET', '/agents/locations')).status, 401);
    assert.strictEqual((await call('POST', '/agents/me/location', adminA, CHENNAI)).status, 403);
    assert.strictEqual((await call('GET', '/agents/AG1/location-history', agentUser)).status, 403);
    assert.strictEqual((await call('GET', '/agents/AG1/location-history', managerT2)).status, 404);

    const hist = await call('GET', '/agents/AG1/location-history', adminA);
    assert.strictEqual(hist.status, 200, JSON.stringify(hist.json));
    assert.ok(Array.isArray(hist.json.data.points));

    const posted = await call('POST', '/agents/me/location', agentUser, { points: [{ ...CHENNAI, accuracy: 10 }] });
    assert.strictEqual(posted.status, 200, JSON.stringify(posted.json));

    const offDuty = await call('POST', '/agents/me/location', offDutyAgentUser, CHENNAI);
    assert.strictEqual(offDuty.status, 409);

    const bad = await call('POST', '/agents/me/location', { ...agentUser, id: 'U1b' }, { lat: 'x' });
    assert.ok([400, 429].includes(bad.status), `got ${bad.status}`);

    const pub = await call('GET', '/track/tok-out/location');
    assert.strictEqual(pub.status, 200);
    assert.ok(pub.json.data.visible);
    assert.strictEqual((await call('GET', '/track/unknown-token/location')).status, 404);
  } finally {
    server.close();
  }
});

run().then(() => {
  console.log('\n==================================================');
  if (failures > 0) {
    console.error(`❌ ${failures} location test(s) failed`);
    process.exit(1);
  }
  console.log('✅ All location tests passed');
});
