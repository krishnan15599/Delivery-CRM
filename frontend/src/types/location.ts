import type { AgentStatus, VehicleType } from './agent';
import type { DeliveryStatus } from './delivery';

export interface GeoPoint {
  lat: number;
  lng: number;
}

/** One GPS fix of an agent (as the server stores it). */
export interface AgentLivePosition extends GeoPoint {
  accuracyM: number | null;
  heading: number | null;
  speedMps: number | null;
  batteryPct: number | null;
  recordedAt: string;
  deliveryId?: string | null;
}

export interface FleetDelivery {
  id: string;
  trackingNumber: string;
  status: DeliveryStatus;
  customerName: string | null;
  deliveryAddress: string | null;
  city: string | null;
}

/** GET /api/agents/locations and /api/agents/:id/location */
export interface FleetAgent {
  agentId: string;
  name: string;
  phone: string | null;
  vehicleType: VehicleType | null;
  vehicleNumber: string | null;
  status: AgentStatus;
  teamId: string | null;
  hubLocation: string | null;
  avatarUrl: string | null;
  onDuty: boolean;
  /** null when off duty or no fix yet */
  location: AgentLivePosition | null;
  isStale: boolean | null;
  activeDeliveries: FleetDelivery[];
}

/** Socket `fleet:location` */
export interface FleetLocationEvent extends AgentLivePosition {
  agentId: string;
  status: AgentStatus;
}

/** Socket `fleet:agent_status` */
export interface FleetStatusEvent {
  agentId: string;
  status: AgentStatus;
  onDuty: boolean;
}

export interface RoutePoint extends GeoPoint {
  accuracyM: number | null;
  heading: number | null;
  speedMps: number | null;
  recordedAt: string;
  deliveryId: string | null;
}

export interface AgentRouteHistory {
  agentId: string;
  from: string;
  to: string;
  points: RoutePoint[];
}

/** What a customer sees on the tracking link (no agent details). */
export interface PublicCourierLocation extends GeoPoint {
  heading: number | null;
  recordedAt: string;
}

/** How the map shows an agent right now. */
export type LiveState = 'live' | 'stale' | 'waiting' | 'off';
