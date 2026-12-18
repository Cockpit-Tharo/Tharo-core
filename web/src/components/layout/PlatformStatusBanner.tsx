'use client';

import React, { useState } from 'react';
import { AlertTriangle, Megaphone, PauseCircle, ShieldAlert, X } from 'lucide-react';
import type { PlatformStatusState } from '@/hooks/usePlatformStatus';

export function PlatformStatusBanner({ status }: { status: PlatformStatusState | null }) {
  const [dismissedAnn, setDismissedAnn] = useState(false);

  if (!status) return null;

  const downtimeMode = status.downtime?.mode || status.mode || 'operational';
  const showDowntimeStrip = downtimeMode === 'banner' || downtimeMode === 'read_only';
  const showAnnouncement = Boolean(status.announcement?.enabled && status.announcement?.text && !dismissedAnn);

  if (!showDowntimeStrip && !showAnnouncement) return null;

  return (
    <div className="shrink-0 space-y-1">
      {showDowntimeStrip && (
        <div
          role="status"
          className={`w-full px-4 py-2 text-[12px] flex flex-wrap items-center justify-center gap-2 border-b ${
            downtimeMode === 'read_only'
              ? 'bg-amber-50/95 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30 text-amber-900 dark:text-amber-200'
              : 'bg-slate-50/95 dark:bg-white/[0.06] border-slate-200/80 dark:border-white/10 text-[#111827] dark:text-[#f4f5f7]'
          }`}
        >
          {downtimeMode === 'read_only' ? (
            <PauseCircle className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          )}
          <span className="font-semibold">{status.downtime?.title || 'Maintenance Notice'}</span>
          {status.downtime?.message && <span>{status.downtime.message}</span>}
          {status.downtime?.etaText && (
            <span className="font-medium tabular-nums">({status.downtime.etaText})</span>
          )}
        </div>
      )}

      {showAnnouncement && (
        <div
          className={`w-full px-4 py-1.5 text-[12px] flex items-center justify-center gap-2 border-b ${
            status.announcement.severity === 'critical'
              ? 'bg-rose-50/95 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30 text-rose-900 dark:text-rose-200'
              : status.announcement.severity === 'warn'
                ? 'bg-amber-50/95 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30 text-amber-900 dark:text-amber-200'
                : 'bg-white/90 dark:bg-[#14161c]/95 border-slate-200/80 dark:border-white/10 text-[#111827] dark:text-[#f4f5f7]'
          }`}
        >
          <Megaphone className="h-3.5 w-3.5 shrink-0" />
          <span>{status.announcement.text}</span>
          {status.announcement.linkUrl && /^https?:\/\//i.test(status.announcement.linkUrl) && (
            <a
              href={status.announcement.linkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold"
            >
              {status.announcement.linkLabel || 'Learn more'}
            </a>
          )}
          {status.announcement.dismissible !== false && (
            <button
              type="button"
              onClick={() => setDismissedAnn(true)}
              aria-label="Dismiss announcement"
              className="ml-2 p-0.5 rounded hover:bg-black/[0.06] dark:hover:bg-white/[0.1] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function PlatformMaintenanceScreen({ status }: { status: PlatformStatusState }) {
  return (
    <main className="min-h-screen w-full flex items-center justify-center px-4 py-10 bg-[#f0f2f5] dark:bg-[#0a0a0c] text-[#111827] dark:text-[#f4f5f7]">
      <div className="w-full max-w-[440px] rounded-[24px] border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-7 space-y-4 text-center shadow-[0_18px_48px_rgba(0,0,0,0.08)]">
        <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#111827] dark:bg-white text-white dark:text-[#111827]">
          <ShieldAlert className="h-5 w-5" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-[19px] font-semibold tracking-[-0.015em]">
            {status.downtime?.title || 'Scheduled Maintenance'}
          </h1>
          <p className="text-[13px] text-[#5c6670] dark:text-[#9ca3af] leading-relaxed">
            {status.downtime?.message ||
              'We are performing scheduled upgrades. Your WhatsApp conversations continue safely in the background.'}
          </p>
        </div>
        {(status.downtime?.etaText || status.downtime?.endsAt) && (
          <div className="rounded-xl bg-black/[0.04] dark:bg-white/[0.06] px-3 py-2 text-[12px] font-medium tabular-nums">
            {status.downtime.etaText ||
              `Expected back: ${new Date(status.downtime.endsAt!).toLocaleString('en-IN')}`}
          </div>
        )}
      </div>
    </main>
  );
}
