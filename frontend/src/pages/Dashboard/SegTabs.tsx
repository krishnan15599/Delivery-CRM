import React, { useRef } from 'react';
import { cn } from '../../utils/cn';

export interface SegTabItem<T extends string> {
  id: T;
  label: string;
  count?: number;
}

interface SegTabsProps<T extends string> {
  items: SegTabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  'aria-label': string;
  /** id of the panel the tabs filter */
  controls?: string;
  className?: string;
}

/** v3 pill segmented control (lime selected tab). Arrow keys / Home / End move between tabs. */
export function SegTabs<T extends string>({
  items,
  value,
  onChange,
  controls,
  className,
  ...rest
}: SegTabsProps<T>) {
  const listRef = useRef<HTMLDivElement>(null);

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const i = items.findIndex((t) => t.id === value);
    let next = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % items.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + items.length) % items.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = items.length - 1;
    if (next < 0) return;
    e.preventDefault();
    onChange(items[next].id);
    listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={rest['aria-label']}
      onKeyDown={onKeyDown}
      className={cn('seg-tabs', className)}
    >
      {items.map((t) => {
        const selected = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={controls}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(t.id)}
            className={cn(
              'min-h-[36px] px-[12px] rounded-[9px] text-[13px] flex items-center gap-[6px] cursor-pointer transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-brand-300',
              selected ? 'bg-lime text-on-brand font-semibold' : 'text-[#A3AFBF] hover:text-ink'
            )}
          >
            {t.label}
            {t.count !== undefined && <span className="text-[11px] opacity-75 tabular-nums">{t.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export default SegTabs;
