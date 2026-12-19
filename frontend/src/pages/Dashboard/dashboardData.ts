import type { DeliveryStatus } from '../../types/delivery';
import type { AgentStatus } from '../../types/agent';

/** Status groups used by the pipeline, the KPIs and the shipments tabs */
export type StatusGroup = 'pre' | 'transit' | 'done' | 'exc';

export const PIPELINE: { status: DeliveryStatus; label: string; group: StatusGroup }[] = [
  { status: 'Order Created', label: 'Order created', group: 'pre' },
  { status: 'Received at Hub', label: 'At hub', group: 'pre' },
  { status: 'Ready for Dispatch', label: 'Ready to dispatch', group: 'pre' },
  { status: 'Assigned', label: 'Assigned', group: 'transit' },
  { status: 'Picked Up', label: 'Picked up', group: 'transit' },
  { status: 'Out for Delivery', label: 'Out for delivery', group: 'transit' },
  { status: 'Delivered', label: 'Delivered', group: 'done' },
  { status: 'Failed', label: 'Failed', group: 'exc' },
  { status: 'Returned to Hub', label: 'Back at hub', group: 'exc' },
  { status: 'Returned to Merchant', label: 'To merchant', group: 'exc' },
];

const GROUP_BY_STATUS = new Map<string, StatusGroup>(PIPELINE.map((p) => [p.status, p.group]));

/** Unknown/legacy statuses count as pre-dispatch */
export const groupOf = (status: string): StatusGroup => GROUP_BY_STATUS.get(status) ?? 'pre';

export const GROUP_META: Record<StatusGroup, { label: string; bar: string; text: string; ring: string }> = {
  pre: { label: 'Pre-dispatch', bar: '#3A4757', text: 'text-ink-2', ring: 'rgb(139 152 169 / 0.16)' },
  transit: { label: 'In transit', bar: '#5AB4FF', text: 'text-info-ink', ring: 'rgb(90 180 255 / 0.14)' },
  done: { label: 'Done', bar: '#C8F05A', text: 'text-lime', ring: 'rgb(200 240 90 / 0.12)' },
  exc: { label: 'Exceptions', bar: '#FF9F43', text: 'text-warn-ink', ring: 'rgb(255 159 67 / 0.14)' },
};

/** Fleet status colours (design legend) */
export const AGENT_STATUS_META: Record<AgentStatus, { label: string; color: string }> = {
  'On Delivery': { label: 'On delivery', color: '#C8F05A' },
  Active: { label: 'Available', color: '#5AB4FF' },
  'Off Duty': { label: 'Off duty', color: '#8B98A9' },
  Inactive: { label: 'Inactive', color: '#4A5566' },
};

export const AVATAR_COLORS = ['#C8F05A', '#7CC4FF', '#B9A5FF', '#FFB570', '#7EE0C3', '#FF8F8F'];

/** Stable avatar colour per id */
export const avatarColor = (key: string) => {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
};

export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('') || '?';

/**
 * Parses the date formats the app stores: ISO strings, plain `YYYY-MM-DD` (local day) and the
 * demo data's `YYYY-MM-DD hh:mm AM`.
 */
export const parseWhen = (value: string | Date | null | undefined): Date | null => {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const plain = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (plain) return new Date(Number(plain[1]), Number(plain[2]) - 1, Number(plain[3]));
  const ampm = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(value);
  if (ampm) {
    let h = Number(ampm[4]) % 12;
    if (ampm[6].toUpperCase() === 'PM') h += 12;
    return new Date(Number(ampm[1]), Number(ampm[2]) - 1, Number(ampm[3]), h, Number(ampm[5]));
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

export const localDayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const formatInr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

export const formatClock = (d: Date) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

export const formatDayMonth = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** "Today 14:15" or "17 Dec 12:00" */
export const formatUpdated = (d: Date, now: Date) =>
  `${localDayKey(d) === localDayKey(now) ? 'Today' : formatDayMonth(d)} ${formatClock(d)}`;
