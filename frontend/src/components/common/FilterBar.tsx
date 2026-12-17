import React from 'react';
import { Filter, X, RotateCcw } from 'lucide-react';
import { cn } from '../../utils/cn';

export interface ActiveFilter {
  id: string;
  label: string;
  value: string;
}

export interface FilterBarProps {
  children?: React.ReactNode;
  activeFilters?: ActiveFilter[];
  onRemoveFilter?: (id: string) => void;
  onClearAll?: () => void;
  actions?: React.ReactNode;
  className?: string;
  totalResults?: number;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  children,
  activeFilters = [],
  onRemoveFilter,
  onClearAll,
  actions,
  className = '',
  totalResults,
}) => {
  const hasActiveFilters = activeFilters.length > 0;

  return (
    <div className={cn('flex flex-col gap-3 mb-4', className)}>
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Left side: Search and filters */}
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-muted mr-1 shrink-0">
            <Filter className="w-3.5 h-3.5" />
            <span>Filters:</span>
          </div>
          {children}
        </div>

        {/* Right side: Actions / Total count */}
        <div className="flex items-center gap-3 shrink-0 self-end sm:self-auto">
          {totalResults !== undefined && (
            <span className="text-[12px] text-muted hidden md:inline-block">
              Total: <strong className="font-semibold text-ink">{totalResults}</strong>
            </span>
          )}
          {actions}
        </div>
      </div>

      {/* Active filter badges / chips */}
      {hasActiveFilters && (
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-line">
          <span className="text-[12px] text-muted">Active filters:</span>
          {activeFilters.map((filter) => (
            <span
              key={filter.id}
              className="inline-flex items-center gap-1.5 bg-brand-50 text-brand-700 border border-brand-100 text-[12px] px-2.5 py-1 rounded-full"
            >
              <span className="font-semibold text-brand-800">{filter.label}:</span>
              <span>{filter.value}</span>
              {onRemoveFilter && (
                <button
                  type="button"
                  onClick={() => onRemoveFilter(filter.id)}
                  className="hover:bg-brand-100 p-0.5 rounded-full transition-colors text-brand-600 cursor-pointer"
                  title="Remove filter"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </span>
          ))}

          {onClearAll && (
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex items-center gap-1 text-[12px] font-medium text-muted hover:text-brand-700 transition-colors ml-2 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
