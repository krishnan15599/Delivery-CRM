import React from 'react';
import { cn } from '../../utils/cn';

export interface TabItem {
  id: string;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  count?: number | string;
  disabled?: boolean;
}

export interface TabsProps {
  items: TabItem[];
  activeTab: string;
  onChange: (tabId: string) => void;
  variant?: 'underline' | 'pills' | 'segmented';
  size?: 'sm' | 'md';
  className?: string;
}

export const Tabs: React.FC<TabsProps> = ({
  items,
  activeTab,
  onChange,
  variant = 'underline',
  size = 'md',
  className = '',
}) => {
  if (variant === 'segmented') {
    return (
      <div
        className={cn(
          'inline-flex p-1 bg-canvas border border-line rounded-xl gap-1 select-none',
          className
        )}
        role="tablist"
      >
        {items.map((tab) => {
          const isActive = tab.id === activeTab;
          const IconComp = tab.icon;

          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              disabled={tab.disabled}
              onClick={() => onChange(tab.id)}
              className={cn(
                'flex items-center gap-2 rounded-lg font-semibold transition-all cursor-pointer',
                size === 'sm' ? 'px-3 h-8 text-[12px]' : 'px-4 h-9 text-[13px]',
                isActive
                  ? 'bg-white text-ink shadow-sm'
                  : 'text-muted hover:text-ink',
                tab.disabled ? 'opacity-40 cursor-not-allowed' : ''
              )}
            >
              {IconComp && <IconComp className="w-4 h-4 shrink-0" />}
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={cn(
                    'text-[11px] px-1.5 py-0.2 rounded-full font-semibold',
                    isActive
                      ? 'bg-brand-50 text-brand-700'
                      : 'bg-line text-muted'
                  )}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  if (variant === 'pills') {
    return (
      <div className={cn('flex items-center gap-1.5 select-none overflow-x-auto', className)} role="tablist">
        {items.map((tab) => {
          const isActive = tab.id === activeTab;
          const IconComp = tab.icon;

          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              disabled={tab.disabled}
              onClick={() => onChange(tab.id)}
              className={cn(
                'flex items-center gap-2 rounded-full font-semibold transition-colors cursor-pointer whitespace-nowrap',
                size === 'sm' ? 'px-3 h-8 text-[12px]' : 'px-4 h-9 text-[13px]',
                isActive
                  ? 'bg-brand-600 text-white shadow-xs'
                  : 'bg-white hover:bg-panel text-muted hover:text-ink border border-line',
                tab.disabled ? 'opacity-40 cursor-not-allowed' : ''
              )}
            >
              {IconComp && <IconComp className="w-4 h-4 shrink-0" />}
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={cn(
                    'text-[11px] px-1.5 py-0.2 rounded-full font-semibold',
                    isActive ? 'bg-white/20 text-white' : 'bg-canvas text-muted'
                  )}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  // Default: underline variant
  return (
    <div className={cn('select-none overflow-x-auto max-w-full', className)}>
      <nav className="inline-flex items-center gap-1 p-1 rounded-xl bg-canvas border border-line" role="tablist">
        {items.map((tab) => {
          const isActive = tab.id === activeTab;
          const IconComp = tab.icon;

          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              disabled={tab.disabled}
              onClick={() => onChange(tab.id)}
              className={cn(
                'flex items-center gap-2 rounded-lg font-semibold transition-all px-3.5 cursor-pointer whitespace-nowrap',
                size === 'sm' ? 'h-8 text-[12px]' : 'h-9 text-[13px]',
                isActive
                  ? 'bg-white text-brand-700 shadow-sm'
                  : 'text-muted hover:text-ink hover:bg-white/60',
                tab.disabled ? 'opacity-40 cursor-not-allowed' : ''
              )}
            >
              {IconComp && <IconComp className="w-4 h-4 shrink-0" />}
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={cn(
                    'text-[11px] px-2 py-0.5 rounded-full font-semibold',
                    isActive
                      ? 'bg-brand-50 text-brand-700'
                      : 'bg-line text-muted'
                  )}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
};
