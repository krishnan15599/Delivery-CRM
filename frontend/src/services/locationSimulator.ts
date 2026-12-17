/**
 * Guest demo only: fake moving agents around Bengaluru so the Live Map
 * has something to show without real phones. Never used for real logins.
 */
import { mockStorage } from './mockStorage';
import type {
  AgentRouteHistory,
  FleetAgent,
  FleetDelivery,
  FleetLocationEvent,
  RoutePoint,
} from '../types/location';
import type { Agent } from '../types/agent';

const HUBS = [
  { lat: 12.9719, lng: 77.6412 }, // Indiranagar
  { lat: 12.9352, lng: 77.6245 }, // Koramangala
  { lat: 12.9698, lng: 77.75 }, // Whitefield
  { lat: 12.925, lng: 77.5938 }, // Jayanagar
  { lat: 12.9116, lng: 77.6474 }, // HSR Layout
];
const ROAM_RADIUS_DEG = 0.03; // ~3 km
const TICK_MS = 3000;
const ON_DUTY = new Set(['Active', 'On Delivery']);
const ACTIVE_DELIVERY = new Set(['Picked Up', 'Out for Delivery']);

interface SimAgent {
  lat: number;
  lng: number;
  heading: number;
  speedMps: number;
  hub: { lat: number; lng: number };
  battery: number;
  /** One demo agent has "lost signal" to show that state */
  frozenAt: string | null;
}

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return Math.abs(h);
};

const sims = new Map<string, SimAgent>();

const simFor = (agent: Agent, index: number): SimAgent => {
  let sim = sims.get(agent.id);
  if (!sim) {
    const h = hash(agent.id);
    const hub = HUBS[h % HUBS.length];
    sim = {
      lat: hub.lat + (((h >> 3) % 100) / 100 - 0.5) * ROAM_RADIUS_DEG,
      lng: hub.lng + (((h >> 9) % 100) / 100 - 0.5) * ROAM_RADIUS_DEG,
      heading: (h >> 5) % 360,
      speedMps: agent.vehicleType === 'Van' || agent.vehicleType === 'Truck' ? 7 : 9,
      hub,
      battery: 55 + (h % 40),
      frozenAt: index === 2 ? new Date(Date.now() - 4 * 60_000).toISOString() : null,
    };
    sims.set(agent.id, sim);
  }
  return sim;
};

const step = (sim: SimAgent, dtMs: number) => {
  if (sim.frozenAt) return;
  sim.heading = (sim.heading + (Math.random() - 0.5) * 50 + 360) % 360;
  // Turn back towards the hub when too far away
  const dLat = sim.lat - sim.hub.lat;
  const dLng = sim.lng - sim.hub.lng;
  if (Math.hypot(dLat, dLng) > ROAM_RADIUS_DEG) {
    sim.heading = ((Math.atan2(-dLng, -dLat) * 180) / Math.PI + 360) % 360;
  }
  const dist = sim.speedMps * (dtMs / 1000);
  const rad = (sim.heading * Math.PI) / 180;
  sim.lat += (dist * Math.cos(rad)) / 111_320;
  sim.lng += (dist * Math.sin(rad)) / (111_320 * Math.cos((sim.lat * Math.PI) / 180));
  sim.battery = Math.max(8, sim.battery - 0.01);
};

const onDutyAgents = () => mockStorage.getAgents().filter((a) => ON_DUTY.has(a.status));

const deliveriesByAgent = (): Map<string, FleetDelivery[]> => {
  const map = new Map<string, FleetDelivery[]>();
  for (const d of mockStorage.getDeliveries()) {
    if (!d.agentId || !ACTIVE_DELIVERY.has(d.status)) continue;
    if (!map.has(d.agentId)) map.set(d.agentId, []);
    map.get(d.agentId)!.push({
      id: d.id,
      trackingNumber: d.trackingNumber,
      status: d.status,
      customerName: d.customerName || null,
      deliveryAddress: d.deliveryAddress || null,
      city: d.city || null,
    });
  }
  return map;
};

const positionOf = (agent: Agent, index: number) => {
  const sim = simFor(agent, index);
  return {
    lat: sim.lat,
    lng: sim.lng,
    accuracyM: 6 + (hash(agent.id) % 12),
    heading: sim.frozenAt ? null : Math.round(sim.heading),
    speedMps: sim.frozenAt ? 0 : sim.speedMps,
    batteryPct: Math.round(sim.battery),
    recordedAt: sim.frozenAt || new Date().toISOString(),
  };
};

export const locationSimulator = {
  TICK_MS,

  fleet(): FleetAgent[] {
    const byAgent = deliveriesByAgent();
    const onDutyIds = onDutyAgents().map((a) => a.id);
    return mockStorage
      .getAgents()
      .filter((a) => a.status !== 'Inactive')
      .map((a) => {
        const onDuty = ON_DUTY.has(a.status);
        const location = onDuty ? positionOf(a, onDutyIds.indexOf(a.id)) : null;
        return {
          agentId: a.id,
          name: a.name,
          phone: a.phone || null,
          vehicleType: a.vehicleType,
          vehicleNumber: a.vehicleNumber || null,
          status: a.status,
          teamId: null,
          hubLocation: a.hubLocation || null,
          avatarUrl: a.avatarUrl || null,
          onDuty,
          location,
          isStale: location ? Date.now() - Date.parse(location.recordedAt) > 120_000 : null,
          activeDeliveries: byAgent.get(a.id) || [],
        };
      });
  },

  /** Move everyone one tick and return the new positions. */
  tick(): FleetLocationEvent[] {
    return onDutyAgents().flatMap((a, i) => {
      const sim = simFor(a, i);
      if (sim.frozenAt) return [];
      step(sim, TICK_MS);
      return [{ agentId: a.id, status: a.status, ...positionOf(a, i) }];
    });
  },

  /** A believable trail that ends at the agent's current position. */
  history(agentId: string, fromIso: string, toIso: string): AgentRouteHistory {
    const agents = onDutyAgents();
    const index = agents.findIndex((a) => a.id === agentId);
    if (index < 0) return { agentId, from: fromIso, to: toIso, points: [] };

    const current = simFor(agents[index], index);
    const ghost: SimAgent = { ...current, frozenAt: null, heading: (current.heading + 180) % 360 };
    const end = current.frozenAt ? Date.parse(current.frozenAt) : Date.now();
    const points: RoutePoint[] = [];
    for (let i = 0; i < 240; i++) {
      points.push({
        lat: ghost.lat,
        lng: ghost.lng,
        accuracyM: 10,
        heading: null,
        speedMps: ghost.speedMps,
        recordedAt: new Date(end - i * 30_000).toISOString(),
        deliveryId: null,
      });
      step(ghost, 30_000 / 4);
    }
    return { agentId, from: fromIso, to: toIso, points: points.reverse() };
  },
};
