'use client';

import React from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  Clock,
  Compass,
  ExternalLink,
  MapPin,
  Shirt,
  Sparkles,
} from 'lucide-react';
import { GuestBottomSheet } from './GuestBottomSheet';
import {
  formatCeremonyTimeRange,
  resolveCeremonyDressSwatches,
} from '../shared/consumerHelpers';

interface GuestCeremonyDetailSheetProps {
  ceremony: any | null;
  onClose: () => void;
  slug: string;
  wedding: any;
  activeLocale?: string;
  onOpenMyInfo?: () => void;
}

export function GuestCeremonyDetailSheet({
  ceremony,
  onClose,
  slug,
  wedding,
  activeLocale = 'en',
  onOpenMyInfo,
}: GuestCeremonyDetailSheetProps) {
  if (!ceremony) return null;

  const venueTz = wedding?.venueTimezone || 'Asia/Kolkata';
  const transitBuffer = Number(wedding?.rsvpConfig?.transitBufferMinutes ?? 45);
  const title = ceremony.localizedTitle?.[activeLocale] || ceremony.title;
  const fmt = formatCeremonyTimeRange(
    ceremony.startTime,
    ceremony.endTime,
    ceremony.delayMinutes || 0,
    venueTz
  );
  const isInProperty = ceremony.venueMode === 'in_property';
  const activeVenueName =
    ceremony.usingBackupVenue && ceremony.backupVenueName
      ? ceremony.backupVenueName
      : ceremony.venueName || wedding?.venueName || 'Celebration Venue';
  const activeMapUrl =
    ceremony.usingBackupVenue && ceremony.backupVenueMapUrl
      ? ceremony.backupVenueMapUrl
      : ceremony.venueMapUrl || wedding?.venueMapUrl || '';
  const swatches = resolveCeremonyDressSwatches(ceremony);
  const hasAlert = Boolean(ceremony.delayMinutes > 0 || ceremony.usingBackupVenue);

  return (
    <GuestBottomSheet
      open={Boolean(ceremony)}
      onClose={onClose}
      title={title}
      subtitle={`${fmt.dayLabel} · ${fmt.rangeLabel}`}
      maxWidth="md"
    >
      {/* Live Delay / Venue Override Alert */}
      {hasAlert && (
        <div className="rounded-2xl p-3.5 bg-[color:var(--wed-badge-warn-bg)] text-[color:var(--wed-badge-warn-ink)] border border-[color:var(--wed-badge-warn-ink)]/25 flex items-start gap-2.5 text-sm">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-0.5 leading-snug">
            <p className="font-semibold">
              {ceremony.usingBackupVenue
                ? `Venue shifted to ${activeVenueName}`
                : `Schedule running ${ceremony.delayMinutes} mins later`}
            </p>
            {ceremony.activeNoticeReason && (
              <p className="text-xs opacity-90">{ceremony.activeNoticeReason}</p>
            )}
          </div>
        </div>
      )}

      {/* Highlights & Program Notes */}
      {ceremony.programNotes && (
        <section className="rounded-2xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25 p-4 space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[color:var(--wed-accent)] inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Highlights</span>
          </p>
          <p className="text-sm text-[color:var(--wed-ink)] leading-relaxed">
            {ceremony.programNotes}
          </p>
        </section>
      )}

      {/* Dress Code & Swatches */}
      <section className="rounded-2xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25 p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--wed-primary)]">
          <Shirt className="w-4 h-4 shrink-0" />
          <span>Dress Code &amp; Palette</span>
        </div>
        <p className="text-sm font-semibold text-[color:var(--wed-ink)] leading-snug">
          {ceremony.dressCode || 'Festive Indian Traditional'}
        </p>
        <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
          {swatches.map((sw, idx) => (
            <span
              key={`${sw.hex}-${idx}`}
              className="inline-flex items-center gap-2 rounded-full px-2.5 py-1 bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/20 text-xs font-medium text-[color:var(--wed-ink)]"
            >
              <span
                className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                style={{ backgroundColor: sw.hex }}
              />
              <span>{sw.label}</span>
            </span>
          ))}
        </div>
      </section>

      {/* Context-Aware Wayfinding (In-Property vs External Map) */}
      <section className="rounded-2xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25 p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--wed-primary)]">
          {isInProperty ? (
            <Compass className="w-4 h-4 shrink-0" />
          ) : (
            <MapPin className="w-4 h-4 shrink-0" />
          )}
          <span>{isInProperty ? 'Inside the Property' : 'Venue & Directions'}</span>
        </div>

        <div className="space-y-1">
          <p className="text-base font-semibold text-[color:var(--wed-ink)]">{activeVenueName}</p>
          {isInProperty ? (
            <p className="text-sm text-[color:var(--wed-muted-ink)] leading-relaxed">
              {ceremony.wayfindingNote ||
                `Follow property celebration signage inside ${wedding?.venueName || 'the resort'} to ${activeVenueName}.`}
            </p>
          ) : (
            <p className="text-xs text-[color:var(--wed-muted-ink)] inline-flex items-center gap-1.5 weds-tabular">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>Allow ~{transitBuffer} min transit buffer from hotel / city</span>
            </p>
          )}
        </div>

        {!isInProperty && activeMapUrl && (
          <a
            href={activeMapUrl}
            target="_blank"
            rel="noreferrer"
            className="w-full min-h-[46px] px-4 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <MapPin className="w-4 h-4 shrink-0" />
            <span>Open in Google Maps</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>
        )}
      </section>

      {/* Subtle Secondary Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <a
          href={`/api/wedding/guest/portal/${encodeURIComponent(slug)}/me/calendar.ics`}
          className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-bg)] text-xs font-semibold text-[color:var(--wed-ink)] inline-flex items-center gap-1.5"
        >
          <CalendarPlus className="w-3.5 h-3.5 shrink-0" />
          <span>Add to Calendar</span>
        </a>
        {onOpenMyInfo && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenMyInfo();
            }}
            className="min-h-[44px] px-4 rounded-full bg-[color:var(--wed-primary)]/12 text-[color:var(--wed-primary)] text-xs font-semibold cursor-pointer"
          >
            Update Family RSVP
          </button>
        )}
      </div>
    </GuestBottomSheet>
  );
}
