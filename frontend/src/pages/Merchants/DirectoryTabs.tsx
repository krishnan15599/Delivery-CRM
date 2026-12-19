import React from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../../utils/cn';

/**
 * "Merchants · N | Customers · N" pill switch from the v3 "Merchants & customers" design.
 * The two directories are separate routes, so these are links, not tabs.
 */
export interface DirectoryTabsProps {
  active: 'merchants' | 'customers';
  merchantCount?: number;
  customerCount?: number;
  className?: string;
}

const items = [
  { id: 'merchants' as const, label: 'Merchants', path: '/merchants' },
  { id: 'customers' as const, label: 'Customers', path: '/customers' },
];

export const DirectoryTabs: React.FC<DirectoryTabsProps> = ({
  active,
  merchantCount,
  customerCount,
  className = '',
}) => (
  <nav aria-label="Directory" className={cn('seg-tabs w-fit', className)}>
    {items.map((item) => {
      const selected = item.id === active;
      const count = item.id === 'merchants' ? merchantCount : customerCount;
      return (
        <Link
          key={item.id}
          to={item.path}
          aria-current={selected ? 'page' : undefined}
          className={cn(
            'min-h-[38px] px-[16px] rounded-[9px] text-[13px] flex items-center transition-colors outline-none focus-visible:ring-4 focus-visible:ring-brand-100',
            selected ? 'bg-lime text-on-brand font-semibold' : 'text-[#A3AFBF] hover:text-ink'
          )}
        >
          {item.label}
          {count !== undefined && <span className="ml-1">· {count}</span>}
        </Link>
      );
    })}
  </nav>
);

export default DirectoryTabs;
