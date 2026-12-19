'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ChevronRight,
  Clock,
  Compass,
  MapPin,
} from 'lucide-react';
import { GuestBottomNavShell } from './GuestBottomNavShell';
import { useGuestPortalData } from './useGuestPortalData';
import { useWeddingLocale } from '../WeddingLocaleProvider';
import { buildWeddingHref } from '@/weds/lib/routing';
import { GuestCeremonyDetailSheet } from './GuestCeremonyDetailSheet';
import { GuestMyInfoFocusSection } from './GuestMyInfoSheet';
import {
  formatCeremonyTimeRange,
  groupCeremoniesByDay,
  resolveCeremonyDressSwatches,
} from '../shared/consumerHelpers';

interface GuestTimetableViewProps {
  slug: string;
  host: string;
  weddingId: string;
  coupleLabel: string;
}

/**
 * Clutter-Free Luxury Schedule View:
 * - Simple top Day Pills (Day 1, Day 2... — zero search/filter bars)
 * - Scannable ceremony rows with Dress Code color dots
 * - Rich Event Detail Sheet (highlights, swatches, smart in_property vs external_map wayfinding)
 */
export function GuestTimetableView({
  slug,
  host,
  weddingId,
  coupleLabel,
}: GuestTimetableViewProps) {
  const router = useRouter();
  const { activeLocale, t } = useWeddingLocale();
  const { data, loading, error, isOffline, reload } = useGuestPortalData(slug, weddingId);

  const [selectedDayKey, setSelectedDayKey] = useState<string>('');
  const [detailCeremonyId, setDetailCeremonyId] = useState<string | null>(null);
  const [openInfoSection, setOpenInfoSection] = useState<GuestMyInfoFocusSection>(null);

  useEffect(() => {
    if (data?.role === 'MOMENTS_VIEWER' || data?.isMomentsViewer) {
      router.replace(buildWeddingHref(host, slug, 'moments'));
    }
  }, [data?.role, data?.isMomentsViewer, host, slug, router]);

  const wedding = data?.wedding;
  const household = data?.household;
  const venueTz = wedding?.venueTimezone || 'Asia/Kolkata';
  const ceremonyView = data?.ceremonyView;
  const visibleCeremonies: any[] = ceremonyView?.visibleCeremonies || [];
  const detailCeremony = detailCeremonyId
    ? visibleCeremonies.find((c: any) => String(c._id) === detailCeremonyId) || null
    : null;
  const ongoingId = ceremonyView?.ongoingCeremony ? String(ceremonyView.ongoingCeremony._id) : null;

  const dayGroups = useMemo(
    () => groupCeremoniesByDay(visibleCeremonies, venueTz),
    [visibleCeremonies, venueTz]
  );

  useEffect(() => {
    if (dayGroups.length > 0 && !dayGroups.some((g) => g.dateKey === selectedDayKey)) {
      setSelectedDayKey(dayGroups[0].dateKey);
    }
  }, [dayGroups, selectedDayKey]);

  const activeGroup = dayGroups.find((g) => g.dateKey === selectedDayKey) || dayGroups[0] || null;
  const activeAlertCeremony = visibleCeremonies.find(
    (c) => (c.delayMinutes && c.delayMinutes > 0) || c.usingBackupVenue
  );

  const familyTitle = household?.householdName
    ? `${household.salutation ? `${household.salutation} ` : ''}${household.householdName}`.trim()
    : '';

  return (
    <GuestBottomNavShell
      slug={slug}
      host={host}
      activeTab="timetable"
      coupleLabel={coupleLabel}
      householdName={familyTitle}
      isOffline={isOffline}
      role={data?.role}
      weddingId={weddingId}
      data={data}
      reload={reload}
      openInfoSection={openInfoSection}
      onInfoSheetClosed={() => setOpenInfoSection(null)}
    >
      {loading && !data ? (
        <div className="weds-ornamental-card rounded-[28px] p-8 text-center text-sm text-[color:var(--wed-muted-ink)]">
          {t('msg_loading_schedule')}
        </div>
      ) : error && !data ? (
        <div className="weds-ornamental-card rounded-[28px] p-6 text-center text-sm font-semibold">
          {error}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="space-y-1">
            <h1 className="weds-editorial-heading text-2xl sm:text-3xl font-semibold">{t('title_schedule')}</h1>
            <p className="text-sm text-[color:var(--wed-muted-ink)]">
              {t('msg_schedule_subtitle')}
            </p>
          </div>

          {/* Live Alert Banner (Strictly shown only during active delay/venue override) */}
          {activeAlertCeremony && (
            <button
              type="button"
              onClick={() => setDetailCeremonyId(activeAlertCeremony?._id ? String(activeAlertCeremony._id) : null)}
              className="w-full text-left rounded-2xl px-4 py-3 bg-[color:var(--wed-badge-warn-bg)] text-[color:var(--wed-badge-warn-ink)] border border-[color:var(--wed-badge-warn-ink)]/25 flex items-center justify-between gap-3 cursor-pointer"
            >
              <div className="flex items-start gap-2.5 text-xs sm:text-sm leading-snug">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  <strong>{activeAlertCeremony.localizedTitle?.[activeLocale] || activeAlertCeremony.title}:</strong>{' '}
                  {activeAlertCeremony.usingBackupVenue
                    ? `${t('label_moved_to')} ${activeAlertCeremony.backupVenueName}`
                    : `${t('label_delayed_by_short')} ${activeAlertCeremony.delayMinutes} ${t('label_minutes')}`}
                  {activeAlertCeremony.activeNoticeReason
                    ? ` · ${activeAlertCeremony.activeNoticeReason}`
                    : ''}
                </span>
              </div>
              <ChevronRight className="w-4 h-4 shrink-0" />
            </button>
          )}

          {/* Simple Top Day Pills (Zero Search / Filter Bars) */}
          {dayGroups.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
              {dayGroups.map((g) => {
                const active = g.dateKey === activeGroup?.dateKey;
                return (
                  <button
                    key={g.dateKey}
                    type="button"
                    onClick={() => setSelectedDayKey(g.dateKey)}
                    className={`min-h-[44px] px-4 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer weds-tabular ${
                      active
                        ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent'
                        : 'bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/30'
                    }`}
                  >
                    {g.pillLabel}
                  </button>
                );
              })}
            </div>
          )}

          {/* Scannable Ceremony Rows */}
          {activeGroup ? (
            <section className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--wed-muted-ink)] px-1">
                {activeGroup.fullDateLabel}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {activeGroup.ceremonies.map((c) => {
                  const cid = String(c._id);
                  const fmt = formatCeremonyTimeRange(
                    c.startTime,
                    c.endTime,
                    c.delayMinutes || 0,
                    venueTz
                  );
                  const swatches = resolveCeremonyDressSwatches(c);
                  const venueText =
                    c.usingBackupVenue && c.backupVenueName
                      ? c.backupVenueName
                      : c.venueName || wedding?.venueName || t('label_celebration_venue');
                  const isLive = ongoingId === cid;
                  const isInProp = c.venueMode === 'in_property';

                  return (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => setDetailCeremonyId(c?._id ? String(c._id) : null)}
                      className="weds-ornamental-card w-full text-left rounded-[24px] p-4 sm:p-5 flex items-center justify-between gap-3 cursor-pointer hover:border-[color:var(--wed-primary)]/45 transition-colors"
                    >
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[color:var(--wed-primary)] weds-tabular">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            <span>{fmt.rangeLabel}</span>
                          </span>
                          {isLive && (
                            <span className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]">
                              {t('badge_live')}
                            </span>
                          )}
                          {(c.delayMinutes > 0 || c.usingBackupVenue) && (
                            <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold bg-[color:var(--wed-badge-warn-bg)] text-[color:var(--wed-badge-warn-ink)]">
                              {c.usingBackupVenue ? t('badge_venue_updated') : `+${c.delayMinutes}m`}
                            </span>
                          )}
                        </div>

                        <h2 className="weds-editorial-heading text-lg sm:text-xl font-semibold leading-snug text-[color:var(--wed-ink)]">
                          {c.localizedTitle?.[activeLocale] || c.title}
                        </h2>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <span className="inline-flex items-center gap-1.5 text-xs text-[color:var(--wed-muted-ink)] min-w-0">
                            {isInProp ? (
                              <Compass className="w-3.5 h-3.5 shrink-0 text-[color:var(--wed-accent)]" />
                            ) : (
                              <MapPin className="w-3.5 h-3.5 shrink-0 text-[color:var(--wed-accent)]" />
                            )}
                            <span className="truncate">{venueText}</span>
                          </span>

                          {/* Dress Code Color Dots */}
                          <span className="inline-flex items-center gap-1 shrink-0" aria-label={t('label_dress_code')}>
                            {swatches.slice(0, 4).map((sw, idx) => (
                              <span
                                key={`${sw.hex}-${idx}`}
                                title={sw.label}
                                className="w-3 h-3 rounded-full border border-black/15"
                                style={{ backgroundColor: sw.hex }}
                              />
                            ))}
                          </span>
                        </div>
                      </div>

                      <ChevronRight className="w-5 h-5 text-[color:var(--wed-muted-ink)] shrink-0" />
                    </button>
                  );
                })}
              </div>
            </section>
          ) : (
            <div className="weds-ornamental-card rounded-[26px] p-8 text-center text-sm text-[color:var(--wed-muted-ink)]">
              {t('msg_schedule_empty')}
            </div>
          )}
        </div>
      )}

      <GuestCeremonyDetailSheet
        ceremony={detailCeremony}
        onClose={() => setDetailCeremonyId(null)}
        slug={slug}
        wedding={wedding}
        activeLocale={activeLocale}
        onOpenMyInfo={() => setOpenInfoSection('rsvp')}
      />
    </GuestBottomNavShell>
  );
}
