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
    const requireIdProof = Boolean(
      data?.rsvpFieldPolicy?.requireIdProofForOutstation ??
        (wedding?.rsvpConfig?.requireIdProofForOutstation && !isLocal)
    );
    const needsId =
      requireIdProof && members.length > 0 && !members.some((m) => Boolean(m.hasIdDoc));
    if (!rsvpPending && !needsId) return null;
    if (rsvpPending && needsId) {
      return { label: t('msg_pending_rsvp_and_id'), section: 'rsvp' as GuestMyInfoFocusSection };
    }
    if (rsvpPending) {
      return { label: t('msg_pending_rsvp_meals'), section: 'rsvp' as GuestMyInfoFocusSection };
    }
    return { label: t('msg_pending_id_only'), section: 'rsvp' as GuestMyInfoFocusSection };
  }, [household, members, isLocal, data?.rsvpFieldPolicy?.requireIdProofForOutstation, wedding?.rsvpConfig?.requireIdProofForOutstation, t]);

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
          {/* CARD 1: Atmospheric Painted Courtyard Hero */}
          <section className="relative overflow-hidden rounded-[22px] border border-[color:var(--wed-accent)]/35 bg-[#FAF5EB] shadow-[0_14px_34px_-24px_rgba(46,20,2,0.45)]">
            <img
              src="/themes/royal-haveli/bg-aangan-mobile.webp"
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 w-full h-full object-cover object-bottom opacity-35"
            />
            <img
              src="/themes/royal-haveli/toran.webp"
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute top-0 inset-x-0 w-full h-14 object-cover object-top opacity-85"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#FFFDF8]/72 via-[#FAF5EB]/86 to-[#FAF5EB]/96"
            />

            <div className="relative z-10 px-6 pt-16 pb-7 sm:px-10 sm:pt-18 sm:pb-9 text-center space-y-2.5">
              <p className="weds-eyebrow !text-[color:var(--wed-primary)] weds-tabular">
                {countdownLabel}
              </p>

              {wedding?.sacredCrest && (
                <p className="text-[11px] font-medium tracking-[0.16em] text-[color:var(--wed-ink)]/75">
                  {wedding.sacredCrest}
                </p>
              )}

              <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.06] pt-0.5">
                {wedding?.coupleNames?.partner1 || coupleLabel.split('&')[0]?.trim()}{' '}
                <span className="italic font-normal text-[color:var(--wed-accent)]">&amp;</span>{' '}
                {wedding?.coupleNames?.partner2 || coupleLabel.split('&')[1]?.trim() || ''}
              </h1>

              <div className="mx-auto w-24 h-px bg-gradient-to-r from-transparent via-[color:var(--wed-accent)]/65 to-transparent" />

              {parentsLine && (
                <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)] leading-relaxed max-w-md mx-auto">
                  {t('label_with_blessings_of')} {parentsLine}
                </p>
              )}

              {wedding?.venueCity && (
                <p className="text-[11px] uppercase tracking-[0.18em] font-medium text-[color:var(--wed-ink)]/70 pt-0.5">
                  {wedding.venueName &&
                  wedding.venueName.toLowerCase().includes(String(wedding.venueCity).toLowerCase())
                    ? wedding.venueName
                    : [wedding.venueName, wedding.venueCity].filter(Boolean).join(' · ')}
                </p>
              )}

              <div className="pt-2.5 flex justify-center">
                <Link
                  href={buildWeddingHref(host, slug, '?view=invite&replay=1')}
                  className="min-h-[40px] px-5 rounded-full border border-[color:var(--wed-accent)]/50 bg-[#FFFDF9]/90 text-[color:var(--wed-ink)] text-xs font-semibold tracking-[0.06em] inline-flex items-center gap-2 hover:border-[color:var(--wed-primary)]/60 transition-colors"
                >
                  <MailOpen strokeWidth={1.6} className="w-3.5 h-3.5 text-[color:var(--wed-primary)] shrink-0" />
                  <span>{t('cta_view_invitation_card')}</span>
                </Link>
              </div>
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
                <section className="weds-ornamental-card rounded-[20px] p-5 sm:p-7 space-y-5">
                  {/* Live Delay / Venue Override Alert Banner (strictly when active) */}
                  {heroHasAlert && (
                    <div className="rounded-xl px-3.5 py-2.5 bg-[color:var(--wed-badge-warn-bg)] text-[color:var(--wed-badge-warn-ink)] border border-[color:var(--wed-badge-warn-ink)]/25 flex items-start gap-2.5 text-xs sm:text-sm">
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

                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-[color:var(--wed-accent)]/25">
                    <span className="inline-flex items-center gap-2 weds-eyebrow !text-[color:var(--wed-primary)]">
                      {ceremonyView?.ongoingCeremony && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--wed-primary)]" />
                      )}
                      <span>{ceremonyView?.ongoingCeremony ? t('label_happening_now') : t('label_up_next_short')}</span>
                    </span>
                    <div className="flex items-center gap-1.5" aria-label={t('label_dress_code')}>
                      {heroSwatches.slice(0, 4).map((sw, idx) => (
                        <span
                          key={`${sw.hex}-${idx}`}
                          title={sw.label}
                          className="w-3 h-3 rounded-full ring-1 ring-inset ring-black/15"
                          style={{ backgroundColor: sw.hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <h2 className="weds-editorial-heading text-3xl sm:text-[34px] font-semibold leading-[1.12]">
                      {heroCeremony.localizedTitle?.[activeLocale] || heroCeremony.title}
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 text-xs sm:text-sm text-[color:var(--wed-muted-ink)]">
                      {heroFmt && (
                        <span className="inline-flex items-center gap-2 weds-tabular">
                          <Clock strokeWidth={1.6} className="w-4 h-4 text-[color:var(--wed-accent)] shrink-0" />
                          <span>
                            {heroFmt.dayLabel} · {heroFmt.rangeLabel}
                          </span>
                        </span>
                      )}
                      <span className="inline-flex items-center gap-2">
                        {heroCeremony.venueMode === 'in_property' ? (
                          <Compass strokeWidth={1.6} className="w-4 h-4 text-[color:var(--wed-accent)] shrink-0" />
                        ) : (
                          <MapPin strokeWidth={1.6} className="w-4 h-4 text-[color:var(--wed-accent)] shrink-0" />
                        )}
                        <span className="truncate">{heroVenueName}</span>
                      </span>
                    </div>
                  </div>

                  {/* Strictly ONLY Event Details & Location buttons */}
                  <div className="flex flex-wrap gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setDetailCeremonyId(heroCeremony?._id ? String(heroCeremony._id) : null)}
                      className="flex-1 min-w-[132px] min-h-[44px] px-5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-xs tracking-[0.06em] uppercase font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-95 transition-opacity"
                    >
                      <span>{t('cta_event_details')}</span>
                    </button>
                    <Link
                      href={venueLinkHref}
                      className="flex-1 min-w-[132px] min-h-[44px] px-5 rounded-full border border-[color:var(--wed-accent)]/45 bg-[#FFFDF9] text-[color:var(--wed-ink)] text-xs tracking-[0.06em] uppercase font-semibold inline-flex items-center justify-center gap-1.5 hover:border-[color:var(--wed-primary)]/50 transition-colors"
                    >
                      <MapPin strokeWidth={1.6} className="w-3.5 h-3.5 text-[color:var(--wed-primary)] shrink-0" />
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

            {/* CARD 3: Conditional Stay & Pickup Stationery Sheet (Outstation/NRI Only — zero nested SaaS boxes!) */}
            {!isLocal && (
              <div className="lg:col-span-5">
                <section className="weds-ornamental-card rounded-[20px] p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-[color:var(--wed-accent)]/25">
                    <h3 className="weds-eyebrow !text-[color:var(--wed-ink)]">{t('label_stay_and_pickup')}</h3>
                    <button
                      type="button"
                      onClick={() => setOpenInfoSection('stay')}
                      className="min-h-[36px] text-xs font-semibold text-[color:var(--wed-primary)] inline-flex items-center gap-0.5 cursor-pointer hover:underline"
                    >
                      <span>{t('cta_manage')}</span>
                      <ChevronRight strokeWidth={1.6} className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setOpenInfoSection('stay')}
                    className="w-full text-left py-4 flex items-center gap-3.5 cursor-pointer group border-b border-[color:var(--wed-accent)]/20"
                  >
                    <BedDouble strokeWidth={1.5} className="w-5 h-5 text-[color:var(--wed-primary)] shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="weds-editorial-heading text-lg font-semibold leading-tight truncate group-hover:text-[color:var(--wed-primary)] transition-colors">
                        {primaryRoom
                          ? `${formatUnitLabel(primaryRoom)}${primaryRoom.wing ? ` · ${primaryRoom.wing}` : ''}`
                          : t('label_room_assigning_short')}
                      </p>
                      <p className="text-xs text-[color:var(--wed-muted-ink)] truncate mt-0.5">
                        {primaryRoom?.hotelName || wedding?.venueName || t('label_unlocks_checkin_morning')}
                      </p>
                    </div>
                    <ChevronRight strokeWidth={1.6} className="w-4 h-4 text-[color:var(--wed-accent)] shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setOpenInfoSection('travel')}
                    className="w-full text-left pt-4 pb-1 flex items-center gap-3.5 cursor-pointer group"
                  >
                    <Car strokeWidth={1.5} className="w-5 h-5 text-[color:var(--wed-primary)] shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="weds-editorial-heading text-lg font-semibold leading-tight truncate group-hover:text-[color:var(--wed-primary)] transition-colors">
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
                    <ChevronRight strokeWidth={1.6} className="w-4 h-4 text-[color:var(--wed-accent)] shrink-0" />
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
