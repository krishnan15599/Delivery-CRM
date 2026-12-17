import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, BellRing, Check, Package, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { notificationService, type AppNotification } from '../../services/notificationService';
import { useToast } from '../../components/common';
import { useDismiss } from './useDismiss';

const formatTimeAgo = (iso: string, now: number) => {
  const mins = Math.floor((now - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
};

export const NotificationsMenu: React.FC = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { role, isAuthenticated } = useAuth();

  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [pushPermission, setPushPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    notificationService.getPermissionState()
  );
  const [subscribingPush, setSubscribingPush] = useState(false);

  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, () => setOpen(false));

  const fetchNotifications = useCallback(async () => {
    if (!isAuthenticated) return;
    const res = await notificationService.getNotifications(20);
    setNotifications(res.notifications);
    setUnreadCount(res.unreadCount);
    setNow(Date.now());
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    fetchNotifications();
    notificationService.syncExistingSubscription();

    const interval = window.setInterval(fetchNotifications, 30000);
    const onRefresh = () => fetchNotifications();
    window.addEventListener('focus', onRefresh);
    window.addEventListener('notifications:refresh', onRefresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onRefresh);
      window.removeEventListener('notifications:refresh', onRefresh);
    };
  }, [isAuthenticated, fetchNotifications]);

  const handleEnablePush = async () => {
    try {
      setSubscribingPush(true);
      const result = await notificationService.subscribeToPush();
      setPushPermission(notificationService.getPermissionState());
      if (result.ok) {
        toast.success('Push notifications enabled for delivery assignments.');
      } else if (result.reason) {
        toast.error(result.reason);
      }
    } finally {
      setSubscribingPush(false);
    }
  };

  const handleOpenItem = (n: AppNotification) => {
    setOpen(false);
    if (!n.read) {
      setNotifications((prev) => prev.map((item) => (item.id === n.id ? { ...item, read: true } : item)));
      setUnreadCount((c) => Math.max(0, c - 1));
      void notificationService.markAsRead(n.id);
    }
    navigate(n.delivery_id ? `/deliveries/${n.delivery_id}` : '/deliveries');
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
    setUnreadCount(0);
    await notificationService.markAllAsRead();
  };

  return (
    <>
      {/* Agents: one-tap prompt until push is granted */}
      {role === 'Agent' && pushPermission === 'default' && (
        <button
          type="button"
          onClick={handleEnablePush}
          disabled={subscribingPush}
          className="hidden sm:inline-flex items-center gap-1.5 h-10 bg-brand-50 hover:bg-brand-100 text-brand-700 border border-brand-200 rounded-full px-3.5 text-[12px] font-semibold transition-colors cursor-pointer"
        >
          <BellRing className="w-3.5 h-3.5" />
          <span>{subscribingPush ? 'Enabling…' : 'Enable push alerts'}</span>
        </button>
      )}

      <div ref={ref} className="relative">
        <button
          type="button"
          onClick={() => {
            const next = !open;
            setOpen(next);
            if (next) fetchNotifications();
          }}
          aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
          aria-haspopup="dialog"
          aria-expanded={open}
          className="relative w-10 h-10 rounded-full border border-line bg-white text-muted shadow-xs hover:text-ink hover:border-line-strong transition-colors cursor-pointer flex items-center justify-center outline-none focus-visible:ring-4 focus-visible:ring-brand-100"
        >
          {/* key: replay the ring whenever the unread count changes */}
          <Bell
            key={unreadCount}
            className={`w-[18px] h-[18px] origin-top ${unreadCount > 0 ? 'animate-bell-ring' : ''}`}
          />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px]">
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-full bg-[#E5484D] animate-ping opacity-60 [animation-iteration-count:3]"
              />
              <span className="relative min-w-[18px] h-[18px] px-1 rounded-full bg-[#E5484D] text-white text-[10px] font-bold flex items-center justify-center leading-none ring-2 ring-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            </span>
          )}
        </button>

        {open && (
          <>
            <div
              className="fixed inset-0 bg-ink/20 z-40 sm:hidden"
              onClick={() => setOpen(false)}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-label="Notifications"
              className="fixed inset-x-3 top-[64px] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[360px] bg-white border border-line rounded-2xl shadow-xl z-50 text-[12px] animate-pop-in origin-top-right overflow-hidden"
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-line">
                <div className="flex items-center gap-2">
                  <h4 className="font-semibold text-ink text-[14px]">Notifications</h4>
                  {unreadCount > 0 && (
                    <span className="text-[11px] font-semibold text-white bg-brand-600 px-2 py-0.5 rounded-full">
                      {unreadCount} new
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-600 hover:underline cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      Mark all read
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="p-1 rounded-md text-muted hover:text-ink hover:bg-canvas sm:hidden cursor-pointer"
                    aria-label="Close notifications"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {pushPermission !== 'unsupported' && (
                <div className="flex items-center justify-between mx-3 mt-3 px-3 py-2 rounded-lg bg-canvas border border-line">
                  <span className="text-[11px] text-muted font-medium">
                    {pushPermission === 'granted'
                      ? 'Push alerts are on'
                      : pushPermission === 'denied'
                        ? 'Push alerts are blocked in this browser'
                        : 'Get notified on new assignments'}
                  </span>
                  {pushPermission === 'default' && (
                    <button
                      type="button"
                      onClick={handleEnablePush}
                      disabled={subscribingPush}
                      className="text-[11px] font-semibold bg-brand-600 text-white px-2.5 py-0.5 rounded-full cursor-pointer"
                    >
                      {subscribingPush ? '…' : 'Enable'}
                    </button>
                  )}
                  {pushPermission === 'granted' && (
                    <span className="text-[10px] font-semibold text-[#1E8E5A] bg-[#DDF3E7] px-2 py-0.5 rounded-full">
                      Active
                    </span>
                  )}
                </div>
              )}

              <div className="p-2 max-h-80 overflow-y-auto">
                {notifications.length > 0 ? (
                  notifications.map((n) => (
                    <button
                      type="button"
                      key={n.id}
                      onClick={() => handleOpenItem(n)}
                      className={`w-full text-left p-2.5 flex items-start gap-3 rounded-lg hover:bg-canvas transition-colors cursor-pointer ${
                        !n.read ? 'bg-brand-50/60' : ''
                      }`}
                    >
                      <span className="p-1.5 rounded-lg text-brand-600 bg-brand-50 shrink-0 mt-0.5">
                        <Package className="w-3.5 h-3.5" />
                      </span>
                      <span className="flex-1 min-w-0">
                        <span
                          className={`block text-[12px] truncate ${!n.read ? 'font-semibold text-ink' : 'font-medium text-muted'}`}
                        >
                          {n.title}
                        </span>
                        <span className="block text-[11px] text-muted truncate">{n.body}</span>
                        <span className="block text-[10px] text-muted/80 mt-0.5">
                          {formatTimeAgo(n.created_at, now)}
                        </span>
                      </span>
                      {!n.read && <span className="w-2 h-2 rounded-full bg-brand-500 shrink-0 mt-1.5" />}
                    </button>
                  ))
                ) : (
                  <div className="py-8 flex flex-col items-center gap-2 text-muted">
                    <Bell className="w-5 h-5 opacity-60" />
                    <span className="text-[12px]">You're all caught up.</span>
                  </div>
                )}
              </div>

              <div className="px-4 py-2.5 border-t border-line text-center">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    navigate('/deliveries');
                  }}
                  className="text-[12px] font-semibold text-brand-600 hover:underline cursor-pointer"
                >
                  View all deliveries
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
};

export default NotificationsMenu;
