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

export const UserMenu: React.FC = () => {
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
    'w-full flex items-center gap-2.5 px-3 py-2 text-[13px] text-ink hover:bg-canvas rounded-lg transition-colors text-left cursor-pointer';

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        className="flex items-center gap-2.5 h-10 pl-1 pr-1.5 sm:pr-3 rounded-full border border-transparent hover:border-line hover:bg-white transition-all cursor-pointer outline-none focus-visible:ring-4 focus-visible:ring-brand-100"
      >
        {user?.avatarUrl ? (
          <img src={user.avatarUrl} alt="" className="w-8 h-8 rounded-full object-cover ring-2 ring-white shadow-sm" />
        ) : (
          <span className="w-8 h-8 rounded-full bg-linear-to-br from-brand-400 to-brand-700 text-white flex items-center justify-center font-bold text-[11px] shrink-0 ring-2 ring-white shadow-sm">
            {initials}
          </span>
        )}
        <span className="hidden lg:block text-left leading-tight max-w-[140px]">
          <span className="block text-[12px] font-semibold text-ink truncate">{user?.name}</span>
          <span className="block text-[11px] text-muted truncate">{roleLabel}</span>
        </span>
        <ChevronDown className="hidden sm:block w-3.5 h-3.5 text-muted" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full mt-2 w-72 bg-white border border-line rounded-2xl shadow-xl p-1.5 z-50 animate-pop-in origin-top-right"
        >
          <div className="flex items-center gap-3 px-3 py-2.5">
            <span className="w-10 h-10 rounded-full bg-linear-to-br from-brand-400 to-brand-700 text-white flex items-center justify-center font-bold text-[12px] shrink-0">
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
              <span className="text-[10px] font-semibold uppercase tracking-wide bg-[#FCEFCF] text-[#A66A00] rounded-full px-2 py-0.5">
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
              className="w-full flex items-center gap-2.5 px-3 py-2 text-[13px] text-[#C23B3B] hover:bg-[#FADFDF] rounded-lg transition-colors text-left cursor-pointer"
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
