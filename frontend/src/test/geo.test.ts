import { describe, it, expect } from 'vitest';
import {
  LOCATION_SETTINGS,
  applyFleetLocation,
  applyFleetStatus,
  distanceMeters,
  formatAgo,
  formatSpeed,
  initialsOf,
  liveStateOf,
  markerColorFor,
  MARKER_COLORS,
  routeDistanceKm,
  shouldSendFix,
} from '../utils/geo';
import type { FleetAgent } from '../types/location';

const NOW = Date.parse('2026-12-17T10:00:00.000Z');
const HERE = { lat: 13.0827, lng: 80.2707 };
// ~22 m north
const NEARBY = { lat: 13.0829, lng: 80.2707 };

const agent = (over: Partial<FleetAgent> = {}): FleetAgent => ({
  agentId: 'AG1',
  name: 'Ravi Kumar',
  phone: null,
  vehicleType: 'Bike',
  vehicleNumber: null,
  status: 'Active',
  teamId: null,
  hubLocation: null,
  avatarUrl: null,
  onDuty: true,
  location: {
    ...HERE,
    accuracyM: 8,
    heading: 90,
    speedMps: 5,
    batteryPct: 80,
    recordedAt: new Date(NOW - 10_000).toISOString(),
  },
  isStale: false,
  activeDeliveries: [],
  ...over,
});

describe('live location rules', () => {
  it('measures distance in metres', () => {
    expect(distanceMeters(HERE, HERE)).toBe(0);
    expect(distanceMeters(HERE, NEARBY)).toBeGreaterThan(20);
    expect(distanceMeters(HERE, NEARBY)).toBeLessThan(25);
  });

  it('sends the first fix, then every 5 s while moving and every 30 s standing still', () => {
    expect(shouldSendFix(null, HERE, NOW)).toBe(true);
    const last = { point: HERE, at: NOW };
    expect(shouldSendFix(last, NEARBY, NOW + 2_000)).toBe(false); // too soon
    expect(shouldSendFix(last, NEARBY, NOW + LOCATION_SETTINGS.MIN_SEND_INTERVAL_MS)).toBe(true); // moved 22 m
    expect(shouldSendFix(last, HERE, NOW + 10_000)).toBe(false); // standing still
    expect(shouldSendFix(last, HERE, NOW + LOCATION_SETTINGS.HEARTBEAT_MS)).toBe(true); // heartbeat
  });

  it('classifies agents as live, no signal, waiting for GPS or off duty', () => {
    expect(liveStateOf(agent(), NOW)).toBe('live');
    expect(liveStateOf(agent(), NOW + 3 * 60_000)).toBe('stale');
    expect(liveStateOf(agent({ location: null }), NOW)).toBe('waiting');
    expect(liveStateOf(agent({ onDuty: false }), NOW)).toBe('off');
  });

  it('colours markers by what the agent is doing', () => {
    expect(markerColorFor(agent(), NOW)).toBe(MARKER_COLORS.available);
    expect(markerColorFor(agent({ status: 'On Delivery' }), NOW)).toBe(MARKER_COLORS.onDelivery);
    expect(markerColorFor(agent(), NOW + 5 * 60_000)).toBe(MARKER_COLORS.stale);
  });

  it('applies live socket events', () => {
    const moved = applyFleetLocation(agent({ onDuty: false, location: null }), {
      agentId: 'AG1',
      status: 'On Delivery',
      ...NEARBY,
      accuracyM: 5,
      heading: 10,
      speedMps: 7,
      batteryPct: 70,
      recordedAt: new Date(NOW).toISOString(),
    });
    expect(moved.onDuty).toBe(true);
    expect(moved.status).toBe('On Delivery');
    expect(moved.location?.lat).toBe(NEARBY.lat);

    const offDuty = applyFleetStatus(moved, { agentId: 'AG1', status: 'Off Duty', onDuty: false });
    expect(offDuty.location).toBeNull();
  });

  it('formats labels', () => {
    expect(formatAgo(new Date(NOW - 2_000).toISOString(), NOW)).toBe('just now');
    expect(formatAgo(new Date(NOW - 45_000).toISOString(), NOW)).toBe('45s ago');
    expect(formatAgo(new Date(NOW - 3 * 60_000).toISOString(), NOW)).toBe('3 min ago');
    expect(formatAgo(null, NOW)).toBe('never');
    expect(formatSpeed(10)).toBe('36 km/h');
    expect(formatSpeed(null)).toBeNull();
    expect(initialsOf('Ravi Kumar Singh')).toBe('RK');
    expect(routeDistanceKm([HERE, NEARBY, HERE])).toBeCloseTo(0.044, 2);
  });
});
