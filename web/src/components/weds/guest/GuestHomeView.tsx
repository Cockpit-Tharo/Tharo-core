'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  BedDouble,
  Car,
  ChevronRight,
  Clock,
  Compass,
  HeartHandshake,
  MailOpen,
  MapPin,
  Sparkles,
} from 'lucide-react';
import { GuestBottomNavShell } from './GuestBottomNavShell';
import { useGuestPortalData } from './useGuestPortalData';
import { useWeddingLocale } from '../WeddingLocaleProvider';
import { buildWeddingHref } from '@/weds/lib/routing';
import { GuestCeremonyDetailSheet } from './GuestCeremonyDetailSheet';
import { GuestCoupleStorySheet } from './GuestCoupleStorySheet';
import { GuestMyInfoFocusSection } from './GuestMyInfoSheet';
import {
  formatCeremonyTimeRange,
  formatShortVenueTime,
  formatUnitLabel,
  getCountdownBadgeLabel,
  getWeddingParentsLine,
  isLocalGuestOrigin,
  resolveCeremonyDressSwatches,
} from '../shared/consumerHelpers';

interface GuestHomeViewProps {
  slug: string;
  host: string;
  weddingId: string;
  coupleLabel: string;
  initialOpenInfoSection?: GuestMyInfoFocusSection;
}

/**
 * Calm Luxury Guest Home (Strictly Max 3–4 Clean Cards):
 * 1. Welcome Header (Couple + both Parents' names + countdown/day badge)
 * 2. Live / Up Next Hero Card (with live delay/venue alert banner + strictly Event Details & Location)
 * 3. Conditional Stay & Pickup Summary (Outstation/NRI only; hidden for Local)
 * 4. Conditional Pending RSVP / ID Pill (auto-hides once complete)
 */
export function GuestHomeView({
  slug,
  host,
  weddingId,
  coupleLabel,
  initialOpenInfoSection = null,
}: GuestHomeViewProps) {
  const router = useRouter();
  const { activeLocale, t } = useWeddingLocale();
  const { data, loading, error, isOffline, reload } = useGuestPortalData(slug, weddingId);

  const [detailCeremonyId, setDetailCeremonyId] = useState<string | null>(null);
  const [openInfoSection, setOpenInfoSection] = useState<GuestMyInfoFocusSection>(initialOpenInfoSection);
  const [storySheetOpen, setStorySheetOpen] = useState(false);

  useEffect(() => {
    if (data?.role === 'MOMENTS_VIEWER' || data?.isMomentsViewer) {
      router.replace(buildWeddingHref(host, slug, 'moments'));
    }
  }, [data?.role, data?.isMomentsViewer, host, slug, router]);

  // Support legacy deep links like /my-stay?open=travel|id|room
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const openParam = new URLSearchParams(window.location.search).get('open');
    if (openParam === 'travel') setOpenInfoSection('travel');
    else if (openParam === 'room') setOpenInfoSection('stay');
    else if (openParam === 'id' || openParam === 'dining' || openParam === 'family') {
      setOpenInfoSection('rsvp');
    }
  }, []);

  const wedding = data?.wedding;
  const household = data?.household;
  const venueTz = wedding?.venueTimezone || 'Asia/Kolkata';
  const ceremonyView = data?.ceremonyView;
  const heroCeremony = ceremonyView?.ongoingCeremony || ceremonyView?.upNextCeremony || ceremonyView?.visibleCeremonies?.[0] || null;
  const members: any[] = data?.unlockedDetails?.members || [];
  const publishedRooms: any[] = data?.unlockedDetails?.publishedRooms || [];
  const pickupBatches: any[] = data?.unlockedDetails?.pickupBatches || [];

  const visibleCeremonies: any[] = ceremonyView?.visibleCeremonies || [];
  const detailCeremony = detailCeremonyId
    ? visibleCeremonies.find((c: any) => String(c._id) === detailCeremonyId) || heroCeremony
    : null;
  const isLocal = isLocalGuestOrigin(household);
  const primaryRoom = publishedRooms[0] || null;
  const driverBatch = pickupBatches.find((b) => b.driverName || b.driverPhoneE164) || pickupBatches[0] || null;

  const pendingAction = useMemo(() => {
    if (!household) return null;
    if (household.rsvpStatus === 'declined') return null;
    const rsvpPending = household.rsvpStatus === 'pending';
    const needsId = !isLocal && members.length > 0 && !members.some((m) => Boolean(m.hasIdDoc));
    if (!rsvpPending && !needsId) return null;
    if (rsvpPending && needsId) {
      return { label: t('msg_pending_rsvp_and_id'), section: 'rsvp' as GuestMyInfoFocusSection };
    }
    if (rsvpPending) {
      return { label: t('msg_pending_rsvp_meals'), section: 'rsvp' as GuestMyInfoFocusSection };
    }
    return { label: t('msg_pending_id_only'), section: 'rsvp' as GuestMyInfoFocusSection };
  }, [household, members, isLocal, t]);

  const parentsLine = getWeddingParentsLine(wedding);
  const countdownLabel = getCountdownBadgeLabel(
    wedding?.startDate,
    wedding?.endDate,
    wedding?.status,
    venueTz
  );

  const familyTitle = household?.householdName
    ? `${household.salutation ? `${household.salutation} ` : ''}${household.householdName}`.trim()
    : '';

  const heroFmt = heroCeremony
    ? formatCeremonyTimeRange(
        heroCeremony.startTime,
        heroCeremony.endTime,
        heroCeremony.delayMinutes || 0,
        venueTz
      )
    : null;
  const heroSwatches = heroCeremony ? resolveCeremonyDressSwatches(heroCeremony) : [];
  const heroVenueName = heroCeremony
    ? heroCeremony.usingBackupVenue && heroCeremony.backupVenueName
      ? heroCeremony.backupVenueName
      : heroCeremony.venueName || wedding?.venueName || wedding?.venueCity || t('label_celebration_venue')
    : '';
  const heroHasAlert = Boolean(heroCeremony && (heroCeremony.delayMinutes > 0 || heroCeremony.usingBackupVenue));

  const venueLinkHref = buildWeddingHref(host, slug, 'venue');

  return (
    <GuestBottomNavShell
      slug={slug}
      host={host}
      activeTab="home"
      coupleLabel={coupleLabel}
      householdName={familyTitle}
      isOffline={isOffline}
      role={data?.role}
      weddingId={weddingId}
      data={data}
      reload={reload}
      attentionDot={Boolean(pendingAction)}
      openInfoSection={openInfoSection}
      onInfoSheetClosed={() => setOpenInfoSection(null)}
    >
      {loading && !data ? (
        <div className="weds-ornamental-card rounded-[28px] p-8 text-center text-sm text-[color:var(--wed-muted-ink)]">
          {t('msg_preparing_pass')}
        </div>
      ) : error && !data ? (
        <div className="weds-ornamental-card rounded-[28px] p-6 text-center space-y-3">
          <p className="text-sm font-semibold">{error}</p>
          <button
            type="button"
            onClick={() => reload()}
            className="min-h-[44px] px-5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold cursor-pointer"
          >
            {t('cta_try_again')}
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {/* CARD 1: Editorial Welcome Header */}
          <section className="weds-ornamental-card rounded-[28px] p-6 sm:p-8 text-center space-y-2.5">
            <div className="flex justify-center">
              <span className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold bg-[color:var(--wed-primary)]/12 text-[color:var(--wed-primary)] weds-tabular">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>{countdownLabel}</span>
              </span>
            </div>

            {wedding?.sacredCrest && (
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[color:var(--wed-accent)] pt-0.5">
                {wedding.sacredCrest}
              </p>
            )}

            <h1 className="weds-editorial-heading text-3xl sm:text-4xl font-semibold tracking-tight leading-tight">
              {wedding?.coupleNames?.partner1 || coupleLabel.split('&')[0]?.trim()}{' '}
              <span className="italic text-[color:var(--wed-accent)]">&amp;</span>{' '}
              {wedding?.coupleNames?.partner2 || coupleLabel.split('&')[1]?.trim() || ''}
            </h1>

            {parentsLine && (
              <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)] leading-relaxed max-w-xl mx-auto">
                {t('label_with_blessings_of')} {parentsLine}
              </p>
            )}

            {wedding?.venueCity && (
              <p className="text-xs font-medium text-[color:var(--wed-muted-ink)]">
                {[wedding.venueName, wedding.venueCity].filter(Boolean).join(' · ')}
              </p>
            )}

            <div className="pt-1.5 flex justify-center">
              <Link
                href={buildWeddingHref(host, slug, '?view=invite&replay=1')}
                className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/40 bg-[color:var(--wed-bg)]/80 text-[color:var(--wed-ink)] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[color:var(--wed-primary)]/50 transition-colors"
              >
                <MailOpen className="w-3.5 h-3.5 text-[color:var(--wed-primary)] shrink-0" />
                <span>{t('cta_view_invitation_card')}</span>
              </Link>
            </div>
          </section>

          {/* Editorial Couple Story & Family Tree Teaser (only when enabled) */}
          {wedding?.coupleStory?.enabled && (
            <button
              type="button"
              onClick={() => setStorySheetOpen(true)}
              className="w-full text-left weds-ornamental-card rounded-[26px] p-4 sm:p-5 flex items-center justify-between gap-3.5 cursor-pointer hover:border-[color:var(--wed-primary)]/45 transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-11 h-11 rounded-2xl bg-[color:var(--wed-primary)]/12 text-[color:var(--wed-primary)] inline-flex items-center justify-center shrink-0">
                  <HeartHandshake className="w-5 h-5" />
                </span>
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[color:var(--wed-accent)]">
                    {t('label_our_story_family')}
                  </p>
                  <p className="weds-editorial-heading text-lg font-semibold text-[color:var(--wed-ink)] truncate">
                    {wedding.coupleStory.headline?.trim() || t('cta_explore_story')}
                  </p>
                  <p className="text-xs text-[color:var(--wed-muted-ink)] truncate">
                    {t('msg_story_teaser_fallback')}
                  </p>
                </div>
              </div>
              <span className="min-h-[44px] px-3.5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-xs font-semibold inline-flex items-center gap-1 shrink-0">
                <span className="hidden sm:inline">{t('cta_explore_story')}</span>
                <ChevronRight className="w-4 h-4 shrink-0" />
              </span>
            </button>
          )}

          {/* Desktop 2-Column Calm Editorial Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* CARD 2: Live / Up Next Hero Card */}
            <div className={!isLocal ? 'lg:col-span-7' : 'lg:col-span-12'}>
              {heroCeremony ? (
                <section className="weds-ornamental-card rounded-[28px] p-5 sm:p-6 space-y-4">
                  {/* Live Delay / Venue Override Alert Banner (strictly when active) */}
                  {heroHasAlert && (
                    <div className="rounded-2xl px-3.5 py-2.5 bg-[color:var(--wed-badge-warn-bg)] text-[color:var(--wed-badge-warn-ink)] border border-[color:var(--wed-badge-warn-ink)]/25 flex items-start gap-2.5 text-xs sm:text-sm">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div className="leading-snug">
                        <span className="font-semibold">
                          {heroCeremony.usingBackupVenue
                            ? `${t('label_venue_updated_to')} ${heroVenueName}`
                            : `${t('label_delayed_by')} ${heroCeremony.delayMinutes} ${t('label_minutes')}`}
                        </span>
                        {heroCeremony.activeNoticeReason && (
                          <span className="opacity-90"> · {heroCeremony.activeNoticeReason}</span>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>{ceremonyView?.ongoingCeremony ? t('label_happening_now') : t('label_up_next_short')}</span>
                    </span>
                    <div className="flex items-center gap-1.5" aria-label={t('label_dress_code')}>
                      {heroSwatches.slice(0, 4).map((sw, idx) => (
                        <span
                          key={`${sw.hex}-${idx}`}
                          title={sw.label}
                          className="w-3.5 h-3.5 rounded-full border border-black/15"
                          style={{ backgroundColor: sw.hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <h2 className="weds-editorial-heading text-2xl sm:text-3xl font-semibold leading-snug">
                      {heroCeremony.localizedTitle?.[activeLocale] || heroCeremony.title}
                    </h2>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[color:var(--wed-muted-ink)]">
                      {heroFmt && (
                        <span className="inline-flex items-center gap-1.5 weds-tabular">
                          <Clock className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0" />
                          <span>
                            {heroFmt.dayLabel} · {heroFmt.rangeLabel}
                          </span>
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1.5">
                        {heroCeremony.venueMode === 'in_property' ? (
                          <Compass className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0" />
                        ) : (
                          <MapPin className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0" />
                        )}
                        <span>{heroVenueName}</span>
                      </span>
                    </div>
                  </div>

                  {/* Strictly ONLY Event Details & Location buttons */}
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setDetailCeremonyId(heroCeremony?._id ? String(heroCeremony._id) : null)}
                      className="min-h-[46px] px-4 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span>{t('cta_event_details')}</span>
                    </button>
                    <Link
                      href={venueLinkHref}
                      className="min-h-[46px] px-4 rounded-full border border-[color:var(--wed-accent)]/40 bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] text-sm font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <MapPin className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0" />
                      <span>{t('cta_location')}</span>
                    </Link>
                  </div>
                </section>
              ) : (
                <section className="weds-ornamental-card rounded-[28px] p-6 text-center space-y-2">
                  <p className="weds-editorial-heading text-xl font-semibold">
                    {t('label_schedule_coming_soon')}
                  </p>
                  <p className="text-sm text-[color:var(--wed-muted-ink)]">
                    {t('msg_schedule_coming_soon')}
                  </p>
                </section>
              )}
            </div>

            {/* CARD 3: Conditional Stay & Pickup Summary (Outstation/NRI Only) */}
            {!isLocal && (
              <div className="lg:col-span-5 space-y-4">
                <section className="weds-ornamental-card rounded-[26px] p-5 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="weds-editorial-heading text-lg font-semibold">{t('label_stay_and_pickup')}</h3>
                    <button
                      type="button"
                      onClick={() => setOpenInfoSection('stay')}
                      className="min-h-[44px] px-2.5 text-xs font-semibold text-[color:var(--wed-primary)] inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      <span>{t('cta_manage')}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setOpenInfoSection('stay')}
                    className="w-full text-left rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 p-3.5 flex items-center gap-3 cursor-pointer hover:border-[color:var(--wed-accent)]/50 transition-colors"
                  >
                    <span className="w-10 h-10 rounded-full bg-[color:var(--wed-primary)]/12 text-[color:var(--wed-primary)] inline-flex items-center justify-center shrink-0">
                      <BedDouble className="w-5 h-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[color:var(--wed-ink)] truncate">
                        {primaryRoom
                          ? `${formatUnitLabel(primaryRoom)}${primaryRoom.wing ? ` · ${primaryRoom.wing}` : ''}`
                          : t('label_room_assigning_short')}
                      </p>
                      <p className="text-xs text-[color:var(--wed-muted-ink)] truncate mt-0.5">
                        {primaryRoom?.hotelName || wedding?.venueName || t('label_unlocks_checkin_morning')}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[color:var(--wed-muted-ink)] shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setOpenInfoSection('travel')}
                    className="w-full text-left rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 p-3.5 flex items-center gap-3 cursor-pointer hover:border-[color:var(--wed-accent)]/50 transition-colors"
                  >
                    <span className="w-10 h-10 rounded-full bg-[color:var(--wed-primary)]/12 text-[color:var(--wed-primary)] inline-flex items-center justify-center shrink-0">
                      <Car className="w-5 h-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[color:var(--wed-ink)] truncate">
                        {pickupBatches.length > 1
                          ? `${pickupBatches.length} ${t('label_family_pickups_assigned')}`
                          : driverBatch?.driverName || t('cta_add_flight_train')}
                      </p>
                      <p className="text-xs text-[color:var(--wed-muted-ink)] truncate mt-0.5 weds-tabular">
                        {driverBatch
                          ? [
                              driverBatch.vehicleLabel,
                              driverBatch.windowStart
                                ? formatShortVenueTime(driverBatch.windowStart, venueTz)
                                : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')
                          : t('msg_tap_share_arrival')}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[color:var(--wed-muted-ink)] shrink-0" />
                  </button>
                </section>
              </div>
            )}
          </div>

          {/* CARD 4: Conditional Pending RSVP / ID Pill (Auto-hides once complete) */}
          {pendingAction && (
            <button
              type="button"
              onClick={() => setOpenInfoSection(pendingAction.section)}
              className="w-full min-h-[54px] rounded-full px-5 py-3 bg-[color:var(--wed-badge-warn-bg)] text-[color:var(--wed-badge-warn-ink)] border border-[color:var(--wed-badge-warn-ink)]/25 flex items-center justify-between gap-3 text-left cursor-pointer hover:opacity-95 transition-opacity"
            >
              <span className="text-sm font-semibold leading-snug">{pendingAction.label}</span>
              <ChevronRight className="w-4 h-4 shrink-0" />
            </button>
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

      <GuestCoupleStorySheet
        open={storySheetOpen}
        onClose={() => setStorySheetOpen(false)}
        story={wedding?.coupleStory}
        coupleLabel={coupleLabel}
      />
    </GuestBottomNavShell>
  );
}
