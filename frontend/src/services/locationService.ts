import axios from 'axios';
import api from './api';
import { API_ENDPOINTS } from '../constants/endpoints';
import { isGuestSession } from './authService';
import { chatService } from './chatService';
import { locationSimulator } from './locationSimulator';
import type { ApiResponse } from '../types/common';
import type {
  AgentRouteHistory,
  FleetAgent,
  FleetLocationEvent,
  FleetStatusEvent,
  PublicCourierLocation,
} from '../types/location';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://delivery-crm-7fl4.onrender.com/api';

/** No login: the customer tracking page */
const publicApi = axios.create({ baseURL: API_BASE_URL, timeout: 10000 });

export interface FleetSubscription {
  onLocation?: (evt: FleetLocationEvent) => void;
  onStatus?: (evt: FleetStatusEvent) => void;
  /** true = receiving live updates */
  onConnection?: (live: boolean) => void;
}

export interface SendLocationPoint {
  lat: number;
  lng: number;
  accuracy: number | null;
  heading: number | null;
  speed: number | null;
  battery: number | null;
  recordedAt: string;
}

export type SendLocationResult =
  | { ok: true; onDuty: boolean; status?: string }
  /** retry: keep the points and send them later */
  | { ok: false; retry: boolean; error: string; status?: number };

// Several screens can watch the fleet at once; the socket subscribes once.
const fleetListeners = new Set<FleetSubscription>();
let fleetSocketCleanup: (() => void) | null = null;
let guestTimer: number | null = null;

const startFleetSocket = () => {
  const socket = chatService.connect();
  if (!socket) {
    fleetListeners.forEach((l) => l.onConnection?.(false));
    return () => {};
  }

  const subscribe = () => {
    socket.emit('fleet:subscribe', {}, (ack: { ok?: boolean } | undefined) => {
      fleetListeners.forEach((l) => l.onConnection?.(Boolean(ack?.ok)));
    });
  };
  const onDisconnect = () => fleetListeners.forEach((l) => l.onConnection?.(false));
  const onLocation = (evt: FleetLocationEvent) => fleetListeners.forEach((l) => l.onLocation?.(evt));
  const onStatus = (evt: FleetStatusEvent) => fleetListeners.forEach((l) => l.onStatus?.(evt));

  socket.on('connect', subscribe);
  socket.on('disconnect', onDisconnect);
  socket.on('fleet:location', onLocation);
  socket.on('fleet:agent_status', onStatus);
  if (socket.connected) subscribe();

  // The shared socket stops retrying after 5 attempts (e.g. backend cold start): keep trying
  const retry = window.setInterval(() => {
    if (!socket.connected) chatService.connect();
  }, 30_000);

  return () => {
    window.clearInterval(retry);
    socket.emit('fleet:unsubscribe');
    socket.off('connect', subscribe);
    socket.off('disconnect', onDisconnect);
    socket.off('fleet:location', onLocation);
    socket.off('fleet:agent_status', onStatus);
  };
};

const startGuestSimulation = () => {
  window.setTimeout(() => fleetListeners.forEach((l) => l.onConnection?.(true)), 0);
  guestTimer = window.setInterval(() => {
    const events = locationSimulator.tick();
    fleetListeners.forEach((l) => events.forEach((e) => l.onLocation?.(e)));
  }, locationSimulator.TICK_MS);
  return () => {
    if (guestTimer) window.clearInterval(guestTimer);
    guestTimer = null;
  };
};

export const locationService = {
  /** Live Map: all agents the user may see (Admin: business, Manager: their teams). */
  async getFleet(): Promise<FleetAgent[]> {
    if (isGuestSession()) return locationSimulator.fleet();
    const res = await api.get<ApiResponse<FleetAgent[]>>(API_ENDPOINTS.AGENTS.LOCATIONS);
    return res.data.data || [];
  },

  async getAgentLocation(agentId: string): Promise<FleetAgent | null> {
    if (isGuestSession()) return locationSimulator.fleet().find((a) => a.agentId === agentId) || null;
    const res = await api.get<ApiResponse<FleetAgent>>(API_ENDPOINTS.AGENTS.LOCATION(agentId));
    return res.data.data || null;
  },

  /** Route breadcrumbs, default the last 12 hours (max 48 h). */
  async getAgentHistory(agentId: string, from?: Date, to?: Date): Promise<AgentRouteHistory> {
    const toDate = to || new Date();
    const fromDate = from || new Date(toDate.getTime() - 12 * 60 * 60 * 1000);
    if (isGuestSession()) {
      return locationSimulator.history(agentId, fromDate.toISOString(), toDate.toISOString());
    }
    const res = await api.get<ApiResponse<AgentRouteHistory>>(API_ENDPOINTS.AGENTS.LOCATION_HISTORY(agentId), {
      params: { from: fromDate.toISOString(), to: toDate.toISOString() },
    });
    return res.data.data;
  },

  /** Live updates for dashboards. Returns an unsubscribe function. */
  subscribeFleet(listener: FleetSubscription): () => void {
    fleetListeners.add(listener);
    if (fleetListeners.size === 1) {
      fleetSocketCleanup = isGuestSession() ? startGuestSimulation() : startFleetSocket();
    } else {
      listener.onConnection?.(isGuestSession() || Boolean(chatService.connect()?.connected));
    }
    return () => {
      fleetListeners.delete(listener);
      if (fleetListeners.size === 0) {
        fleetSocketCleanup?.();
        fleetSocketCleanup = null;
      }
    };
  },

  /**
   * Agent phone -> server. Socket first (fast, already open); REST if the socket is down.
   */
  async sendLocation(points: SendLocationPoint[]): Promise<SendLocationResult> {
    if (isGuestSession()) return { ok: true, onDuty: true };
    const socket = chatService.connect();

    if (socket?.connected) {
      try {
        const ack = await socket
          .timeout(8000)
          .emitWithAck('location:update', { points }) as {
            ok: boolean;
            onDuty?: boolean;
            status?: string | number;
            error?: string;
          };
        if (ack.ok) return { ok: true, onDuty: ack.onDuty !== false, status: ack.status as string };
        const code = Number(ack.status) || 500;
        return { ok: false, retry: code >= 500, error: ack.error || 'Could not send location', status: code };
      } catch {
        // timed out: fall through to REST
      }
    }

    try {
      const res = await api.post<ApiResponse<{ onDuty: boolean; status: string }>>(
        API_ENDPOINTS.AGENTS.MY_LOCATION,
        { points }
      );
      return { ok: true, onDuty: res.data.data?.onDuty !== false, status: res.data.data?.status };
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number; data?: { message?: string } } })?.response?.status;
      const message =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'No connection';
      if (status === 409) return { ok: true, onDuty: false };
      return { ok: false, retry: !status || status >= 500, error: message, status };
    }
  },

  /** Customer tracking page (no login). */
  async getPublicLocation(trackingToken: string): Promise<{ visible: boolean; location: PublicCourierLocation | null }> {
    const res = await publicApi.get<{ data: { visible: boolean; location: PublicCourierLocation | null } }>(
      API_ENDPOINTS.TRACKING.LOCATION(trackingToken)
    );
    return res.data.data || { visible: false, location: null };
  },
};

export default locationService;
