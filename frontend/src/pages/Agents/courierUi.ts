import type { ComponentType } from 'react';
import { Bike, Scooter, Truck, Van } from 'lucide-react';
import type { Agent, AgentStatus, VehicleType } from '../../types/agent';

export const VEHICLE_ICON: Record<VehicleType, ComponentType<{ className?: string }>> = {
  Bike,
  Scooter,
  Van,
  Truck,
};

/** Courier status → label, chip tint and dot colour (v3 design) */
export const COURIER_STATUS: Record<AgentStatus, { label: string; chip: string; dot: string }> = {
  'On Delivery': { label: 'On delivery', chip: 'bg-[rgb(200_240_90/0.12)] text-lime', dot: '#C8F05A' },
  Active: { label: 'Available', chip: 'bg-[rgb(90_180_255/0.14)] text-info-ink', dot: '#5AB4FF' },
  'Off Duty': { label: 'Off duty', chip: 'bg-[rgb(139_152_169/0.16)] text-ink-2', dot: '#8B98A9' },
  Inactive: { label: 'Inactive', chip: 'bg-[rgb(74_85_102/0.3)] text-muted', dot: '#4A5566' },
};

const AVATAR_COLORS = ['#C8F05A', '#7CC4FF', '#B9A5FF', '#FFB570', '#7EE0C3', '#FF8F8F'];

/** Same colour for the same courier everywhere, whatever the sort order. */
export const avatarColorFor = (id: string): string => {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length];
};

export const initialsOf = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('') || '?';

/** Delivered ÷ (delivered + failed), in %. null when nothing has finished yet. */
export const successRate = (a: Pick<Agent, 'completedDeliveriesCount' | 'failedDeliveriesCount'>): number | null => {
  const finished = a.completedDeliveriesCount + a.failedDeliveriesCount;
  return finished > 0 ? (a.completedDeliveriesCount / finished) * 100 : null;
};

export const successBarColor = (rate: number): string =>
  rate >= 97 ? '#C8F05A' : rate >= 95 ? '#5AB4FF' : '#FF9F43';
