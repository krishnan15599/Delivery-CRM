import React, { useEffect, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronRight, Menu, Search } from 'lucide-react';
import { usePageMeta, type Crumb } from '../../context/PageMetaContext';
import { findNavItemForPath } from './navConfig';
import NotificationsMenu from './NotificationsMenu';
import UserMenu from './UserMenu';
import DutyToggle from '../../components/location/DutyToggle';

export interface HeaderProps {
  onToggleMobileMenu?: () => void;
  onOpenSearch?: () => void;
}

const SUBPAGE_LABELS: Record<string, string> = { new: 'New', add: 'New', edit: 'Edit' };

/** Breadcrumbs from the URL, for pages that don't pass their own to <PageHeader>. */
const crumbsFromPath = (pathname: string): Crumb[] => {
  const item = findNavItemForPath(pathname);
  if (!item) {
    const first = pathname.split('/').filter(Boolean)[0] ?? '';
    return first ? [{ label: first.charAt(0).toUpperCase() + first.slice(1).replace(/-/g, ' ') }] : [];
  }
  const crumbs: Crumb[] = [{ label: item.name, path: item.path }];
  const rest = pathname.slice(item.path.length).split('/').filter(Boolean);
  if (rest.length > 0) crumbs.push({ label: SUBPAGE_LABELS[rest[0]] ?? 'Details' });
  return crumbs;
};

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

export const Header: React.FC<HeaderProps> = ({ onToggleMobileMenu, onOpenSearch }) => {
  const { pathname } = useLocation();
  const pageCrumbs = usePageMeta()?.crumbs ?? null;

  const crumbs = useMemo(() => {
    if (pageCrumbs && pageCrumbs.length > 0) {
      // Pages list "Dashboard" first out of habit; sections aren't children of the dashboard.
      return pageCrumbs.length > 1 && pageCrumbs[0].label === 'Dashboard' ? pageCrumbs.slice(1) : pageCrumbs;
    }
    return crumbsFromPath(pathname);
  }, [pageCrumbs, pathname]);

  const current = crumbs[crumbs.length - 1]?.label;
  const SectionIcon = findNavItemForPath(pathname)?.icon;

  useEffect(() => {
    document.title = current ? `${current} · Delivery CRM` : 'Delivery CRM';
  }, [current]);

  return (
    <header className="h-[64px] shrink-0 flex items-center gap-2 sm:gap-3 px-3 sm:px-6 bg-white/70 backdrop-blur-md border-b border-line z-30">
      <button
        type="button"
        onClick={onToggleMobileMenu}
        className="md:hidden w-10 h-10 -ml-1 rounded-xl text-muted hover:text-ink hover:bg-canvas transition-colors cursor-pointer flex items-center justify-center"
        aria-label="Open menu"
      >
        <Menu className="w-5 h-5" />
      </button>

      {/* Where am I */}
      <nav aria-label="Breadcrumb" className="flex-1 min-w-0 flex items-center gap-3">
        {SectionIcon && (
          <span className="hidden sm:flex w-9 h-9 rounded-xl bg-brand-50 text-brand-600 border border-brand-100 items-center justify-center shrink-0">
            <SectionIcon className="w-[18px] h-[18px]" />
          </span>
        )}

        {/* Mobile: just the page name */}
        <div className="sm:hidden font-head font-bold text-[16px] text-ink truncate">{current}</div>

        <ol className="hidden sm:flex items-center gap-1.5 min-w-0 text-[13px]">
          {crumbs.map((c, i) => {
            const isLast = i === crumbs.length - 1;
            return (
              <li key={`${c.label}-${i}`} className={`flex items-center gap-1.5 ${isLast ? 'min-w-0' : 'shrink-0'}`}>
                {c.path && !isLast ? (
                  <Link
                    to={c.path}
                    className="font-medium text-muted hover:text-brand-700 rounded px-1 -mx-1 transition-colors outline-none focus-visible:ring-4 focus-visible:ring-brand-100"
                  >
                    {c.label}
                  </Link>
                ) : (
                  <span
                    aria-current={isLast ? 'page' : undefined}
                    className={isLast ? 'font-head font-bold text-[15px] text-ink truncate' : 'text-muted'}
                  >
                    {c.label}
                  </span>
                )}
                {!isLast && <ChevronRight className="w-3.5 h-3.5 text-subtle shrink-0" aria-hidden="true" />}
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Search / command palette trigger */}
      <button
        type="button"
        onClick={onOpenSearch}
        aria-label="Search"
        aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'}
        className="hidden md:flex items-center gap-2.5 h-10 w-[240px] lg:w-[320px] pl-3.5 pr-2 rounded-full border border-line bg-white text-muted shadow-xs hover:border-brand-200 hover:shadow-sm transition-all cursor-pointer outline-none focus-visible:ring-4 focus-visible:ring-brand-100"
      >
        <Search className="w-4 h-4 shrink-0 text-subtle" />
        <span className="flex-1 text-left text-[13px] truncate">Search anything…</span>
        <kbd className="inline-flex items-center rounded-full bg-canvas border border-line px-2 py-0.5 text-[10px] font-semibold text-muted">
          {isMac ? '⌘ K' : 'Ctrl K'}
        </kbd>
      </button>
      <button
        type="button"
        onClick={onOpenSearch}
        aria-label="Search"
        className="md:hidden w-10 h-10 rounded-full text-muted hover:text-ink hover:bg-canvas transition-colors cursor-pointer flex items-center justify-center"
      >
        <Search className="w-[18px] h-[18px]" />
      </button>

      {/* Agents only: on/off duty + live location status */}
      <DutyToggle />

      <NotificationsMenu />

      <UserMenu />
    </header>
  );
};

export default Header;
