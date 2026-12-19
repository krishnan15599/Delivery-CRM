import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, Download, LogOut, Settings as SettingsIcon } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePwaInstall } from '../../context/PwaInstallContext';
import { useDismiss } from './useDismiss';

const getInitials = (name?: string) => {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts[parts.length - 1][0] ?? '') : '')).toUpperCase();
};

export interface UserMenuProps {
  /** Collapsed sidebar rail: avatar only, menu opens to the right */
  compact?: boolean;
}

/** Account block pinned to the bottom of the sidebar; its menu opens upwards. */
export const UserMenu: React.FC<UserMenuProps> = ({ compact = false }) => {
  const navigate = useNavigate();
  const { user, role, isGuest, logout } = useAuth();
  const { isInstalled, promptInstall } = usePwaInstall();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, () => setOpen(false));

  const roleLabel = role === 'SuperAdmin' ? 'Platform owner' : role ?? '';
  const orgName = role === 'SuperAdmin' ? null : user?.organization?.name;
  const initials = getInitials(user?.name);

  const itemClass =
    'w-full flex items-center gap-2.5 px-3 py-2 text-[13px] text-ink hover:bg-raised rounded-lg transition-colors text-left cursor-pointer';

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        className={
          compact
            ? 'mx-auto flex w-[44px] h-[44px] items-center justify-center rounded-xl hover:bg-raised transition-colors cursor-pointer outline-none focus-visible:ring-4 focus-visible:ring-brand-100'
            : 'w-full flex items-center gap-2.5 p-2 rounded-xl text-left hover:bg-raised transition-colors cursor-pointer outline-none focus-visible:ring-4 focus-visible:ring-brand-100'
        }
      >
        {user?.avatarUrl ? (
          <img src={user.avatarUrl} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" />
        ) : (
          <span className="w-9 h-9 rounded-full bg-[#2A3646] text-ink flex items-center justify-center font-semibold text-[13px] shrink-0">
            {initials}
          </span>
        )}
        {!compact && (
          <>
            <span className="flex-1 min-w-0 leading-tight">
              <span className="block text-[14px] font-semibold text-ink truncate">{user?.name}</span>
              <span className="block text-[12px] text-muted truncate">{roleLabel}</span>
            </span>
            <ChevronDown className={`w-4 h-4 text-muted shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
          </>
        )}
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute w-72 bg-raised border border-slate-200 rounded-2xl shadow-xl p-1.5 z-50 animate-pop-in ${compact ? 'left-full ml-3 bottom-0 origin-bottom-left' : 'left-0 bottom-full mb-2 origin-bottom-left'}`}
        >
          <div className="flex items-center gap-3 px-3 py-2.5">
            <span className="w-10 h-10 rounded-full bg-lime text-on-brand flex items-center justify-center font-semibold text-[13px] shrink-0">
              {initials}
            </span>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-ink truncate">{user?.name}</div>
              <div className="text-[11px] text-muted truncate">{user?.email}</div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 px-3 pb-2.5">
            <span className="text-[10px] font-semibold uppercase tracking-wide bg-brand-50 text-brand-700 border border-brand-100 rounded-full px-2 py-0.5">
              {roleLabel}
            </span>
            {isGuest && (
              <span className="text-[10px] font-semibold uppercase tracking-wide bg-amber-100 text-amber-700 rounded-full px-2 py-0.5">
                Guest demo
              </span>
            )}
            {orgName && <span className="text-[11px] text-muted truncate">· {orgName}</span>}
          </div>

          <div className="border-t border-line pt-1.5 mt-0.5 flex flex-col">
            {(role === 'Admin' || role === 'Manager') && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  navigate('/settings');
                }}
                className={itemClass}
              >
                <SettingsIcon className="w-4 h-4 text-muted" />
                Settings
              </button>
            )}
            {!isInstalled && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  void promptInstall();
                }}
                className={itemClass}
              >
                <Download className="w-4 h-4 text-muted" />
                Install app
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                logout();
                navigate('/login');
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-[13px] text-danger-ink hover:bg-red-100 rounded-lg transition-colors text-left cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserMenu;
