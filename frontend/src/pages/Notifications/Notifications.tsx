import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Bell, BellOff, BellRing, CheckCheck, RefreshCw } from 'lucide-react';
import { useNotifications } from '../../hooks/queries/useNotificationQueries';
import type { AppNotification } from '../../services/notificationService';
import { Skeleton } from '../../components/common';
import { cn } from '../../utils/cn';
import { SegTabs } from '../Dashboard/SegTabs';
import {
  getNotificationMeta,
  useNotificationActions,
  usePushAlerts,
  type NotificationCategory,
} from './notificationUi';

type Tab = 'all' | 'unread' | 'deliveries' | 'payments' | 'messages';

const TABS: { id: Tab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'deliveries', label: 'Deliveries' },
  { id: 'payments', label: 'Payments' },
  { id: 'messages', label: 'Messages' },
];

const CATEGORY_LABEL: Record<NotificationCategory, string> = {
  deliveries: 'Delivery',
  payments: 'Payment',
  messages: 'Message',
  other: 'Update',
};

/** Summary bar segments (design: "Push devices" split bar) */
const SUMMARY: { id: NotificationCategory; label: string; color: string }[] = [
  { id: 'deliveries', label: 'Deliveries', color: '#C8F05A' },
  { id: 'payments', label: 'Payments', color: '#5AB4FF' },
  { id: 'messages', label: 'Messages', color: '#B9A5FF' },
  { id: 'other', label: 'Other updates', color: '#8B98A9' },
];

const matches = (tab: Tab, n: AppNotification, category: NotificationCategory) =>
  tab === 'all' ? true : tab === 'unread' ? !n.read : category === tab;

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

const dayLabel = (d: Date, today: Date) => {
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (dayKey(d) === dayKey(today)) return 'Today';
  if (dayKey(d) === dayKey(yesterday)) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
};

const timeOf = (d: Date) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

const LIST_ID = 'notifications-list';

const Notifications: React.FC = () => {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('all');

  const { data, isLoading, isFetching, refetch, dataUpdatedAt } = useNotifications();
  const { markRead, markAllRead, markingAll } = useNotificationActions();
  const push = usePushAlerts();

  const unreadCount = data?.unreadCount ?? 0;

  const all = useMemo(
    () =>
      (data?.notifications ?? []).map((n) => ({
        n,
        meta: getNotificationMeta(n),
        at: new Date(n.created_at),
      })),
    [data]
  );

  const counts = useMemo(() => {
    const c = {} as Record<Tab, number>;
    TABS.forEach((t) => {
      c[t.id] = all.filter((x) => matches(t.id, x.n, x.meta.category)).length;
    });
    return c;
  }, [all]);

  const byCategory = useMemo(() => {
    const c: Record<NotificationCategory, number> = { deliveries: 0, payments: 0, messages: 0, other: 0 };
    all.forEach((x) => {
      c[x.meta.category] += 1;
    });
    return c;
  }, [all]);

  // Day groups of the filtered list ("Today", "Yesterday", "Wed, 17 Dec")
  const groups = useMemo(() => {
    const today = new Date(dataUpdatedAt || 0);
    const out: { key: string; label: string; items: typeof all }[] = [];
    all
      .filter((x) => matches(tab, x.n, x.meta.category))
      .forEach((x) => {
        const valid = !Number.isNaN(x.at.getTime());
        const key = valid ? dayKey(x.at) : 'unknown';
        let g = out.find((o) => o.key === key);
        if (!g) {
          g = { key, label: valid ? dayLabel(x.at, today) : 'Earlier', items: [] };
          out.push(g);
        }
        g.items.push(x);
      });
    return out;
  }, [all, tab, dataUpdatedAt]);

  const todayLong = useMemo(
    () => new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }),
    []
  );

  const openNotification = (n: AppNotification) => {
    markRead(n);
    if (n.delivery_id) navigate(`/deliveries/${n.delivery_id}`);
  };

  const total = all.length;

  return (
    <div className="flex flex-col gap-[20px]">
      <header className="flex flex-wrap items-end justify-between gap-[16px]">
        <div className="flex flex-col gap-[6px]">
          <div className="text-[12px] text-muted">Inbox / Notifications</div>
          <h1 className="m-0 font-head text-[32px] font-semibold tracking-[-0.03em] leading-tight text-ink">
            Notifications
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-[10px]">
          <button
            type="button"
            onClick={() => void refetch()}
            aria-label="Refresh notifications"
            title="Refresh notifications"
            className="w-[44px] h-[44px] flex items-center justify-center rounded-[12px] bg-surface border border-slate-200 text-muted hover:text-ink hover:bg-hover hover:border-line-strong transition-colors cursor-pointer"
          >
            <RefreshCw className={cn('w-[16px] h-[16px]', isFetching && 'animate-spin')} />
          </button>
          <button
            type="button"
            onClick={() => void markAllRead()}
            disabled={unreadCount === 0 || markingAll}
            className="h-[44px] px-[16px] inline-flex items-center gap-[8px] rounded-[12px] bg-surface border border-slate-200 text-ink hover:bg-hover hover:border-line-strong transition-colors cursor-pointer disabled:cursor-not-allowed disabled:text-muted disabled:hover:bg-surface disabled:hover:border-slate-200"
          >
            <CheckCheck className="w-[16px] h-[16px]" />
            Mark all as read
          </button>
        </div>
      </header>

      <div className="flex flex-wrap gap-[16px] items-start">
        {/* Feed */}
        <section
          aria-label="Notification feed"
          className="flex-[8_1_520px] min-w-0 p-[16px] sm:p-[20px] bg-surface border border-line rounded-2xl flex flex-col gap-[14px]"
        >
          <div className="flex flex-wrap justify-between items-center gap-[12px]">
            <SegTabs
              aria-label="Filter notifications"
              controls={LIST_ID}
              value={tab}
              onChange={setTab}
              items={TABS.map((t) => ({ ...t, count: counts[t.id] }))}
            />
            <span className="text-[12px] text-muted">{todayLong}</span>
          </div>

          <div id={LIST_ID} role="tabpanel" aria-label={TABS.find((t) => t.id === tab)?.label} aria-live="polite">
            {isLoading ? (
              <div className="flex flex-col gap-[4px]" aria-busy="true">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="flex items-start gap-[14px] px-[12px] py-[14px]">
                    <Skeleton className="w-[40px] h-[40px] rounded-[12px] shrink-0" />
                    <div className="flex-1 flex flex-col gap-[8px] pt-[4px]">
                      <Skeleton className="h-[12px] w-1/3" />
                      <Skeleton className="h-[10px] w-2/3" />
                    </div>
                  </div>
                ))}
              </div>
            ) : groups.length === 0 ? (
              <div className="py-[48px] flex flex-col items-center gap-[12px] text-center text-muted animate-rise">
                <span className="w-[48px] h-[48px] rounded-[14px] bg-panel border border-line flex items-center justify-center">
                  <Bell className="w-[20px] h-[20px]" />
                </span>
                <span>{tab === 'all' || tab === 'unread' ? "You're all caught up." : 'Nothing here yet.'}</span>
              </div>
            ) : (
              groups.map((g) => (
                <div key={g.key} className="flex flex-col">
                  {groups.length > 1 && (
                    <h2 className="px-[12px] pt-[8px] pb-[4px] text-[12px] font-medium text-muted">{g.label}</h2>
                  )}
                  <ul className="list-stagger flex flex-col">
                    {g.items.map(({ n, meta, at }) => {
                      const Icon = meta.icon;
                      const unread = !n.read;
                      return (
                        <li
                          key={n.id}
                          className={cn(
                            'relative flex items-start gap-[14px] px-[12px] py-[14px] rounded-[12px] transition-colors duration-200 hover:bg-raised',
                            unread && 'bg-[#141C26]'
                          )}
                        >
                          <span
                            className={cn(
                              'w-[40px] h-[40px] rounded-[12px] shrink-0 flex items-center justify-center',
                              meta.tile
                            )}
                          >
                            <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
                          </span>

                          <div className="flex-1 min-w-0 flex flex-col gap-[4px]">
                            <div className="flex items-center gap-[8px] flex-wrap">
                              {/* Stretched: the whole row opens the notification */}
                              <button
                                type="button"
                                onClick={() => openNotification(n)}
                                className={cn(
                                  "text-left font-semibold cursor-pointer outline-none after:content-[''] after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-brand-300",
                                  unread ? 'text-ink' : 'text-ink-2'
                                )}
                              >
                                {n.title}
                              </button>
                              {unread && (
                                <span className="w-[8px] h-[8px] rounded-full bg-lime animate-pop">
                                  <span className="sr-only">Unread</span>
                                </span>
                              )}
                            </div>
                            {n.body && <div className="text-[13px] text-muted break-words">{n.body}</div>}
                            <div className="text-[12px] text-muted flex gap-[10px] flex-wrap">
                              <span>{CATEGORY_LABEL[meta.category]}</span>
                              {n.tracking_number && <span className="font-mono">{n.tracking_number}</span>}
                            </div>
                          </div>

                          <div className="relative z-[1] flex flex-col items-end gap-[8px] flex-none">
                            <time
                              dateTime={n.created_at}
                              title={Number.isNaN(at.getTime()) ? undefined : at.toLocaleString('en-GB')}
                              className="text-[12px] text-muted font-mono"
                            >
                              {Number.isNaN(at.getTime()) ? '—' : timeOf(at)}
                            </time>
                            {unread && (
                              <button
                                type="button"
                                onClick={() => markRead(n)}
                                aria-label={`Mark "${n.title}" as read`}
                                className="min-h-[30px] px-[10px] rounded-[8px] border border-line-strong text-[12px] text-ink hover:bg-hover transition-colors cursor-pointer"
                              >
                                Mark read
                              </button>
                            )}
                            {n.delivery_id && (
                              <Link
                                to={`/deliveries/${n.delivery_id}`}
                                onClick={() => markRead(n)}
                                aria-label={`View delivery${n.tracking_number ? ` ${n.tracking_number}` : ''}`}
                                className="inline-flex items-center gap-[4px] text-[12px] font-medium text-lime hover:text-brand-800 transition-colors"
                              >
                                View
                                <ArrowRight className="w-[14px] h-[14px]" />
                              </Link>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Side panel */}
        <aside className="flex-[4_1_300px] min-w-0 flex flex-col gap-[16px]">
          <section
            className="card-lift animate-rise [animation-delay:120ms] p-[20px] bg-surface border border-line rounded-2xl flex flex-col gap-[14px]"
            aria-labelledby="push-alerts-title"
          >
            <div className="flex items-start justify-between gap-[12px]">
              <div>
                <h2 id="push-alerts-title" className="m-0 font-head text-[18px] font-semibold text-ink">
                  Push alerts
                </h2>
                <div className="text-[12px] text-muted mt-[4px]">On this browser or phone</div>
              </div>
              <span
                className={cn(
                  'w-[40px] h-[40px] rounded-[12px] flex items-center justify-center shrink-0',
                  push.permission === 'granted'
                    ? 'bg-[rgb(200_240_90/0.12)] text-lime'
                    : push.permission === 'denied'
                      ? 'bg-[rgb(255_107_107/0.14)] text-danger-ink'
                      : 'bg-[rgb(139_152_169/0.16)] text-ink-2'
                )}
              >
                {push.permission === 'denied' || push.permission === 'unsupported' ? (
                  <BellOff className="w-[18px] h-[18px]" />
                ) : (
                  <BellRing className="w-[18px] h-[18px]" />
                )}
              </span>
            </div>

            <div className="flex items-center justify-between gap-[12px] px-[12px] py-[12px] rounded-[12px] bg-panel border border-line">
              <span className="text-[13px] text-ink-2">
                {push.permission === 'granted'
                  ? 'Push alerts are on'
                  : push.permission === 'denied'
                    ? 'Blocked in this browser. Allow notifications in the site settings.'
                    : push.permission === 'unsupported'
                      ? 'This browser does not support push alerts.'
                      : 'Get notified on new assignments'}
              </span>
              {push.permission === 'granted' && (
                <span className="shrink-0 inline-flex items-center gap-[6px] text-[12px] font-medium text-lime bg-[rgb(200_240_90/0.12)] px-[10px] py-[4px] rounded-full">
                  <span className="w-[6px] h-[6px] rounded-full bg-lime animate-blink" />
                  Active
                </span>
              )}
              {push.permission === 'default' && (
                <button
                  type="button"
                  onClick={push.enable}
                  disabled={push.subscribing}
                  className="shrink-0 h-[36px] px-[14px] rounded-[8px] bg-lime text-on-brand text-[13px] font-semibold hover:bg-brand-800 transition-colors cursor-pointer disabled:opacity-70"
                >
                  {push.subscribing ? 'Enabling…' : 'Enable'}
                </button>
              )}
            </div>
          </section>

          <section
            className="card-lift animate-rise [animation-delay:180ms] p-[20px] bg-surface border border-line rounded-2xl flex flex-col gap-[14px]"
            aria-labelledby="notif-summary-title"
          >
            <div>
              <h2 id="notif-summary-title" className="m-0 font-head text-[18px] font-semibold text-ink">
                In your inbox
              </h2>
              <div className="text-[12px] text-muted mt-[4px]">
                {total} recent · {unreadCount} unread
              </div>
            </div>
            {total > 0 ? (
              <div className="flex h-[12px] rounded-[6px] overflow-hidden gap-[3px]" aria-hidden="true">
                {SUMMARY.filter((s) => byCategory[s.id] > 0).map((s, i) => (
                  <div
                    key={s.id}
                    className="animate-grow-x origin-left"
                    style={{
                      width: `${(byCategory[s.id] / total) * 100}%`,
                      background: s.color,
                      animationDelay: `${300 + i * 150}ms`,
                    }}
                  />
                ))}
              </div>
            ) : (
              <div className="h-[12px] rounded-[6px] bg-slate-200" aria-hidden="true" />
            )}
            <ul className="flex flex-col gap-[10px] text-[13px]">
              {SUMMARY.filter((s) => s.id !== 'other' || byCategory.other > 0).map((s) => (
                <li key={s.id} className="flex items-center gap-[10px]">
                  <span className="w-[10px] h-[10px] rounded-[3px] shrink-0" style={{ background: s.color }} />
                  <span className="flex-1 text-ink-2">{s.label}</span>
                  <b className="text-ink tabular-nums">{byCategory[s.id]}</b>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
};

export default Notifications;
