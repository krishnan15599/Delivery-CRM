import React from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../../utils/cn';

export interface KpiTileProps {
  label: string;
  value: React.ReactNode;
  sub: React.ReactNode;
  /** Rise-in delay, so a row of tiles cascades */
  delayMs?: number;
  /** Makes the whole tile a link */
  to?: string;
  valueClassName?: string;
}

/** Summary tile from the v3 design: label, big number, one line of context. */
export const KpiTile: React.FC<KpiTileProps> = ({ label, value, sub, delayMs = 0, to, valueClassName }) => {
  const body = (
    <>
      <div className="text-[13px] text-muted">{label}</div>
      <div
        className={cn(
          'font-head text-[30px] font-semibold tracking-[-0.02em] leading-tight mt-2 truncate',
          valueClassName || 'text-ink'
        )}
      >
        {value}
      </div>
      <div className="text-[12px] text-muted mt-1 truncate">{sub}</div>
    </>
  );
  const cls =
    'card-lift animate-rise block p-[18px] bg-surface border border-line rounded-2xl min-w-0 outline-none focus-visible:ring-4 focus-visible:ring-brand-100';
  return to ? (
    <Link to={to} className={cls} style={{ animationDelay: `${delayMs}ms` }}>
      {body}
    </Link>
  ) : (
    <div className={cls} style={{ animationDelay: `${delayMs}ms` }}>
      {body}
    </div>
  );
};

export default KpiTile;
