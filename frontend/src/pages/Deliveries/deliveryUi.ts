/**
 * Shared look-up tables and formatters for the Deliveries pages (v3 design).
 * Class strings are written out in full so Tailwind picks them up.
 */
import { useEffect } from 'react';
import { usePageMeta, type Crumb } from '../../context/PageMetaContext';
import type { DeliveryStatus, PaymentStatus } from '../../types/delivery';

export const ALL_STATUSES: DeliveryStatus[] = [
  'Order Created',
  'Received at Hub',
  'Ready for Dispatch',
  'Assigned',
  'Picked Up',
  'Out for Delivery',
  'Delivered',
  'Failed',
  'Returned to Hub',
  'Returned to Merchant',
];

export type StageKey = 'all' | 'pre' | 'transit' | 'done' | 'exc';

export interface Stage {
  key: StageKey;
  label: string;
  /** Dot / bar colour */
  color: string;
  statuses: DeliveryStatus[];
}

/** Lifecycle stages shown as filter cards on the Deliveries page */
export const STAGES: Stage[] = [
  { key: 'all', label: 'All shipments', color: '#E6EDF3', statuses: [] },
  {
    key: 'pre',
    label: 'Pre-dispatch',
    color: '#8B98A9',
    statuses: ['Order Created', 'Received at Hub', 'Ready for Dispatch'],
  },
  { key: 'transit', label: 'In transit', color: '#5AB4FF', statuses: ['Assigned', 'Picked Up', 'Out for Delivery'] },
  { key: 'done', label: 'Delivered', color: '#C8F05A', statuses: ['Delivered'] },
  { key: 'exc', label: 'Exceptions', color: '#FF9F43', statuses: ['Failed', 'Returned to Hub', 'Returned to Merchant'] },
];

/** Board columns use a darker grey for pre-dispatch, as in the design */
export const BOARD_COLOR: Record<Exclude<StageKey, 'all'>, string> = {
  pre: '#3A4757',
  transit: '#5AB4FF',
  done: '#C8F05A',
  exc: '#FF9F43',
};

export const stageOf = (status: string | undefined | null): Exclude<StageKey, 'all'> | null => {
  const s = (status || '').toLowerCase();
  for (const stage of STAGES) {
    if (stage.key === 'all') continue;
    if (stage.statuses.some((x) => x.toLowerCase() === s)) return stage.key as Exclude<StageKey, 'all'>;
  }
  return null;
};

export interface Tone {
  /** Chip background + text */
  chip: string;
  /** Solid colour (dots, bars) */
  hex: string;
  /** Text colour class */
  text: string;
}

const TONES = {
  lime: { chip: 'bg-[rgb(200_240_90/0.12)] text-lime', hex: '#C8F05A', text: 'text-lime' },
  info: { chip: 'bg-[rgb(90_180_255/0.14)] text-info-ink', hex: '#5AB4FF', text: 'text-info-ink' },
  violet: { chip: 'bg-[rgb(167_139_250/0.16)] text-violet-ink', hex: '#A78BFA', text: 'text-violet-ink' },
  warn: { chip: 'bg-[rgb(255_159_67/0.15)] text-warn-ink', hex: '#FF9F43', text: 'text-warn-ink' },
  danger: { chip: 'bg-[rgb(255_107_107/0.15)] text-danger-ink', hex: '#FF6B6B', text: 'text-danger-ink' },
  neutral: { chip: 'bg-[rgb(139_152_169/0.16)] text-ink-2', hex: '#8B98A9', text: 'text-ink-2' },
} satisfies Record<string, Tone>;

export const statusTone = (status: string | undefined | null): Tone => {
  switch ((status || '').toLowerCase()) {
    case 'delivered':
      return TONES.lime;
    case 'out for delivery':
      return TONES.info;
    case 'assigned':
    case 'picked up':
      return TONES.violet;
    case 'failed':
      return TONES.danger;
    case 'returned to hub':
    case 'returned to merchant':
      return TONES.warn;
    default:
      return TONES.neutral;
  }
};

/** Statuses where the parcel is moving right now (header dot blinks) */
export const isLiveStatus = (status: string) =>
  ['assigned', 'picked up', 'out for delivery'].includes(status.toLowerCase());

export const paymentTone = (payment: PaymentStatus | string | undefined): Tone => {
  const p = (payment || '').toLowerCase();
  if (p === 'paid') return TONES.lime;
  if (p === 'failed') return TONES.danger;
  return TONES.warn;
};

export const paymentLabel = (payment: PaymentStatus | string | undefined) => {
  const p = (payment || 'pending').toLowerCase();
  return p.charAt(0).toUpperCase() + p.slice(1);
};

/** Avatar fills from the design, picked by name so a courier keeps one colour */
const AVATAR_FILLS = ['#C8F05A', '#7CC4FF', '#B9A5FF', '#FFB570', '#7EE0C3', '#FF8F8F'];
export const avatarFill = (name: string) => {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR_FILLS[h % AVATAR_FILLS.length];
};

export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('') || '?';

export const formatINR = (n: number | undefined | null) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

const parseDate = (v: string | Date | undefined | null): Date | null => {
  if (!v) return null;
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
  const s = String(v).trim();
  // A bare date is a calendar day: read it in local time, not as UTC midnight
  const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const d = ymd ? new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3])) : new Date(s);
  return isNaN(d.getTime()) ? null : d;
};

/** "18 Dec" (adds the year when it is not this year). Unknown formats are shown as they are. */
export const formatDay = (v: string | Date | undefined | null): string => {
  const d = parseDate(v);
  if (!d) return v ? String(v) : '—';
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
};

/** "18 Dec 14:15" */
export const formatStamp = (v: string | Date | undefined | null): string => {
  const d = parseDate(v);
  if (!d) return v ? String(v) : '—';
  const hasTime = !(typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()));
  const time = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
  return hasTime ? `${formatDay(d)} ${time}` : formatDay(d);
};

/** Registers breadcrumbs in the top bar, the same way <PageHeader> does. */
export const usePageCrumbs = (crumbs: Crumb[] | null) => {
  const setCrumbs = usePageMeta()?.setCrumbs;
  const key = crumbs ? JSON.stringify(crumbs) : '';
  useEffect(() => {
    if (!setCrumbs) return;
    setCrumbs(key ? (JSON.parse(key) as Crumb[]) : null);
    return () => setCrumbs(null);
  }, [setCrumbs, key]);
};

/** Card recipe from the design */
export const CARD = 'bg-surface border border-line rounded-2xl p-[22px]';
export const CARD_TITLE = 'font-head text-[18px] font-semibold text-ink leading-snug';
export const CARD_SUB = 'text-[12px] text-muted mt-1';
