import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Eye, LocateFixed, MapPin, MapPinOff, Smartphone, UploadCloud } from 'lucide-react';
import { Button, Modal, useToast } from '../common';
import { useLocationSharing, type SharingState } from '../../context/LocationSharingContext';
import { useDismiss } from '../../layouts/DashboardLayout/useDismiss';
import { formatAgo } from '../../utils/geo';
import { cn } from '../../utils/cn';

const PILL: Record<SharingState | 'off', { dot: string; label: string; short: string; pulse?: boolean }> = {
  off: { dot: 'bg-[#8B98A9]', label: 'Off duty', short: 'Off' },
  inactive: { dot: 'bg-[#8B98A9]', label: 'Off duty', short: 'Off' },
  'needs-consent': { dot: 'bg-warn', label: 'Turn on location', short: 'Location', pulse: true },
  starting: { dot: 'bg-warn', label: 'Finding GPS…', short: 'GPS…', pulse: true },
  live: { dot: 'bg-lime', label: 'On duty · Live', short: 'Live', pulse: true },
  paused: { dot: 'bg-warn', label: 'Location paused', short: 'Paused' },
  blocked: { dot: 'bg-danger', label: 'Location blocked', short: 'Blocked' },
  unsupported: { dot: 'bg-danger', label: 'No GPS', short: 'No GPS' },
  error: { dot: 'bg-danger', label: 'Location error', short: 'Error' },
};

/** Ask for the browser permission inside the click, so phones show the prompt. */
const primeBrowserPermission = () => {
  if ('geolocation' in navigator) {
    navigator.geolocation.getCurrentPosition(
      () => {},
      () => {},
      { enableHighAccuracy: true, timeout: 15_000 }
    );
  }
};

export const LocationConsentModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onAccept: () => void;
  busy?: boolean;
}> = ({ isOpen, onClose, onAccept, busy }) => (
  <Modal
    isOpen={isOpen}
    onClose={onClose}
    size="sm"
    title="Share your location while on duty?"
    description="Your dispatcher uses it to assign nearby orders and help customers."
    footer={
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onClose}>
          Not now
        </Button>
        <Button variant="primary" size="sm" isLoading={busy} onClick={onAccept} leftIcon={<LocateFixed className="w-4 h-4" />}>
          Allow &amp; go on duty
        </Button>
      </div>
    }
  >
    <ul className="space-y-3 text-[13px] text-ink">
      <li className="flex gap-3">
        <Eye className="w-4 h-4 mt-0.5 text-lime shrink-0" />
        <span>
          <strong>Who sees it:</strong> your Admin and Manager. A customer sees you only while their parcel is{' '}
          <em>Out for Delivery</em>.
        </span>
      </li>
      <li className="flex gap-3">
        <MapPinOff className="w-4 h-4 mt-0.5 text-lime shrink-0" />
        <span>
          <strong>When:</strong> only while you are <em>On duty</em>. Switch to <em>Off duty</em> at any time to stop.
        </span>
      </li>
      <li className="flex gap-3">
        <Smartphone className="w-4 h-4 mt-0.5 text-lime shrink-0" />
        <span>
          <strong>Keep the app open</strong> on your screen while delivering. Phones pause location when the app is
          closed or the screen is locked.
        </span>
      </li>
    </ul>
    <p className="mt-4 text-[12px] text-muted">Your browser will ask for location permission next. Choose “Allow”.</p>
  </Modal>
);

/** Header control for Agents: duty switch + live location status. */
export const DutyToggle: React.FC = () => {
  const sharing = useLocationSharing();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(ref, open, close);

  useEffect(() => {
    if (!open) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [open]);

  if (!sharing?.enabled) return null;

  const { onDuty, state, lastFix, lastSentAt, queued, error, updatingDuty, hasConsent, dutyStatus } = sharing;
  const pill = PILL[onDuty ? state : 'off'];
  const blockedByAdmin = dutyStatus === 'Inactive';

  const changeDuty = async (goOn: boolean) => {
    if (goOn && !hasConsent) {
      setOpen(false);
      setConsentOpen(true);
      return;
    }
    try {
      if (goOn) primeBrowserPermission();
      await sharing.setDuty(goOn);
      toast.success(goOn ? 'You are on duty. Live location is on.' : 'You are off duty. Location sharing stopped.');
    } catch {
      toast.error('Could not change your duty status. Check your connection and try again.');
    }
  };

  const acceptConsent = async () => {
    primeBrowserPermission();
    sharing.giveConsent();
    try {
      if (!onDuty) await sharing.setDuty(true);
      setConsentOpen(false);
      toast.success('You are on duty. Live location is on.');
    } catch {
      toast.error('Could not go on duty. Check your connection and try again.');
    }
  };

  const status = (() => {
    if (!onDuty) {
      return {
        icon: <MapPinOff className="w-5 h-5 text-muted" />,
        title: 'You are off duty',
        text: 'Your location is not shared.',
      };
    }
    switch (state) {
      case 'live':
        return {
          icon: <CheckCircle2 className="w-5 h-5 text-lime" />,
          title: 'Sharing your live location',
          text: lastSentAt
            ? `Last sent ${formatAgo(new Date(lastSentAt).toISOString(), now)}${
                lastFix?.accuracyM ? ` · accurate to ±${lastFix.accuracyM} m` : ''
              }`
            : 'Connecting…',
        };
      case 'needs-consent':
        return {
          icon: <MapPin className="w-5 h-5 text-warn-ink" />,
          title: 'Location sharing is off',
          text: 'Turn it on so your dispatcher can see you on the map.',
        };
      case 'starting':
        return {
          icon: <LocateFixed className="w-5 h-5 text-warn-ink animate-pulse" />,
          title: 'Finding your GPS…',
          text: error || 'This can take a few seconds outdoors.',
        };
      case 'paused':
        return {
          icon: <AlertTriangle className="w-5 h-5 text-warn-ink" />,
          title: 'Paused: app is in the background',
          text: 'Keep Delivery CRM open on your screen while delivering.',
        };
      case 'blocked':
        return {
          icon: <AlertTriangle className="w-5 h-5 text-danger-ink" />,
          title: 'Location is blocked',
          text: 'Tap the lock icon next to the web address → Site settings → Location → Allow. Then reload the app.',
        };
      default:
        return {
          icon: <AlertTriangle className="w-5 h-5 text-danger-ink" />,
          title: 'Location is not working',
          text: error || 'Reload the app and try again.',
        };
    }
  })();

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Duty and location: ${pill.label}`}
        className={cn(
          'inline-flex items-center gap-2 h-11 rounded-xl border bg-surface pl-3 pr-3.5 text-[12px] font-semibold text-ink transition-colors cursor-pointer outline-none focus-visible:ring-4 focus-visible:ring-brand-100',
          open ? 'border-line-strong bg-hover' : 'border-slate-200 hover:bg-hover hover:border-line-strong'
        )}
      >
        <span className="relative flex w-2 h-2" aria-hidden="true">
          {pill.pulse && <span className={cn('absolute inset-0 rounded-full opacity-60 animate-ping', pill.dot)} />}
          <span className={cn('relative w-2 h-2 rounded-full', pill.dot)} />
        </span>
        <span className="sm:hidden">{pill.short}</span>
        <span className="hidden sm:inline">{pill.label}</span>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 bg-brand-950/60 z-40 sm:hidden animate-fade-in" onClick={close} aria-hidden="true" />
          <div
            role="dialog"
            aria-label="Duty and location"
            className="fixed inset-x-3 top-[64px] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[340px] bg-surface border border-line rounded-2xl shadow-[0_28px_60px_-20px_rgb(0_0_0/0.85)] z-50 animate-pop-in origin-top-right overflow-hidden"
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-line">
              <div>
                <div className="text-[14px] font-semibold text-ink">{onDuty ? 'On duty' : 'Off duty'}</div>
                <div className="text-[12px] text-muted">
                  {blockedByAdmin ? 'Your account is inactive. Contact your manager.' : 'Location is shared only while on duty'}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={onDuty}
                aria-label="On duty"
                disabled={updatingDuty || blockedByAdmin}
                onClick={() => changeDuty(!onDuty)}
                className={cn(
                  'w-11 h-[26px] p-[3px] rounded-[13px] shrink-0 cursor-pointer transition-colors duration-[250ms] disabled:opacity-50 disabled:cursor-not-allowed outline-none focus-visible:ring-4 focus-visible:ring-brand-100',
                  onDuty ? 'bg-lime' : 'bg-[#2A3646]'
                )}
              >
                {/* Knob as in the design: dark, springs across */}
                <span
                  className={cn(
                    'block w-5 h-5 rounded-full bg-canvas transition-transform duration-[250ms] ease-[cubic-bezier(.3,1.4,.5,1)]',
                    onDuty ? 'translate-x-[18px]' : 'translate-x-0'
                  )}
                />
              </button>
            </div>

            <div className="px-4 py-4 flex gap-3">
              <div className="shrink-0 mt-0.5">{status.icon}</div>
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-ink">{status.title}</div>
                <p className="text-[12px] text-muted mt-0.5 leading-relaxed">{status.text}</p>
                {onDuty && state === 'needs-consent' && (
                  <Button
                    size="sm"
                    className="mt-3"
                    onClick={() => {
                      setOpen(false);
                      setConsentOpen(true);
                    }} leftIcon={<LocateFixed className="w-4 h-4" />}>
                    Turn on location
                  </Button>
                )}
                {queued > 1 && (
                  <p className="mt-2 inline-flex items-center gap-1.5 text-[12px] text-warn-ink">
                    <UploadCloud className="w-3.5 h-3.5" /> {queued} points waiting to send
                  </p>
                )}
              </div>
            </div>

            <div className="px-4 py-3 bg-panel border-t border-line text-[11px] text-muted leading-relaxed">
              Seen by your Admin and Manager. A customer sees you only while their parcel is out for delivery.
            </div>
          </div>
        </>
      )}

      {/* Portal: the header's backdrop blur would trap a fixed-position dialog inside it */}
      {createPortal(
        <LocationConsentModal
          isOpen={consentOpen}
          onClose={() => setConsentOpen(false)}
          onAccept={acceptConsent}
          busy={updatingDuty}
        />,
        document.body
      )}
    </div>
  );
};

export default DutyToggle;
