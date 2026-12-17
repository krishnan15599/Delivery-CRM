import React, { useLayoutEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../utils/cn';
import { SETTINGS_ITEM, canSee, getNavGroupsForRole, isPathActive, type NavItem } from './navConfig';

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
  <span
    className={cn(
      'rounded-xl bg-linear-to-br from-brand-500 via-brand-600 to-brand-800 text-white flex items-center justify-center shrink-0',
      'shadow-[0_6px_16px_-6px_rgb(110_79_224/0.7),inset_0_1px_0_rgb(255_255_255/0.25)]',
      className
    )}
  >
    <svg
      className="w-[55%] h-[55%] stroke-[2] fill-none stroke-current"
      viewBox="0 0 24 24"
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
  const { role, getDefaultRoute } = useAuth();
  const [tip, setTip] = useState<HoverTip | null>(null);
  const [indicator, setIndicator] = useState<Indicator | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const isCollapsed = collapsed && !isMobile;
  const groups = getNavGroupsForRole(role);
  const showSettings = canSee(SETTINGS_ITEM, role);

  // Sliding highlight behind the active link. Re-measured on route change and whenever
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
    const r = el.getBoundingClientRect();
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
    return (
      <NavLink
        key={item.path}
        to={item.path}
        onClick={onCloseMobile}
        data-active={sliding && active ? 'true' : undefined}
        aria-label={isCollapsed ? item.name : undefined}
        {...tipHandlers(item.name)}
        className={cn(
          'group relative z-10 flex items-center gap-3 rounded-xl h-10 text-[13.5px] transition-colors duration-200 outline-none',
          'focus-visible:ring-4 focus-visible:ring-brand-100',
          isCollapsed ? 'justify-center w-10 mx-auto' : 'px-3',
          active ? 'text-ink font-semibold' : 'text-muted font-medium hover:text-ink hover:bg-white/55',
          active && !sliding && 'bg-white shadow-sm ring-1 ring-line'
        )}
      >
        <Icon
          className={cn(
            'w-[18px] h-[18px] shrink-0 transition-all duration-200',
            active ? 'text-brand-600' : 'text-subtle group-hover:text-ink group-hover:scale-110'
          )}
        />
        {!isCollapsed && <span className="truncate">{item.name}</span>}
      </NavLink>
    );
  };

  return (
    <aside
      aria-label="Main navigation"
      className={cn(
        'group/side relative h-full flex flex-col shrink-0 select-none transition-[width] duration-200 ease-out',
        isMobile ? 'w-[272px] bg-canvas' : isCollapsed ? 'w-[76px]' : 'w-[240px]'
      )}
    >
      {/* ── Logo ── */}
      <div className={cn('flex items-center h-[64px] shrink-0', isCollapsed ? 'justify-center' : 'px-5')}>
        <NavLink
          to={getDefaultRoute()}
          onClick={onCloseMobile}
          className="group/logo flex items-center gap-3 min-w-0 rounded-xl outline-none focus-visible:ring-4 focus-visible:ring-brand-100"
          aria-label="Delivery CRM home"
          {...tipHandlers('Delivery CRM')}
        >
          <BrandMark className="w-9 h-9 transition-transform duration-300 group-hover/logo:rotate-[-8deg] group-hover/logo:scale-105" />
          {!isCollapsed && (
            <span className="font-head font-extrabold text-[17px] text-ink tracking-tight truncate">
              Delivery<span className="text-brand-600">CRM</span>
            </span>
          )}
        </NavLink>

        {isMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="ml-auto w-9 h-9 rounded-xl text-muted hover:text-ink hover:bg-white flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* ── Links ── */}
      <nav
        className={cn('flex-1 overflow-y-auto overflow-x-hidden pt-3 pb-2', isCollapsed ? 'px-2' : 'px-4')}
        onScroll={() => setTip(null)}
      >
        <div ref={listRef} className="relative flex flex-col gap-0.5">
          {indicator && (
            <span
              aria-hidden="true"
              className={cn(
                'absolute z-0 rounded-xl bg-white shadow-sm ring-1 ring-line',
                indicator.instant ? '' : 'transition-all duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)]'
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
      {showSettings && (
        <div className={cn('shrink-0 pt-2 pb-4', isCollapsed ? 'px-2' : 'px-4')}>
          {renderLink(SETTINGS_ITEM, false)}
        </div>
      )}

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
            'absolute top-[22px] -right-3 z-30 w-6 h-6 rounded-full bg-white border border-line shadow-sm',
            'flex items-center justify-center text-muted hover:text-brand-600 hover:border-brand-200 hover:scale-110',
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
          className="pointer-events-none fixed left-[84px] z-[60] -translate-y-1/2 animate-fade-in"
          style={{ top: tip.top }}
        >
          <div className="rounded-lg bg-ink px-2.5 py-1.5 text-[12px] font-semibold text-white shadow-lg whitespace-nowrap">
            {tip.label}
          </div>
        </div>
      )}
    </aside>
  );
};

export default Sidebar;
