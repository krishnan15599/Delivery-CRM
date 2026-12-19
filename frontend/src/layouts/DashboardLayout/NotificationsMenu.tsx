import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Bell, BellRing, CheckCheck, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { notificationService, type AppNotification } from '../../services/notificationService';
import { useNotifications } from '../../hooks/queries/useNotificationQueries';
import {
  formatTimeAgo,
  getNotificationMeta,
  useNotificationActions,
  usePushAlerts,
} from '../../pages/Notifications/notificationUi';
import { cn } from '../../utils/cn';
import { useDismiss } from './useDismiss';

/** Rows shown in the dropdown; the full feed lives on /notifications */
const MENU_LIMIT = 20;

export const NotificationsMenu: React.FC = () => {
  const navigate = useNavigate();
  const { role, isAuthenticated } = useAuth();

  const [open, setOpen] = useState(false);
  // Same query as the sidebar badge and the Notifications page: one poll every 30 s
  const { data, dataUpdatedAt, refetch } = useNotifications();
  const notifications = (data?.notifications ?? []).slice(0, MENU_LIMIT);
  const unreadCount = data?.unreadCount ?? 0;
  const now = dataUpdatedAt || 0;

  const { markRead, markAllRead } = useNotificationActions();
  const push = usePushAlerts();

  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, () => setOpen(false));

  useEffect(() => {
    if (!isAuthenticated) return;
    notificationService.syncExistingSubscription();
  }, [isAuthenticated]);

  const handleOpenItem = (n: AppNotification) => {
    setOpen(false);
    markRead(n);
    navigate(n.delivery_id ? `/deliveries/${n.delivery_id}` : '/deliveries');
  };

  return (
    <>
      {/* Agents: one-tap prompt until push is granted */}
      {role === 'Agent' && push.permission === 'default' && (
        <button
          type="button"
          onClick={push.enable}
          disabled={push.subscribing}
          className="hidden sm:inline-flex items-center gap-1.5 h-[44px] rounded-xl border border-brand-200 bg-brand-50 px-3.5 text-[13px] font-semibold text-lime hover:bg-brand-100 transition-colors cursor-pointer disabled:opacity-70"
        >
          <BellRing className="w-4 h-4" />
          <span>{push.subscribing ? 'Enabling…' : 'Enable push alerts'}</span>
        </button>
      )}

      <div ref={ref} className="relative">
        <button
          type="button"
          onClick={() => {
            const next = !open;
            setOpen(next);
            if (next) void refetch();
          }}
          aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
          aria-haspopup="dialog"
          aria-expanded={open}
          className={cn(
            'relative w-[44px] h-[44px] rounded-xl border bg-surface text-muted hover:text-ink hover:bg-hover hover:border-line-strong transition-colors cursor-pointer flex items-center justify-center outline-none focus-visible:ring-4 focus-visible:ring-brand-100',
            open ? 'border-line-strong text-ink' : 'border-slate-200'
          )}
        >
          {/* key: replay the ring whenever the unread count changes */}
          <Bell
            key={unreadCount}
            className={`w-[18px] h-[18px] origin-top ${unreadCount > 0 ? 'animate-bell-ring' : ''}`}
          />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px]">
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-full bg-lime animate-ping opacity-60 [animation-iteration-count:3]"
              />
              <span className="relative min-w-[18px] h-[18px] px-1 rounded-full bg-lime text-on-brand text-[10px] font-bold flex items-center justify-center leading-none ring-2 ring-canvas">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            </span>
          )}
        </button>

        {open && (
          <>
            <div
              className="fixed inset-0 bg-brand-950/60 z-40 sm:hidden"
              onClick={() => setOpen(false)}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-label="Notifications"
              className="fixed inset-x-3 top-[68px] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[380px] bg-surface border border-line rounded-2xl shadow-xl z-50 text-[13px] text-ink animate-pop-in origin-top-right overflow-hidden"
            >
              <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-3">
                <div className="flex items-center gap-2 min-w-0">
                  <h4 className="font-head font-semibold text-[16px] text-ink">Notifications</h4>
                  {unreadCount > 0 && (
                    <span className="text-[11px] font-semibold text-on-brand bg-lime px-2 py-0.5 rounded-full animate-pop">
                      {unreadCount} new
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => void markAllRead()}
                      className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-lg text-[12px] font-medium text-ink-2 hover:text-ink hover:bg-hover transition-colors cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      Mark all read
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="w-[44px] h-[44px] rounded-lg text-muted hover:text-ink hover:bg-hover sm:hidden cursor-pointer flex items-center justify-center"
                    aria-label="Close notifications"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {push.permission !== 'unsupported' && (
                <div className="flex items-center justify-between gap-3 mx-3 mb-2 px-3 py-2.5 rounded-xl bg-panel border border-line">
                  <span className="flex items-center gap-2 text-[12px] text-muted">
                    <BellRing className="w-3.5 h-3.5 shrink-0" />
                    {push.permission === 'granted'
                      ? 'Push alerts are on'
                      : push.permission === 'denied'
                        ? 'Push alerts are blocked in this browser'
                        : 'Get notified on new assignments'}
                  </span>
                  {push.permission === 'default' && (
                    <button
                      type="button"
                      onClick={push.enable}
                      disabled={push.subscribing}
                      className="shrink-0 min-h-8 px-3 rounded-lg text-[12px] font-semibold bg-lime text-on-brand hover:bg-brand-800 transition-colors cursor-pointer disabled:opacity-70"
                    >
                      {push.subscribing ? '…' : 'Enable'}
                    </button>
                  )}
                  {push.permission === 'granted' && (
                    <span className="shrink-0 inline-flex items-center gap-1.5 text-[11px] font-medium text-lime bg-[rgb(200_240_90/0.12)] px-2 py-0.5 rounded-full">
                      <span className="w-1.5 h-1.5 rounded-full bg-lime animate-blink" />
                      Active
                    </span>
                  )}
                </div>
              )}

              <div className="px-2 pb-2 max-h-[360px] overflow-y-auto">
                {notifications.length > 0 ? (
                  <ul className="list-stagger flex flex-col gap-0.5">
                    {notifications.map((n) => {
                      const meta = getNotificationMeta(n);
                      const Icon = meta.icon;
                      return (
                        <li key={n.id}>
                          <button
                            type="button"
                            onClick={() => handleOpenItem(n)}
                            className={cn(
                              'w-full text-left px-2.5 py-2.5 flex items-start gap-3 rounded-xl hover:bg-raised transition-colors cursor-pointer',
                              !n.read && 'bg-[#141C26]'
                            )}
                          >
                            <span
                              className={cn(
                                'w-9 h-9 rounded-[10px] shrink-0 flex items-center justify-center',
                                meta.tile
                              )}
                            >
                              <Icon className="w-4 h-4" aria-hidden="true" />
                            </span>
                            <span className="flex-1 min-w-0">
                              <span
                                className={cn(
                                  'block text-[13px] truncate',
                                  n.read ? 'font-medium text-ink-2' : 'font-semibold text-ink'
                                )}
                              >
                                {n.title}
                              </span>
                              <span className="block text-[12px] text-muted truncate mt-0.5">{n.body}</span>
                              <span className="flex items-center gap-2 text-[11px] text-muted mt-1">
                                <span>{formatTimeAgo(n.created_at, now)}</span>
                                {n.tracking_number && (
                                  <span className="font-mono">{n.tracking_number}</span>
                                )}
                              </span>
                            </span>
                            {!n.read && (
                              <span className="w-2 h-2 rounded-full bg-lime shrink-0 mt-1.5 animate-pop">
                                <span className="sr-only">Unread</span>
                              </span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="py-10 flex flex-col items-center gap-2 text-muted">
                    <span className="w-11 h-11 rounded-xl bg-panel border border-line flex items-center justify-center">
                      <Bell className="w-5 h-5" />
                    </span>
                    <span className="text-[13px]">You're all caught up.</span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-line">
                <Link
                  to="/deliveries"
                  onClick={() => setOpen(false)}
                  className="text-[12px] font-medium text-muted hover:text-ink transition-colors"
                >
                  All deliveries
                </Link>
                <Link
                  to="/notifications"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center gap-1 text-[13px] font-semibold text-lime hover:text-brand-800 transition-colors"
                >
                  View all
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
};

export default NotificationsMenu;
