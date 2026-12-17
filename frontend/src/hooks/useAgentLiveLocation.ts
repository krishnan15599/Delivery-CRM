import { useEffect, useState } from 'react';
import { locationService } from '../services/locationService';
import { applyFleetLocation, applyFleetStatus } from '../utils/geo';
import type { FleetAgent } from '../types/location';

/**
 * One agent's latest position, kept live over the socket (Admin / Manager screens).
 * Pass null to do nothing.
 */
export const useAgentLiveLocation = (agentId: string | null | undefined) => {
  const [agent, setAgent] = useState<FleetAgent | null>(null);
  const [loading, setLoading] = useState(Boolean(agentId));
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setAgent(null);
    setError(null);
    if (!agentId) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    locationService
      .getAgentLocation(agentId)
      .then((data) => active && setAgent(data))
      .catch(() => active && setError('Could not load the live location.'))
      .finally(() => active && setLoading(false));

    const unsubscribe = locationService.subscribeFleet({
      onConnection: (live) => active && setConnected(live),
      onLocation: (evt) => {
        if (!active || evt.agentId !== agentId) return;
        setAgent((prev) => (prev ? applyFleetLocation(prev, evt) : prev));
        setNow(Date.now());
      },
      onStatus: (evt) => {
        if (!active || evt.agentId !== agentId) return;
        setAgent((prev) => (prev ? applyFleetStatus(prev, evt) : prev));
      },
    });

    const tick = window.setInterval(() => setNow(Date.now()), 5000);
    return () => {
      active = false;
      unsubscribe();
      window.clearInterval(tick);
    };
  }, [agentId]);

  return { agent, loading, error, connected, now };
};

export default useAgentLiveLocation;
