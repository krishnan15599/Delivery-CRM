import { useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Banknote,
  Bell,
  CheckCircle2,
  MessageSquare,
  Package,
  ScanLine,
  ShoppingCart,
  Undo2,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import {
  notificationKeys,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
} from '../../hooks/queries/useNotificationQueries';
import { useToast } from '../../components/common';
import {
  notificationService,
  type AppNotification,
  type NotificationListResponse,
} from '../../services/notificationService';

/**
 * Shared presentation + actions for the bell menu (layout header) and the Notifications page.
 * Both read the one polled feed from `useNotifications()`.
 */

export type NotificationCategory = 'deliveries' | 'payments' | 'messages' | 'other';

export interface NotificationMeta {
  category: NotificationCategory;
  icon: LucideIcon;
  /** Tinted tile + icon colour (design v3 chip tints) */
  tile: string;
}

const TONES = {
  info: 'bg-[rgb(90_180_255/0.14)] text-info-ink',
  danger: 'bg-[rgb(255_107_107/0.14)] text-danger-ink',
  warn: 'bg-[rgb(255_159_67/0.14)] text-warn-ink',
  lime: 'bg-[rgb(200_240_90/0.12)] text-lime',
  neutral: 'bg-[rgb(139_152_169/0.16)] text-ink-2',
  violet: 'bg-[rgb(167_139_250/0.16)] text-violet-ink',
} as const;

const META: Record<string, NotificationMeta> = {
  delivery_assigned: { category: 'deliveries', icon: Package, tile: TONES.info },
  delivery_failed: { category: 'deliveries', icon: XCircle, tile: TONES.danger },
  delivery_returned: { category: 'deliveries', icon: Undo2, tile: TONES.warn },
  delivery_delivered: { category: 'deliveries', icon: CheckCircle2, tile: TONES.lime },
  received_at_hub: { category: 'deliveries', icon: ScanLine, tile: TONES.neutral },
  order_created: { category: 'deliveries', icon: ShoppingCart, tile: TONES.violet },
  cod_settled: { category: 'payments', icon: Banknote, tile: TONES.lime },
  cod_collected: { category: 'payments', icon: Banknote, tile: TONES.info },
  chat_message: { category: 'messages', icon: MessageSquare, tile: TONES.violet },
};

export const getNotificationMeta = (n: Pick<AppNotification, 'type' | 'delivery_id'>): NotificationMeta => {
  const known = META[n.type];
  if (known) return known;
  const t = (n.type || '').toLowerCase();
  if (t.includes('chat') || t.includes('message')) {
    return { category: 'messages', icon: MessageSquare, tile: TONES.violet };
  }
  if (t.includes('cod') || t.includes('payment') || t.includes('collection')) {
    return { category: 'payments', icon: Banknote, tile: TONES.info };
  }
  if (t.startsWith('delivery') || n.delivery_id) return { category: 'deliveries', icon: Package, tile: TONES.info };
  return { category: 'other', icon: Bell, tile: TONES.neutral };
};

export const formatTimeAgo = (iso: string, now: number) => {
  const mins = Math.floor((now - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
};

/**
 * Mark read / mark all read. The cached feed is patched at once, so the sidebar badge,
 * the bell and the page all update together; the shared mutations then refetch.
 */
export const useNotificationActions = () => {
  const queryClient = useQueryClient();
  const { mutate: markReadOnServer } = useMarkNotificationRead();
  const { mutateAsync: markAllOnServer, isPending: markingAll } = useMarkAllNotificationsRead();

  const patchFeed = useCallback(
    (update: (old: NotificationListResponse) => NotificationListResponse) => {
      // A poll already in flight would bring back the old read state
      void queryClient.cancelQueries({ queryKey: notificationKeys.all });
      queryClient.setQueriesData<NotificationListResponse>({ queryKey: notificationKeys.all }, (old) =>
        old ? update(old) : old
      );
    },
    [queryClient]
  );

  const markRead = useCallback(
    (n: AppNotification) => {
      if (n.read) return;
      patchFeed((old) => {
        const wasUnread = old.notifications.some((item) => item.id === n.id && !item.read);
        return {
          notifications: old.notifications.map((item) => (item.id === n.id ? { ...item, read: true } : item)),
          unreadCount: Math.max(0, old.unreadCount - (wasUnread ? 1 : 0)),
        };
      });
      markReadOnServer(n.id);
    },
    [patchFeed, markReadOnServer]
  );

  const markAllRead = useCallback(async () => {
    patchFeed((old) => ({
      notifications: old.notifications.map((item) => ({ ...item, read: true })),
      unreadCount: 0,
    }));
    await markAllOnServer();
  }, [patchFeed, markAllOnServer]);

  return { markRead, markAllRead, markingAll };
};

const PUSH_PERMISSION_EVENT = 'notifications:push-permission';

/** Browser push permission + the one-tap enable flow (same behaviour the bell menu always had). */
export const usePushAlerts = () => {
  const toast = useToast();
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    notificationService.getPermissionState()
  );
  const [subscribing, setSubscribing] = useState(false);

  // The bell and the page each hold this state: keep them (and browser-setting changes) in step
  useEffect(() => {
    const sync = () => setPermission(notificationService.getPermissionState());
    window.addEventListener(PUSH_PERMISSION_EVENT, sync);
    window.addEventListener('focus', sync);
    return () => {
      window.removeEventListener(PUSH_PERMISSION_EVENT, sync);
      window.removeEventListener('focus', sync);
    };
  }, []);

  const enable = useCallback(async () => {
    try {
      setSubscribing(true);
      const result = await notificationService.subscribeToPush();
      setPermission(notificationService.getPermissionState());
      window.dispatchEvent(new Event(PUSH_PERMISSION_EVENT));
      if (result.ok) {
        toast.success('Push notifications enabled for delivery assignments.');
      } else if (result.reason) {
        toast.error(result.reason);
      }
    } finally {
      setSubscribing(false);
    }
  }, [toast]);

  return { permission, subscribing, enable };
};
