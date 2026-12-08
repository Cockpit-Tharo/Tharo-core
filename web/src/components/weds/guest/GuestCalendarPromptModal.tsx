'use client';

import React, { useMemo } from 'react';
import { Bell, CalendarCheck2, CalendarPlus, Download, ExternalLink, Sparkles, X } from 'lucide-react';
import { buildWeddingAbsoluteUrl } from '@/weds/lib/routing';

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

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Save ceremony reminders to phone calendar"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-[color:var(--wed-bg)] border-t sm:border border-[color:var(--wed-accent)]/35 p-5 sm:p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[11px] uppercase tracking-[0.18em] font-semibold text-[color:var(--wed-primary)] inline-flex items-center gap-1.5">
              <CalendarCheck2 className="w-3.5 h-3.5" />
              <span>Attendance Confirmed</span>
            </p>
            <h2 className="weds-editorial-heading text-xl sm:text-2xl font-semibold text-[color:var(--wed-ink)]">
              Save Ceremony Reminders
            </h2>
            <p className="text-xs text-[color:var(--wed-muted-ink)] leading-relaxed">
              Add your confirmed ceremonies to your phone calendar so your device rings automatically 1 hour &amp; 15 minutes before each function.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close calendar reminder prompt"
            className="w-8 h-8 rounded-full border border-[color:var(--wed-accent)]/30 bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 1-Tap Apple Subscription (`webcal://`) + Universal .ics Download */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <a
            href={webcalUrl}
            className="min-h-[46px] px-4 py-2.5 rounded-2xl bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 text-center shadow-xs"
          >
            <CalendarPlus className="w-4 h-4 shrink-0" />
            <span>Subscribe on Apple Calendar</span>
          </a>

          <a
            href={httpIcsUrl}
            download={`${slug}-my-schedule.ics`}
            className="min-h-[46px] px-4 py-2.5 rounded-2xl border border-[color:var(--wed-primary)]/40 bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 text-center"
          >
            <Download className="w-4 h-4 shrink-0 text-[color:var(--wed-primary)]" />
            <span>Download .ics (With Alarms)</span>
          </a>
        </div>

        {/* Quick 1-Tap Google Calendar Links per Attending Ceremony */}
        {attendingCeremonies.length > 0 && (
          <div className="rounded-2xl bg-[color:var(--wed-surface)]/85 border border-[color:var(--wed-accent)]/25 p-3.5 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--wed-accent)]">
              Add Directly to Google Calendar ({attendingCeremonies.length})
            </p>
            <div className="space-y-1.5 max-h-44 overflow-y-auto scrollbar-none">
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
                    className="flex items-center justify-between gap-2 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 px-3 py-2 text-xs font-medium text-[color:var(--wed-ink)] hover:border-[color:var(--wed-primary)]/45 transition-colors"
                  >
                    <span className="truncate">{c.title}</span>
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

        <div className="rounded-2xl bg-[color:var(--wed-surface)]/70 border border-[color:var(--wed-accent)]/20 px-3.5 py-2.5 text-[11.5px] text-[color:var(--wed-muted-ink)] flex items-start gap-2">
          <Bell className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0 mt-0.5" />
          <span>
            You&apos;ll also receive automatic WhatsApp prep reminders 2 hours before each function and instant alerts if timings or venues change.
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[40px] rounded-full border border-[color:var(--wed-accent)]/35 text-xs font-semibold text-[color:var(--wed-ink)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-[color:var(--wed-primary)]" />
          <span>Done</span>
        </button>
      </div>
    </div>
  );
}
