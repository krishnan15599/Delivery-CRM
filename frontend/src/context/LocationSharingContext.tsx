/**
 * Agent phones: share GPS while ON DUTY (Onfleet model).
 *
 *  - Off duty            -> nothing is collected or sent.
 *  - On duty, no consent -> asks once (what is shared, with whom) before the browser prompt.
 *  - On duty             -> watchPosition; sends every 5 s while moving, every 30 s standing
 *                           still; keeps up to 50 points while offline and sends them later.
 *
 * Browsers pause GPS when the app is in the background or the screen is off, so we keep
 * the screen awake (Wake Lock) while on duty and tell the agent to keep the app open.
 * True background tracking needs a native app wrapper (see docs/live-location-tracking.md).
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { agentService } from '../services/agentService';
import { chatService } from '../services/chatService';
import { locationService, type SendLocationPoint } from '../services/locationService';
import { LOCATION_SETTINGS, shouldSendFix } from '../utils/geo';
import type { AgentStatus } from '../types/agent';
import type { AgentLivePosition, GeoPoint } from '../types/location';

export type SharingState =
  | 'inactive' // not an agent, or off duty
  | 'needs-consent' // on duty, agent has not said yes yet
  | 'starting' // waiting for the first GPS fix
  | 'live'
  | 'paused' // app in background
  | 'blocked' // location permission denied
  | 'unsupported' // no GPS / not https
  | 'error';

export interface LocationSharingValue {
  /** True for agent logins (the only role that shares location) */
  enabled: boolean;
  dutyStatus: AgentStatus | null;
  onDuty: boolean;
  state: SharingState;
  lastFix: AgentLivePosition | null;
  lastSentAt: number | null;
  queued: number;
  error: string | null;
  updatingDuty: boolean;
  hasConsent: boolean;
  setDuty: (onDuty: boolean) => Promise<void>;
  giveConsent: () => void;
}

const LocationSharingContext = createContext<LocationSharingValue | null>(null);

const ON_DUTY: AgentStatus[] = ['Active', 'On Delivery'];
const RETRY_AFTER_FAILURE_MS = 15_000;
const consentKey = (agentId: string) => `dcrm.locationConsent.${agentId}`;

const readConsent = (agentId: string | null | undefined) => {
  if (!agentId) return false;
  try {
    return localStorage.getItem(consentKey(agentId)) === '1';
  } catch {
    return false;
  }
};

type WakeLockSentinelLike = { release: () => Promise<void> };
type BatteryLike = { level: number; addEventListener: (t: string, cb: () => void) => void };

export const LocationSharingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, role, isGuest } = useAuth();
  const agentId = role === 'Agent' && !isGuest ? user?.agentId || null : null;
  const enabled = Boolean(agentId);

  const [dutyStatus, setDutyStatus] = useState<AgentStatus | null>(null);
  const [hasConsent, setHasConsent] = useState(() => readConsent(agentId));
  const [state, setState] = useState<SharingState>('inactive');
  const [lastFix, setLastFix] = useState<AgentLivePosition | null>(null);
  const [lastSentAt, setLastSentAt] = useState<number | null>(null);
  const [queued, setQueued] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [updatingDuty, setUpdatingDuty] = useState(false);

  const onDuty = Boolean(dutyStatus && ON_DUTY.includes(dutyStatus));

  const queueRef = useRef<SendLocationPoint[]>([]);
  const lastQueuedRef = useRef<{ point: GeoPoint; at: number } | null>(null);
  const sendingRef = useRef(false);
  const retryAtRef = useRef(0);
  const batteryRef = useRef<number | null>(null);

  useEffect(() => {
    setHasConsent(readConsent(agentId));
  }, [agentId]);

  // Current duty status from the server
  useEffect(() => {
    if (!agentId) {
      setDutyStatus(null);
      return;
    }
    let active = true;
    agentService
      .getAgentById(agentId)
      .then((agent) => {
        if (active && agent) setDutyStatus(agent.status);
      })
      .catch(() => {
        /* header shows "off duty" until the next try */
      });
    return () => {
      active = false;
    };
  }, [agentId]);

  // Battery level (Chrome on Android), sent with each fix
  useEffect(() => {
    if (!enabled) return;
    const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryLike> };
    nav
      .getBattery?.()
      .then((battery) => {
        const update = () => {
          batteryRef.current = Math.round(battery.level * 100);
        };
        update();
        battery.addEventListener('levelchange', update);
      })
      .catch(() => {});
  }, [enabled]);

  const flush = useCallback(async (force = false) => {
    if (sendingRef.current || queueRef.current.length === 0) return;
    if (!force && Date.now() < retryAtRef.current) return;
    sendingRef.current = true;
    const batch = queueRef.current.slice(0, LOCATION_SETTINGS.MAX_QUEUE);
    try {
      const result = await locationService.sendLocation(batch);
      if (result.ok) {
        queueRef.current = queueRef.current.slice(batch.length);
        retryAtRef.current = 0;
        setLastSentAt(Date.now());
        setError(null);
        if (!result.onDuty) {
          // Dispatcher took the agent off duty: stop sharing
          queueRef.current = [];
          setDutyStatus((result.status as AgentStatus) || 'Off Duty');
        }
      } else if (result.retry) {
        retryAtRef.current = Date.now() + RETRY_AFTER_FAILURE_MS;
        setError('No connection. Your route is saved and will be sent when you are back online.');
      } else {
        queueRef.current = queueRef.current.slice(batch.length);
        if (result.status !== 429) setError(result.error);
      }
    } finally {
      setQueued(queueRef.current.length);
      sendingRef.current = false;
    }
  }, []);

  // GPS while tracking
  useEffect(() => {
    if (!enabled) {
      setState('inactive');
      return;
    }
    if (!onDuty) {
      setState('inactive');
      queueRef.current = [];
      lastQueuedRef.current = null;
      setQueued(0);
      return;
    }
    if (!hasConsent) {
      setState('needs-consent');
      return;
    }
    if (!('geolocation' in navigator) || !window.isSecureContext) {
      setState('unsupported');
      setError('This browser cannot share GPS. Open the app over https in Chrome or Safari.');
      return;
    }

    let disposed = false;
    setState(document.visibilityState === 'hidden' ? 'paused' : 'starting');
    setError(null);

    const onPosition = (pos: GeolocationPosition) => {
      if (disposed) return;
      const { latitude, longitude, accuracy, heading, speed } = pos.coords;
      const fix: AgentLivePosition = {
        lat: latitude,
        lng: longitude,
        accuracyM: Number.isFinite(accuracy) ? Math.round(accuracy) : null,
        heading: heading !== null && Number.isFinite(heading) ? Math.round(heading) : null,
        speedMps: speed !== null && Number.isFinite(speed) ? speed : null,
        batteryPct: batteryRef.current,
        recordedAt: new Date(pos.timestamp || Date.now()).toISOString(),
      };
      setLastFix(fix);
      setState(document.visibilityState === 'hidden' ? 'paused' : 'live');

      const now = Date.now();
      if (shouldSendFix(lastQueuedRef.current, fix, now)) {
        lastQueuedRef.current = { point: fix, at: now };
        queueRef.current.push({
          lat: fix.lat,
          lng: fix.lng,
          accuracy: fix.accuracyM,
          heading: fix.heading,
          speed: fix.speedMps,
          battery: fix.batteryPct,
          recordedAt: fix.recordedAt,
        });
        if (queueRef.current.length > LOCATION_SETTINGS.MAX_QUEUE) {
          queueRef.current = queueRef.current.slice(-LOCATION_SETTINGS.MAX_QUEUE);
        }
        setQueued(queueRef.current.length);
        void flush();
      }
    };

    const onError = (err: GeolocationPositionError) => {
      if (disposed) return;
      if (err.code === err.PERMISSION_DENIED) {
        setState('blocked');
        setError('Location is blocked. Allow location for this site in your browser settings.');
      } else if (err.code === err.POSITION_UNAVAILABLE) {
        setError('Cannot get a GPS signal. Move near a window or open sky.');
      }
      // TIMEOUT: keep waiting, watchPosition keeps trying
    };

    const options: PositionOptions = { enableHighAccuracy: true, maximumAge: 5_000, timeout: 30_000 };
    const watchId = navigator.geolocation.watchPosition(onPosition, onError, options);

    // watchPosition is quiet while standing still: ask for a fresh fix every 30 s
    const heartbeat = window.setInterval(() => {
      navigator.geolocation.getCurrentPosition(onPosition, () => {}, {
        enableHighAccuracy: true,
        maximumAge: 10_000,
        timeout: 20_000,
      });
      void flush();
    }, LOCATION_SETTINGS.HEARTBEAT_MS);

    // Keep the screen on while on duty (GPS stops when the screen locks)
    let wakeLock: WakeLockSentinelLike | null = null;
    const requestWakeLock = async () => {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
      };
      try {
        if (nav.wakeLock && document.visibilityState === 'visible' && !wakeLock) {
          wakeLock = await nav.wakeLock.request('screen');
          if (disposed) void wakeLock.release();
        }
      } catch {
        /* low battery mode or not allowed: fine */
      }
    };
    void requestWakeLock();

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        setState('paused');
        wakeLock = null; // the browser releases it
      } else {
        setState('starting');
        void requestWakeLock();
        navigator.geolocation.getCurrentPosition(onPosition, onError, options);
        void flush(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    // Send what was saved offline as soon as the connection is back
    const socket = chatService.connect();
    const onReconnect = () => void flush(true);
    socket?.on('connect', onReconnect);
    window.addEventListener('online', onReconnect);

    // Permission changed in browser settings while the app is open
    let permissionStatus: PermissionStatus | null = null;
    navigator.permissions
      ?.query({ name: 'geolocation' as PermissionName })
      .then((status) => {
        if (disposed) return;
        permissionStatus = status;
        if (status.state === 'denied') {
          setState('blocked');
          setError('Location is blocked. Allow location for this site in your browser settings.');
        }
        status.onchange = () => {
          if (status.state === 'granted') {
            setError(null);
            navigator.geolocation.getCurrentPosition(onPosition, onError, options);
          } else if (status.state === 'denied') {
            setState('blocked');
          }
        };
      })
      .catch(() => {});

    return () => {
      disposed = true;
      navigator.geolocation.clearWatch(watchId);
      window.clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onReconnect);
      socket?.off('connect', onReconnect);
      if (permissionStatus) permissionStatus.onchange = null;
      if (wakeLock) void wakeLock.release().catch(() => {});
    };
  }, [enabled, onDuty, hasConsent, flush]);

  const giveConsent = useCallback(() => {
    if (!agentId) return;
    try {
      localStorage.setItem(consentKey(agentId), '1');
    } catch {
      /* private mode: consent lasts for this session */
    }
    setHasConsent(true);
  }, [agentId]);

  const setDuty = useCallback(
    async (goOnDuty: boolean) => {
      if (!agentId) return;
      setUpdatingDuty(true);
      try {
        const updated = await agentService.updateAgentStatus(agentId, goOnDuty ? 'Active' : 'Off Duty');
        setDutyStatus(updated.status);
        if (!goOnDuty) {
          setLastFix(null);
          setLastSentAt(null);
          setError(null);
        }
      } finally {
        setUpdatingDuty(false);
      }
    },
    [agentId]
  );

  const value = useMemo<LocationSharingValue>(
    () => ({
      enabled,
      dutyStatus,
      onDuty,
      state,
      lastFix,
      lastSentAt,
      queued,
      error,
      updatingDuty,
      hasConsent,
      setDuty,
      giveConsent,
    }),
    [enabled, dutyStatus, onDuty, state, lastFix, lastSentAt, queued, error, updatingDuty, hasConsent, setDuty, giveConsent]
  );

  return <LocationSharingContext.Provider value={value}>{children}</LocationSharingContext.Provider>;
};

/** null outside the dashboard layout */
export const useLocationSharing = () => useContext(LocationSharingContext);
