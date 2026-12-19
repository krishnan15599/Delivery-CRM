import React, { useLayoutEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../hooks/queries/useNotificationQueries';
import { cn } from '../../utils/cn';
import { toLayoutRect } from '../../utils/uiZoom';
import { SETTINGS_ITEM, canSee, getNavGroupsForRole, isPathActive, type NavItem } from './navConfig';
import UserMenu from './UserMenu';

export interface SidebarProps {
  /** Desktop only: icon-only rail */
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  /** Rendered inside the mobile drawer */
  isMobile?: boolean;
  onCloseMobile?: () => void;
}

interface HoverTip {
  label: string;
  top: number;
}

interface Indicator {
  top: number;
  left: number;
  width: number;
  height: number;
  /** First placement jumps; later moves slide */
  instant: boolean;
}

const BrandMark: React.FC<{ className?: string }> = ({ className }) => (
  <span className={cn('rounded-[10px] bg-lime text-on-brand flex items-center justify-center shrink-0', className)}>
    <svg
      className="w-[58%] h-[58%] fill-none stroke-current"
      viewBox="0 0 24 24"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 7l9-4 9 4-9 4-9-4zM3 7v10l9 4 9-4V7M12 11v10" />
    </svg>
  </span>
);

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed = false,
  onToggleCollapsed,
  isMobile = false,
  onCloseMobile,
}) => {
  const { pathname } = useLocation();
  const { role, user, getDefaultRoute } = useAuth();
  const [tip, setTip] = useState<HoverTip | null>(null);
  const [indicator, setIndicator] = useState<Indicator | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const isCollapsed = collapsed && !isMobile;
  const groups = getNavGroupsForRole(role);
  const showSettings = canSee(SETTINGS_ITEM, role);
  const workspace = role === 'SuperAdmin' ? 'All organizations' : user?.organization?.name;

  const { data: notifData } = useNotifications();
  const badges: Record<NonNullable<NavItem['badge']>, number> = {
    notifications: notifData?.unreadCount ?? 0,
  };

  // Sliding lime highlight behind the active link. Re-measured on route change and whenever
  // the list resizes (collapse animation, font load).
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const measure = () => {
      const el = list.querySelector<HTMLElement>('[data-active="true"]');
      setIndicator((prev) =>
        el
          ? {
              top: el.offsetTop,
              left: el.offsetLeft,
              width: el.offsetWidth,
              height: el.offsetHeight,
              instant: prev === null,
            }
          : null
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(list);
    return () => ro.disconnect();
  }, [pathname, isCollapsed, role]);

  // Collapsed rail: one floating label next to the hovered/focused item.
  const showTip = (label: string, el: HTMLElement) => {
    const r = toLayoutRect(el.getBoundingClientRect());
    setTip({ label, top: r.top + r.height / 2 });
  };
  const tipHandlers = (label: string) =>
    isCollapsed
      ? {
          onMouseEnter: (e: React.MouseEvent<HTMLElement>) => showTip(label, e.currentTarget),
          onFocus: (e: React.FocusEvent<HTMLElement>) => showTip(label, e.currentTarget),
          onMouseLeave: () => setTip(null),
          onBlur: () => setTip(null),
        }
      : {};

  /** `sliding`: the highlight is drawn by the shared indicator instead of the link itself */
  const renderLink = (item: NavItem, sliding: boolean) => {
    const Icon = item.icon;
    const active = isPathActive(item.path, pathname);
    const count = item.badge ? badges[item.badge] : 0;
    const countLabel = count > 99 ? '99+' : String(count);
    return (
      <NavLink
        key={item.path}
        to={item.path}
        onClick={onCloseMobile}
        data-active={sliding && active ? 'true' : undefined}
        aria-label={isCollapsed ? (count ? `${item.name}, ${count} unread` : item.name) : undefined}
        {...tipHandlers(item.name)}
        className={cn(
          'group relative z-10 flex items-center gap-3 rounded-[10px] min-h-[44px] text-[14px] transition-colors duration-200 outline-none',
          'focus-visible:ring-4 focus-visible:ring-brand-100',
          isCollapsed ? 'justify-center w-[44px] mx-auto' : 'px-3',
          active ? 'text-on-brand font-semibold' : 'text-[#A3AFBF] font-medium hover:text-ink hover:bg-raised',
          active && !sliding && 'bg-lime'
        )}
      >
        <Icon
          className={cn(
            'w-[18px] h-[18px] shrink-0 transition-transform duration-200',
            !active && 'group-hover:scale-110'
          )}
        />
        {!isCollapsed && <span className="flex-1 truncate">{item.name}</span>}
        {count > 0 &&
          (isCollapsed ? (
            <span
              aria-hidden="true"
              className={cn(
                'absolute top-1.5 right-1.5 w-2 h-2 rounded-full animate-pop',
                active ? 'bg-on-brand' : 'bg-lime'
              )}
            />
          ) : (
            <span
              key={countLabel}
              className={cn(
                'min-w-[22px] h-5 px-1.5 rounded-[10px] text-[11px] font-semibold flex items-center justify-center animate-pop',
                active ? 'bg-on-brand text-lime' : 'bg-slate-200 text-ink'
              )}
            >
              {countLabel}
            </span>
          ))}
      </NavLink>
    );
  };

  return (
    <aside
      aria-label="Main navigation"
      className={cn(
        'group/side relative h-full flex flex-col shrink-0 select-none bg-sidebar border-r border-[#1A2330]',
        'transition-[width] duration-200 ease-out',
        isMobile ? 'w-[272px]' : isCollapsed ? 'w-[80px]' : 'w-[248px]'
      )}
    >
      {/* ── Logo ── */}
      <div className={cn('flex items-center shrink-0 pt-6 pb-5', isCollapsed ? 'justify-center' : 'px-6')}>
        <NavLink
          to={getDefaultRoute()}
          onClick={onCloseMobile}
          className="group/logo flex items-center gap-2.5 min-w-0 rounded-xl outline-none focus-visible:ring-4 focus-visible:ring-brand-100"
          aria-label="Delivery CRM home"
          {...tipHandlers('Delivery CRM')}
        >
          <BrandMark className="w-[34px] h-[34px] transition-transform duration-300 group-hover/logo:rotate-[-8deg] group-hover/logo:scale-105" />
          {!isCollapsed && (
            <span className="font-head font-bold text-[18px] text-ink tracking-[-0.02em] truncate">
              Delivery CRM
            </span>
          )}
        </NavLink>

        {isMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="ml-auto w-[44px] h-[44px] rounded-xl text-muted hover:text-ink hover:bg-raised flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* ── Workspace ── */}
      {!isCollapsed && workspace && (
        <div className="mx-4 mb-4 shrink-0 flex flex-col gap-0.5 min-h-[48px] justify-center px-3 py-2 rounded-xl bg-[#121A24] border border-slate-200">
          <span className="text-[11px] text-muted uppercase tracking-[0.08em]">Workspace</span>
          <span className="text-[14px] font-semibold text-ink truncate">{workspace}</span>
        </div>
      )}

      {/* ── Links ── */}
      <nav
        className={cn('flex-1 overflow-y-auto overflow-x-hidden pb-2', isCollapsed ? 'px-2' : 'px-4')}
        onScroll={() => setTip(null)}
      >
        <div ref={listRef} className="relative flex flex-col gap-0.5">
          {indicator && (
            <span
              aria-hidden="true"
              className={cn(
                'absolute z-0 rounded-[10px] bg-lime shadow-[0_8px_24px_-10px_rgb(200_240_90/0.6)]',
                indicator.instant ? '' : 'transition-all duration-300 ease-[cubic-bezier(0.2,0.7,0.2,1)]'
              )}
              style={{
                top: indicator.top,
                left: indicator.left,
                width: indicator.width,
                height: indicator.height,
              }}
            />
          )}
          {groups.map((group, gi) => (
            <React.Fragment key={group.title ?? `group-${gi}`}>
              {gi > 0 && <span className="h-3 shrink-0" aria-hidden="true" />}
              {group.items.map((item) => renderLink(item, true))}
            </React.Fragment>
          ))}
        </div>
      </nav>

      {/* ── Bottom ── */}
      <div className={cn('shrink-0 pt-2 pb-5 flex flex-col gap-2 border-t border-[#1A2330]', isCollapsed ? 'px-2' : 'px-4')}>
        {showSettings && renderLink(SETTINGS_ITEM, false)}
        <UserMenu compact={isCollapsed} />
      </div>

      {/* Collapse toggle on the sidebar edge (desktop) */}
      {!isMobile && onToggleCollapsed && (
        <button
          type="button"
          onClick={() => {
            setTip(null);
            onToggleCollapsed();
          }}
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!isCollapsed}
          title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={cn(
            'absolute top-[30px] -right-3 z-30 w-6 h-6 rounded-full bg-raised border border-slate-300',
            'flex items-center justify-center text-muted hover:text-lime hover:border-lime hover:scale-110',
            'transition-all duration-200 cursor-pointer outline-none focus-visible:ring-4 focus-visible:ring-brand-100',
            'opacity-0 group-hover/side:opacity-100 focus-visible:opacity-100',
            isCollapsed && 'opacity-100'
          )}
        >
          {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
        </button>
      )}

      {/* Collapsed-rail label */}
      {isCollapsed && tip && (
        <div
          role="tooltip"
          className="pointer-events-none fixed left-[88px] z-[60] -translate-y-1/2 animate-fade-in"
          style={{ top: tip.top }}
        >
          <div className="rounded-lg bg-ink px-2.5 py-1.5 text-[12px] font-semibold text-on-brand shadow-lg whitespace-nowrap">
            {tip.label}
          </div>
        </div>
      )}
    </aside>
  );
};

export default Sidebar;
