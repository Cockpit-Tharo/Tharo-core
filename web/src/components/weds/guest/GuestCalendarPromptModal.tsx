'use client';

import React, { useMemo } from 'react';
import { Bell, CalendarPlus, Download, ExternalLink, Sparkles } from 'lucide-react';
import { buildWeddingAbsoluteUrl } from '@/weds/lib/routing';
import { GuestBottomSheet } from './GuestBottomSheet';
import { useWeddingLocale } from '../WeddingLocaleProvider';

interface GuestCalendarPromptModalProps {
  open: boolean;
  onClose: () => void;
  slug: string;
  host: string;
  coupleLabel: string;
  accessToken?: string;
  householdId?: string;
  isPlannerDemoPreview?: boolean;
  attendingCeremonies: Array<{
    _id: string;
    title: string;
    startTime: string;
    endTime: string;
    delayMinutes?: number;
    venueName?: string;
    backupVenueName?: string;
    usingBackupVenue?: boolean;
    activeNoticeReason?: string;
    dressCode?: string;
  }>;
}

function toGoogleUtc(raw: string | Date, delayMinutes = 0): string {
  const d = new Date(new Date(raw).getTime() + (delayMinutes || 0) * 60000);
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

/**
 * Post-RSVP Device Calendar Prompt:
 * Guides confirmed guests to save reminders to Apple Calendar (`webcal://` live subscription),
 * Google Calendar (1-tap templates), or universal `.ics` import with built-in -60m / -15m alarms.
 */
export function GuestCalendarPromptModal({
  open,
  onClose,
  slug,
  host,
  coupleLabel,
  accessToken,
  householdId,
  isPlannerDemoPreview,
  attendingCeremonies,
}: GuestCalendarPromptModalProps) {
  const { t } = useWeddingLocale();
  const { httpIcsUrl, webcalUrl } = useMemo(() => {
    const qs =
      isPlannerDemoPreview && householdId
        ? `?householdId=${encodeURIComponent(householdId)}&attendingOnly=1`
        : accessToken
        ? `?token=${encodeURIComponent(accessToken)}&attendingOnly=1`
        : '?attendingOnly=1';
    const full = buildWeddingAbsoluteUrl(slug, `calendar.ics${qs}`, host);
    const cal = full.replace(/^https?:\/\//i, 'webcal://');
    return { httpIcsUrl: full, webcalUrl: cal };
  }, [slug, host, accessToken, householdId, isPlannerDemoPreview]);

  return (
    <GuestBottomSheet
      open={open}
      onClose={onClose}
      title={t('title_save_reminders')}
      subtitle={t('sub_save_reminders')}
      maxWidth="lg"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[44px] rounded-full border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-bg)] text-sm font-semibold text-[color:var(--wed-ink)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Sparkles className="w-4 h-4 text-[color:var(--wed-primary)]" />
          <span>{t('cta_done')}</span>
        </button>
      }
    >
      <div className="space-y-4">
        {/* 1-Tap Apple Subscription (`webcal://`) + Universal .ics Download */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <a
            href={webcalUrl}
            className="min-h-[46px] px-4 py-2.5 rounded-2xl bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 text-center shadow-xs"
          >
            <CalendarPlus className="w-4 h-4 shrink-0" />
            <span>{t('cta_subscribe_apple')}</span>
          </a>

          <a
            href={httpIcsUrl}
            download={`${slug}-my-schedule.ics`}
            className="min-h-[46px] px-4 py-2.5 rounded-2xl border border-[color:var(--wed-primary)]/40 bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 text-center"
          >
            <Download className="w-4 h-4 shrink-0 text-[color:var(--wed-primary)]" />
            <span>{t('cta_download_ics_alarms')}</span>
          </a>
        </div>

        {/* Quick 1-Tap Google Calendar Links per Attending Ceremony */}
        {attendingCeremonies.length > 0 && (
          <div className="rounded-2xl bg-[color:var(--wed-surface)]/85 border border-[color:var(--wed-accent)]/25 p-3.5 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--wed-primary)]">
              {t('label_add_google_cal')} ({attendingCeremonies.length})
            </p>
            <div className="space-y-1.5 max-h-48 overflow-y-auto scrollbar-none">
              {attendingCeremonies.map((c) => {
                const venue =
                  c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName || '';
                const startUtc = toGoogleUtc(c.startTime, c.delayMinutes);
                const endUtc = toGoogleUtc(c.endTime, c.delayMinutes);
                const gcalUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
                  `${coupleLabel} — ${c.title}`
                )}&dates=${startUtc}/${endUtc}&location=${encodeURIComponent(
                  venue
                )}&details=${encodeURIComponent(
                  `${c.activeNoticeReason ? `${c.activeNoticeReason} | ` : ''}Dress Code: ${
                    c.dressCode || 'Festive Traditional'
                  }`
                )}`;
                return (
                  <a
                    key={String(c._id)}
                    href={gcalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-2 min-h-[44px] rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 px-3 py-2 text-xs font-medium text-[color:var(--wed-ink)] hover:border-[color:var(--wed-primary)]/45 transition-colors"
                  >
                    <span className="whitespace-normal break-words">{c.title}</span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[color:var(--wed-primary)] shrink-0">
                      <span>Google Cal</span>
                      <ExternalLink className="w-3 h-3" />
                    </span>
                  </a>
                );
              })}
            </div>
          </div>
        )}

        <div className="rounded-2xl bg-[color:var(--wed-surface)]/70 border border-[color:var(--wed-accent)]/20 px-3.5 py-2.5 text-xs text-[color:var(--wed-muted-ink)] flex items-start gap-2">
          <Bell className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0 mt-0.5" />
          <span>{t('msg_cal_whatsapp_hint')}</span>
        </div>
      </div>
    </GuestBottomSheet>
  );
}
