'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  BedDouble,
  BookOpen,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  MapPin,
  Phone,
  Shirt,
  Sparkles,
  Users,
} from 'lucide-react';
import { GuestBottomNavShell } from './GuestBottomNavShell';
import { useGuestPortalData } from './useGuestPortalData';
import { useWeddingLocale } from '../WeddingLocaleProvider';
import type { WeddingThemePlugin } from '../themes/contract';
import { loadWeddingThemePlugin } from '../themes/registry';
import { BaseLuxuryCeremonyCard, CeremonyAttireSwatches } from '../themes/sharedPrimitives';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingHref } from '@/weds/lib/routing';
import { GuestCalendarPromptModal } from './GuestCalendarPromptModal';
import { GuestBottomSheet } from './GuestBottomSheet';

interface GuestTimetableViewProps {
  slug: string;
  host: string;
  weddingId: string;
  coupleLabel: string;
}

function formatTimeRange(startIso: string, endIso: string, delayMinutes = 0, timeZone = 'Asia/Kolkata') {
  const shiftMs = (delayMinutes || 0) * 60 * 1000;
  const s = new Date(new Date(startIso).getTime() + shiftMs);
  const e = new Date(new Date(endIso).getTime() + shiftMs);
  const day = s.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone,
  });
  const tf = (d: Date) =>
    d.toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone,
    });
  return { day, range: `${tf(s)} – ${tf(e)}` };
}

function getDateKeyInTz(dateInput: Date | string, timeZone = 'Asia/Kolkata'): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function GuestTimetableView({
  slug,
  host,
  weddingId,
  coupleLabel,
}: GuestTimetableViewProps) {
  const router = useRouter();
  const { t, activeLocale } = useWeddingLocale();
  const { data, loading, error, isOffline, reload } = useGuestPortalData(slug, weddingId);
  const [themePlugin, setThemePlugin] = useState<WeddingThemePlugin | null>(null);
  const [attendingDraft, setAttendingDraft] = useState<Record<string, string[]>>({});
  const [activeCeremonySheetId, setActiveCeremonySheetId] = useState<string | null>(null);
  const [sheetSelectionDirty, setSheetSelectionDirty] = useState(false);
  const [savingRsvp, setSavingRsvp] = useState(false);
  const [rsvpNotice, setRsvpNotice] = useState<string | null>(null);
  const [showCalendarModal, setShowCalendarModal] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    if (data?.role === 'MOMENTS_VIEWER' || data?.isMomentsViewer) {
      router.replace(buildWeddingHref(host, slug, 'moments'));
    }
  }, [data?.role, data?.isMomentsViewer, host, slug, router]);

  const activeThemeKey = data?.wedding?.themePresetKey;
  useEffect(() => {
    let active = true;
    if (!activeThemeKey) return;
    loadWeddingThemePlugin(activeThemeKey).then((p) => {
      if (active) setThemePlugin(p);
    });
    return () => {
      active = false;
    };
  }, [activeThemeKey]);

  const CeremonyCard = themePlugin?.CeremonyCardSkin || BaseLuxuryCeremonyCard;

  const venueTz = data?.wedding?.venueTimezone || 'Asia/Kolkata';
  const ceremonyView = data?.ceremonyView;
  const heroCeremony = ceremonyView?.ongoingCeremony || ceremonyView?.upNextCeremony;
  const visibleCeremonies: any[] = ceremonyView?.visibleCeremonies || [];
  const delayMinutes: number = ceremonyView?.delayBannerMinutes || 0;
  const household = data?.household;
  const members: any[] = data?.unlockedDetails?.members || [];
  const publishedRooms: any[] = data?.unlockedDetails?.publishedRooms || [];
  const pickupBatches: any[] = data?.unlockedDetails?.pickupBatches || [];
  const guideItems: any[] = data?.wedding?.weddingGuideItems || [];
  const invitedSeatCap: number =
    household?.invitedSeatCap ?? data?.unlockedDetails?.invitedSeatCap ?? household?.maxMembersCap ?? members.length;

  useEffect(() => {
    if (!members.length) return;
    const initial: Record<string, string[]> = {};
    for (const m of members) {
      const mId = String(m._id);
      const attending = (m.ceremonyRsvps || [])
        .filter((r: any) => r.status === 'attending')
        .map((r: any) => String(r.ceremonyId));
      initial[mId] = attending;
    }
    setAttendingDraft(initial);
    setSheetSelectionDirty(false);
  }, [members]);

  const rsvpCeremonies = useMemo(
    () => visibleCeremonies.filter((c) => !c.rsvpOverrides?.skipRsvp),
    [visibleCeremonies]
  );

  // Tier-aware Readiness Computation
  const readinessState = useMemo(() => {
    const rsvpStatus = household?.rsvpStatus || 'pending';
    const isDeclined = rsvpStatus === 'declined';
    const rsvpDone = rsvpStatus === 'confirmed' || rsvpStatus === 'partial' || isDeclined;

    const qVis = household?.inviteTier?.questionVisibility || {
      showStayNeeded: true,
      showTravelArrival: true,
      showAccessibility: true,
    };

    const dietarySet =
      members.length === 0 ||
      members.every((m) => Array.isArray(m.dietaryTags) && m.dietaryTags.length > 0);
    const hasArrivalLeg = members.some(
      (m) =>
        Array.isArray(m.travelLegs) &&
        m.travelLegs.some((l: any) => l.direction !== 'departure' && (l.carrierCode || l.arrivalTime))
    );
    const travelAndMealsDone =
      isDeclined || (dietarySet && (qVis.showTravelArrival === false || hasArrivalLeg));

    const hasIdUploaded = members.some((m) => Boolean(m.hasIdDoc));
    const idDone = isDeclined || qVis.showStayNeeded === false || hasIdUploaded;

    const steps: Array<{
      key: 'rsvp' | 'travel' | 'dining' | 'id';
      label: string;
      done: boolean;
      href?: string;
    }> = [
      {
        key: 'rsvp',
        label: 'Confirm Ceremony Attendance',
        done: rsvpDone,
      },
    ];

    if (!isDeclined) {
      if (qVis.showTravelArrival !== false) {
        steps.push({
          key: 'travel',
          label: 'Share Arrival & Meal Details',
          done: travelAndMealsDone,
          href: `${buildWeddingHref(host, slug, 'my-stay')}?open=travel`,
        });
      } else if (!dietarySet) {
        steps.push({
          key: 'dining',
          label: 'Confirm Meal Preferences',
          done: dietarySet,
          href: `${buildWeddingHref(host, slug, 'my-stay')}?open=dining`,
        });
      }

      if (qVis.showStayNeeded !== false) {
        steps.push({
          key: 'id',
          label: 'Upload Hotel Check-In ID',
          done: idDone,
          href: `${buildWeddingHref(host, slug, 'my-stay')}?open=id`,
        });
      }
    }

    const remaining = steps.filter((s) => !s.done);
    const stayAttentionCount = remaining.filter((s) => s.key !== 'rsvp').length;
    const firstMissingHref =
      remaining.find((s) => s.href)?.href || buildWeddingHref(host, slug, 'my-stay');

    const startKey = data?.wedding?.startDate ? getDateKeyInTz(data.wedding.startDate, venueTz) : '';
    const todayKey = getDateKeyInTz(new Date(), venueTz);
    const weddingStarted =
      data?.wedding?.status === 'live' ||
      Boolean(ceremonyView?.ongoingCeremony) ||
      Boolean(startKey && todayKey && todayKey >= startKey);

    return {
      isDeclined,
      steps,
      remaining,
      stayAttentionCount,
      firstMissingHref,
      weddingStarted,
    };
  }, [household, members, host, slug, data?.wedding?.startDate, data?.wedding?.status, ceremonyView?.ongoingCeremony, venueTz]);

  const primaryRoom = publishedRooms[0] || null;
  const driverBatch = pickupBatches.find((b) => b.driverPhoneE164) || pickupBatches[0] || null;

  const activeCeremonyForSheet = useMemo(
    () => visibleCeremonies.find((c) => String(c._id) === activeCeremonySheetId) || null,
    [visibleCeremonies, activeCeremonySheetId]
  );

  const toggleMemberCeremony = (memberId: string, ceremonyId: string) => {
    setRsvpNotice(null);
    setSheetSelectionDirty(true);
    setAttendingDraft((prev) => {
      const current = new Set(prev[memberId] || []);
      if (current.has(ceremonyId)) {
        current.delete(ceremonyId);
      } else {
        current.add(ceremonyId);
      }
      return { ...prev, [memberId]: Array.from(current) };
    });
  };

  const handleSaveSplitRsvp = async (overrideAllInvited = false) => {
    if (!members.length) return;
    setSavingRsvp(true);
    setRsvpNotice(null);
    try {
      const allCeremonyIds = rsvpCeremonies.map((c) => String(c._id));
      const hhQs =
        data?.isPlannerDemoPreview && household?.id
          ? `?householdId=${encodeURIComponent(String(household.id))}`
          : '';
      await weddingApiFetch(`/guest/portal/${encodeURIComponent(slug)}/me/rsvp${hhQs}`, {
        method: 'POST',
        body: JSON.stringify({
          mode: 'attending',
          memberUpdates: members.map((m) => {
            const mId = String(m._id);
            return {
              memberId: mId,
              ...(overrideAllInvited
                ? { allInvitedAttending: true, attendingCeremonyIds: allCeremonyIds }
                : { attendingCeremonyIds: attendingDraft[mId] || [] }),
            };
          }),
        }),
      });
      setSheetSelectionDirty(false);
      setActiveCeremonySheetId(null);
      setRsvpNotice(
        overrideAllInvited
          ? 'Marked all invited household members as attending your events.'
          : 'Ceremony attendance updated for your household.'
      );
      const anyAttendingSaved =
        overrideAllInvited ||
        members.some((m) => (attendingDraft[String(m._id)] || []).length > 0);
      await reload();
      if (anyAttendingSaved) {
        setShowCalendarModal(true);
      }
    } catch (err: any) {
      setRsvpNotice(err?.message || 'Could not update RSVP.');
    } finally {
      setSavingRsvp(false);
    }
  };

  const checklistCard = !readinessState.isDeclined && (
    <section
      id="wedding-readiness-checklist"
      className="weds-ornamental-card rounded-[26px] p-5 space-y-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--wed-accent)]">
            Before You Arrive
          </p>
          <h2 className="weds-editorial-heading text-xl font-semibold">
            Your Wedding Checklist
          </h2>
        </div>
        <span className="rounded-full px-3 py-1 text-xs font-semibold bg-[color:var(--wed-primary)]/12 text-[color:var(--wed-primary)] weds-tabular">
          {readinessState.steps.length - readinessState.remaining.length} of {readinessState.steps.length} Complete
        </span>
      </div>

      <div className="divide-y divide-[color:var(--wed-accent)]/20 rounded-2xl border border-[color:var(--wed-accent)]/25 bg-[color:var(--wed-bg)]/80 overflow-hidden">
        {readinessState.steps.map((step) => {
          const actionContent = (
            <div className="min-h-[54px] px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`w-6 h-6 rounded-full inline-flex items-center justify-center shrink-0 border ${
                    step.done
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'border-[color:var(--wed-accent)]/50 bg-[color:var(--wed-surface)] text-[color:var(--wed-muted-ink)]'
                  }`}
                >
                  {step.done ? <Check className="w-3.5 h-3.5" /> : <span className="w-1.5 h-1.5 rounded-full bg-current" />}
                </span>
                <span
                  className={`text-sm font-medium leading-snug ${
                    step.done ? 'text-[color:var(--wed-muted-ink)] line-through' : 'text-[color:var(--wed-ink)]'
                  }`}
                >
                  {step.label}
                </span>
              </div>
              {!step.done && (
                <ChevronRight className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0" />
              )}
            </div>
          );

          if (step.href) {
            return (
              <Link
                key={step.key}
                href={step.href}
                className="block hover:bg-[color:var(--wed-surface)]/70 transition-colors"
              >
                {actionContent}
              </Link>
            );
          }

          return (
            <button
              key={step.key}
              type="button"
              onClick={() => {
                document.getElementById('events-timeline')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="w-full text-left hover:bg-[color:var(--wed-surface)]/70 transition-colors cursor-pointer"
            >
              {actionContent}
            </button>
          );
        })}
      </div>
    </section>
  );

  const heroCard = heroCeremony && (
    <section className="weds-ornamental-card rounded-[28px] p-5 sm:p-7 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {ceremonyView?.ongoingCeremony ? t('label_happening_now') : t('label_up_next')}
            </span>
          </span>
          {heroCeremony.usingBackupVenue && (
            <span className="rounded-full px-3 py-1 text-xs font-semibold bg-amber-500/15 text-amber-800 border border-amber-500/35">
              {heroCeremony.activeNoticeReason || 'Alternate Venue'}
            </span>
          )}
        </div>

        {/* Compact Readiness Pill Inside Hero */}
        {readinessState.isDeclined ? (
          <Link
            href={buildWeddingHref(host, slug, 'moments')}
            className="min-h-[36px] px-3.5 rounded-full border border-[color:var(--wed-accent)]/40 bg-[color:var(--wed-bg)] text-xs font-semibold text-[color:var(--wed-primary)] inline-flex items-center gap-1.5"
          >
            <span>Leave a Blessing</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        ) : readinessState.remaining.length === 0 ? (
          <Link
            href={buildWeddingHref(host, slug, 'my-stay')}
            className="min-h-[36px] px-3.5 rounded-full bg-emerald-600/12 text-emerald-800 border border-emerald-600/30 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Ready ✓</span>
          </Link>
        ) : (
          <Link
            href={readinessState.firstMissingHref}
            className="min-h-[36px] px-3.5 rounded-full bg-amber-500/15 text-amber-900 border border-amber-500/35 text-xs font-semibold inline-flex items-center gap-1.5 weds-tabular"
          >
            <span>
              {readinessState.remaining.length} Step{readinessState.remaining.length === 1 ? '' : 's'} Left
            </span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>

      <div>
        <h1 className="weds-editorial-heading text-2xl sm:text-3xl font-semibold">
          {heroCeremony.localizedTitle?.[activeLocale] || heroCeremony.title}
        </h1>
        {heroCeremony.programNotes && (
          <p className="mt-1.5 text-sm text-[color:var(--wed-muted-ink)] leading-relaxed">
            {heroCeremony.programNotes}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
        <div className="rounded-2xl bg-[color:var(--wed-bg)]/85 p-3.5 border border-[color:var(--wed-accent)]/25 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[color:var(--wed-primary)]">
            <Clock className="w-4 h-4" />
            <span>{t('label_timings')}</span>
          </div>
          {(() => {
            const fmt = formatTimeRange(
              heroCeremony.startTime,
              heroCeremony.endTime,
              heroCeremony.delayMinutes,
              venueTz
            );
            return (
              <p className="weds-tabular font-medium leading-snug">
                {fmt.day} · {fmt.range}
              </p>
            );
          })()}
        </div>

        <div className="rounded-2xl bg-[color:var(--wed-bg)]/85 p-3.5 border border-[color:var(--wed-accent)]/25 space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[color:var(--wed-primary)]">
            <Shirt className="w-4 h-4" />
            <span>{t('label_dress_code')}</span>
          </div>
          <p className="font-medium leading-snug">
            {heroCeremony.localizedDressCode?.[activeLocale] || heroCeremony.dressCode}
          </p>
          <CeremonyAttireSwatches
            dressCode={heroCeremony.localizedDressCode?.[activeLocale] || heroCeremony.dressCode}
            phaseKey={heroCeremony.phaseKey}
          />
        </div>

        <div className="rounded-2xl bg-[color:var(--wed-bg)]/85 p-3.5 border border-[color:var(--wed-accent)]/25 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[color:var(--wed-primary)]">
            <MapPin className="w-4 h-4" />
            <span>{t('label_venue')}</span>
          </div>
          <p className="font-medium leading-snug">
            {heroCeremony.usingBackupVenue && heroCeremony.backupVenueName
              ? heroCeremony.backupVenueName
              : heroCeremony.venueName}
          </p>
        </div>
      </div>

      {/* Live Stay / Driver Quick Strip (when revealed or assigned) */}
      {(primaryRoom || driverBatch?.driverPhoneE164) && (
        <div className="rounded-2xl px-4 py-3 bg-[color:var(--wed-bg)]/90 border border-[color:var(--wed-accent)]/30 flex flex-wrap items-center justify-between gap-3">
          {primaryRoom && (
            <div className="flex items-center gap-2 text-sm">
              <BedDouble className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0" />
              <span className="font-semibold weds-tabular">
                Room {primaryRoom.roomNumber}
              </span>
              <span className="text-[color:var(--wed-muted-ink)]">· {primaryRoom.hotelName}</span>
            </div>
          )}
          {driverBatch?.driverPhoneE164 && (
            <a
              href={`tel:${driverBatch.driverPhoneE164}`}
              className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-primary)]/40 bg-[color:var(--wed-surface)] text-xs sm:text-sm font-semibold text-[color:var(--wed-primary)] inline-flex items-center gap-1.5"
            >
              <Phone className="w-4 h-4" />
              <span>Call Driver{driverBatch.driverName ? ` (${driverBatch.driverName})` : ''}</span>
            </a>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-3 pt-1">
        {(heroCeremony.usingBackupVenue ? heroCeremony.backupVenueMapUrl || heroCeremony.venueMapUrl : heroCeremony.venueMapUrl) && (
          <a
            href={
              heroCeremony.usingBackupVenue && heroCeremony.backupVenueMapUrl
                ? heroCeremony.backupVenueMapUrl
                : heroCeremony.venueMapUrl
            }
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-sm font-semibold"
          >
            <MapPin className="w-4 h-4" />
            <span>{t('cta_open_maps')}</span>
          </a>
        )}
        <button
          type="button"
          onClick={() => setShowCalendarModal(true)}
          className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-full border border-[color:var(--wed-accent)]/45 bg-[color:var(--wed-bg)] text-sm font-semibold text-[color:var(--wed-ink)] cursor-pointer"
        >
          <CalendarPlus className="w-4 h-4 text-[color:var(--wed-primary)]" />
          <span>{t('cta_add_calendar')}</span>
        </button>
      </div>
    </section>
  );

  return (
    <GuestBottomNavShell
      slug={slug}
      host={host}
      activeTab="timetable"
      coupleLabel={data?.wedding?.title || coupleLabel}
      isOffline={isOffline}
      isPlannerDemoPreview={data?.isPlannerDemoPreview}
      role={data?.role}
      weddingId={weddingId}
      stayAttentionCount={readinessState.stayAttentionCount}
    >
      {loading ? (
        <div className="space-y-4 animate-pulse">
          <div className="h-44 rounded-3xl bg-[color:var(--wed-surface)]" />
          <div className="h-28 rounded-2xl bg-[color:var(--wed-surface)]" />
          <div className="h-28 rounded-2xl bg-[color:var(--wed-surface)]" />
        </div>
      ) : error ? (
        <div className="weds-ornamental-card rounded-3xl p-6 text-center text-sm text-red-700">
          {error}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Live Delay Alert Banner */}
          {delayMinutes > 0 && heroCeremony && (
            <div className="rounded-2xl px-4 py-3 bg-amber-500/15 border border-amber-500/40 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-semibold text-[color:var(--wed-ink)]">
                  {t('label_delayed_by')}{' '}
                  <span className="weds-tabular">
                    +{delayMinutes} {t('label_minutes')}
                  </span>
                </p>
                <p className="text-[color:var(--wed-muted-ink)]">
                  Updated timings for {heroCeremony.title} are reflected live below.
                </p>
              </div>
            </div>
          )}

          {/* Morphing Hero Priority: Pre-Event Incomplete Checklist First -> Otherwise Hero First */}
          {!readinessState.weddingStarted && readinessState.remaining.length > 0 && !readinessState.isDeclined ? (
            <>
              {checklistCard}
              {heroCard}
            </>
          ) : (
            heroCard
          )}

          {/* Declined Household Reassurance Card */}
          {readinessState.isDeclined && (
            <section className="weds-ornamental-card rounded-[24px] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-[color:var(--wed-ink)]">
                  We&apos;ll miss having you in person
                </p>
                <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)]">
                  Plans changed? Update attendance under any ceremony below or leave a warm blessing.
                </p>
              </div>
              <Link
                href={buildWeddingHref(host, slug, 'moments')}
                className="min-h-[44px] px-4 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <span>Open Blessings Wall</span>
                <ChevronRight className="w-4 h-4" />
              </Link>
            </section>
          )}

          {/* Collapsible Wedding Guide & Know-Before-You-Go FAQ */}
          {guideItems.length > 0 && (
            <section className="weds-ornamental-card rounded-[24px] overflow-hidden">
              <button
                type="button"
                onClick={() => setGuideOpen((v) => !v)}
                className="w-full min-h-[56px] px-5 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <BookOpen className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0" />
                  <div>
                    <p className="text-sm sm:text-base font-semibold text-[color:var(--wed-ink)]">
                      Wedding Guide &amp; Helpful Tips
                    </p>
                    <p className="text-xs text-[color:var(--wed-muted-ink)] weds-tabular">
                      {guideItems.length} travel, weather &amp; venue notes for your family
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`w-5 h-5 text-[color:var(--wed-primary)] transition-transform ${
                    guideOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {guideOpen && (
                <div className="px-4 sm:px-5 pb-4 pt-1 border-t border-[color:var(--wed-accent)]/20 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {guideItems.map((item: any) => (
                    <div
                      key={item.itemId || item.title}
                      className="rounded-2xl p-3.5 bg-[color:var(--wed-bg)]/85 border border-[color:var(--wed-accent)]/25 space-y-1.5"
                    >
                      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--wed-primary)]">
                        {item.category || 'Tip'}
                      </p>
                      <p className="text-sm font-semibold text-[color:var(--wed-ink)]">{item.title}</p>
                      <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)] leading-relaxed">
                        {item.summary}
                      </p>
                      {item.linkUrl && (
                        <a
                          href={item.linkUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 min-h-[36px] text-xs font-semibold text-[color:var(--wed-primary)] underline"
                        >
                          <span>Open Guide Link</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Household Invite Tier & Quick Confirm Bar */}
          {members.length > 0 && visibleCeremonies.length > 0 && (
            <section className="weds-ornamental-card rounded-[24px] p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--wed-accent)]">
                    <Users className="w-3.5 h-3.5" />
                    <span>{household?.inviteTier?.label || 'Household Celebration Pass'}</span>
                  </div>
                  <p className="text-sm text-[color:var(--wed-muted-ink)] weds-tabular">
                    {members.length} of {invitedSeatCap} invited seat{invitedSeatCap === 1 ? '' : 's'} · Tap Update Guests inside any event below
                  </p>
                </div>

                {rsvpCeremonies.length > 0 && (
                  <button
                    type="button"
                    disabled={savingRsvp}
                    onClick={() => handleSaveSplitRsvp(true)}
                    className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-primary)]/40 bg-[color:var(--wed-bg)] text-sm font-semibold text-[color:var(--wed-primary)] cursor-pointer disabled:opacity-50"
                  >
                    {savingRsvp ? 'Saving…' : 'All Invited Attending'}
                  </button>
                )}
              </div>

              {rsvpNotice && (
                <p className="text-sm rounded-xl px-3.5 py-2.5 bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 text-[color:var(--wed-ink)]">
                  {rsvpNotice}
                </p>
              )}
            </section>
          )}

          {/* Gate 1 Scoped Invited Ceremonies Timeline */}
          <section id="events-timeline" className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="weds-editorial-heading text-xl sm:text-2xl font-semibold">
                {t('label_invited_events')}
              </h2>
              <span className="text-xs sm:text-sm font-semibold text-[color:var(--wed-muted-ink)] weds-tabular">
                {visibleCeremonies.length} events
              </span>
            </div>

            <div className="space-y-3.5">
              {visibleCeremonies.map((c) => {
                const fmt = formatTimeRange(c.startTime, c.endTime, c.delayMinutes, venueTz);
                const venueLabel =
                  c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName;
                const mapHref =
                  c.usingBackupVenue && c.backupVenueMapUrl ? c.backupVenueMapUrl : c.venueMapUrl;
                const cId = String(c._id);
                const overrides = c.rsvpOverrides || {};
                const attendingMembers = members.filter((m) =>
                  (attendingDraft[String(m._id)] || []).includes(cId)
                );

                return (
                  <div key={cId} className="space-y-2">
                    <CeremonyCard
                      title={c.localizedTitle?.[activeLocale] || c.title}
                      phaseKey={c.phaseKey}
                      dayLabel={fmt.day}
                      timeRangeLabel={fmt.range}
                      venueLabel={venueLabel}
                      dressCode={c.localizedDressCode?.[activeLocale] || c.dressCode || 'Festive Traditional'}
                      programNotes={c.programNotes}
                      delayMinutes={c.delayMinutes}
                      isSolemnRitual={Boolean(c.isSolemnRitual)}
                      usingBackupVenue={Boolean(c.usingBackupVenue)}
                      backupBadgeLabel={c.activeNoticeReason || undefined}
                      mapHref={mapHref}
                      primarySwatchColor={c.themeTokens?.primary}
                      venueTitleLabel={t('label_venue')}
                      dressCodeTitleLabel={t('label_dress_code')}
                      mapsCtaLabel="Maps"
                    />

                    {/* Calm Who's Attending Bar -> Opens Focused Sheet */}
                    {members.length > 0 && !overrides.skipRsvp && (
                      <div className="rounded-2xl px-4 py-3 bg-[color:var(--wed-surface)]/90 border border-[color:var(--wed-accent)]/25 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-sm">
                            <span className="font-semibold text-[color:var(--wed-ink)] weds-tabular">
                              {attendingMembers.length} of {members.length} Going
                            </span>
                            {overrides.pureVegOnly && (
                              <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold bg-emerald-500/12 text-emerald-800 border border-emerald-500/25">
                                {overrides.customMealLabel || 'Pure Veg Kitchen'}
                              </span>
                            )}
                            {overrides.barDisabled && (
                              <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold bg-amber-500/12 text-amber-800 border border-amber-500/25">
                                Dry Ceremony
                              </span>
                            )}
                          </div>
                          {attendingMembers.length > 0 && (
                            <p className="text-xs text-[color:var(--wed-muted-ink)] leading-snug">
                              {attendingMembers.map((m) => m.fullName).join(', ')}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSheetSelectionDirty(false);
                            setActiveCeremonySheetId(cId);
                          }}
                          className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-primary)]/40 bg-[color:var(--wed-bg)] text-sm font-semibold text-[color:var(--wed-primary)] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                        >
                          <Users className="w-4 h-4" />
                          <span>Update Guests</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* Focused Ceremony Member Split RSVP Sheet */}
      <GuestBottomSheet
        open={Boolean(activeCeremonyForSheet)}
        onClose={() => {
          setSheetSelectionDirty(false);
          setActiveCeremonySheetId(null);
        }}
        title={
          activeCeremonyForSheet
            ? `Who's Attending ${activeCeremonyForSheet.localizedTitle?.[activeLocale] || activeCeremonyForSheet.title}?`
            : "Who's Attending?"
        }
        subtitle={
          activeCeremonyForSheet
            ? (() => {
                const f = formatTimeRange(
                  activeCeremonyForSheet.startTime,
                  activeCeremonyForSheet.endTime,
                  activeCeremonyForSheet.delayMinutes,
                  venueTz
                );
                return `${f.day} · ${f.range}`;
              })()
            : undefined
        }
        hasUnsavedChanges={sheetSelectionDirty}
        footer={
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                setSheetSelectionDirty(false);
                setActiveCeremonySheetId(null);
              }}
              className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/40 bg-[color:var(--wed-bg)] text-sm font-semibold text-[color:var(--wed-ink)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingRsvp}
              onClick={() => handleSaveSplitRsvp(false)}
              className="flex-1 sm:flex-none min-h-[44px] px-6 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {savingRsvp ? 'Saving…' : 'Save Attendance'}
            </button>
          </div>
        }
      >
        {activeCeremonyForSheet && (
          <div className="space-y-2.5">
            {members.map((m) => {
              const mId = String(m._id);
              const cId = String(activeCeremonyForSheet._id);
              const isAttending = (attendingDraft[mId] || []).includes(cId);
              return (
                <button
                  key={mId}
                  type="button"
                  onClick={() => toggleMemberCeremony(mId, cId)}
                  className={`w-full min-h-[54px] px-4 py-3 rounded-2xl border flex items-center justify-between gap-3 text-left cursor-pointer transition-colors ${
                    isAttending
                      ? 'bg-[color:var(--wed-primary)]/10 border-[color:var(--wed-primary)] text-[color:var(--wed-ink)]'
                      : 'bg-[color:var(--wed-surface)] border-[color:var(--wed-accent)]/30 text-[color:var(--wed-muted-ink)]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-base font-semibold text-[color:var(--wed-ink)] leading-snug">
                      {m.fullName}
                    </p>
                    <p className="text-xs text-[color:var(--wed-muted-ink)]">
                      {m.ageGroup === 'elder' ? 'Elder Guest' : m.ageGroup === 'child' ? 'Child' : 'Adult'}
                      {Array.isArray(m.dietaryTags) && m.dietaryTags.length > 0
                        ? ` · ${m.dietaryTags.join(', ')}`
                        : ''}
                    </p>
                  </div>
                  <span
                    className={`w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0 border ${
                      isAttending
                        ? 'bg-[color:var(--wed-primary)] border-[color:var(--wed-primary)] text-[color:var(--wed-bg)]'
                        : 'border-[color:var(--wed-accent)]/50 bg-[color:var(--wed-bg)]'
                    }`}
                  >
                    {isAttending && <Check className="w-4 h-4" />}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </GuestBottomSheet>

      <GuestCalendarPromptModal
        open={showCalendarModal}
        onClose={() => setShowCalendarModal(false)}
        slug={slug}
        host={host}
        coupleLabel={data?.wedding?.title || coupleLabel}
        accessToken={household?.accessToken}
        householdId={household?.id ? String(household.id) : undefined}
        isPlannerDemoPreview={Boolean(data?.isPlannerDemoPreview)}
        attendingCeremonies={visibleCeremonies.filter((c) => {
          const cid = String(c._id);
          const hasAnyAttending = members.some((m) => (attendingDraft[String(m._id)] || []).includes(cid));
          return hasAnyAttending || members.length === 0;
        })}
      />
    </GuestBottomNavShell>
  );
}
