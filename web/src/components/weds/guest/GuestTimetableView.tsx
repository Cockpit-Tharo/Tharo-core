'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CalendarPlus, Check, Clock, MapPin, Shirt, Sparkles, Users } from 'lucide-react';
import { GuestBottomNavShell } from './GuestBottomNavShell';
import { useGuestPortalData } from './useGuestPortalData';
import { useWeddingLocale } from '../WeddingLocaleProvider';
import type { WeddingThemePlugin } from '../themes/contract';
import { loadWeddingThemePlugin } from '../themes/registry';
import { BaseLuxuryCeremonyCard, CeremonyAttireSwatches } from '../themes/sharedPrimitives';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingHref } from '@/weds/lib/routing';
import { GuestCalendarPromptModal } from './GuestCalendarPromptModal';

interface GuestTimetableViewProps {
  slug: string;
  host: string;
  weddingId: string;
  coupleLabel: string;
}

function formatTimeRange(startIso: string, endIso: string, delayMinutes = 0) {
  const shiftMs = (delayMinutes || 0) * 60 * 1000;
  const s = new Date(new Date(startIso).getTime() + shiftMs);
  const e = new Date(new Date(endIso).getTime() + shiftMs);
  const day = s.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  const tf = (d: Date) =>
    d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
  return { day, range: `${tf(s)} – ${tf(e)}` };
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
  const [rsvpDirty, setRsvpDirty] = useState(false);
  const [savingRsvp, setSavingRsvp] = useState(false);
  const [rsvpNotice, setRsvpNotice] = useState<string | null>(null);
  const [showCalendarModal, setShowCalendarModal] = useState(false);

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

  const ceremonyView = data?.ceremonyView;
  const heroCeremony = ceremonyView?.ongoingCeremony || ceremonyView?.upNextCeremony;
  const visibleCeremonies: any[] = ceremonyView?.visibleCeremonies || [];
  const delayMinutes: number = ceremonyView?.delayBannerMinutes || 0;
  const household = data?.household;
  const members: any[] = data?.unlockedDetails?.members || [];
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
    setRsvpDirty(false);
  }, [members]);

  const rsvpCeremonies = useMemo(
    () => visibleCeremonies.filter((c) => !c.rsvpOverrides?.skipRsvp),
    [visibleCeremonies]
  );

  const toggleMemberCeremony = (memberId: string, ceremonyId: string) => {
    setRsvpNotice(null);
    setRsvpDirty(true);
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
      setRsvpDirty(false);
      setRsvpNotice(
        overrideAllInvited
          ? 'Marked all invited household members as attending your events.'
          : 'Per-ceremony RSVP saved for your household.'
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

  return (
    <GuestBottomNavShell
      slug={slug}
      host={host}
      activeTab="timetable"
      coupleLabel={data?.wedding?.title || coupleLabel}
      isOffline={isOffline}
      isPlannerDemoPreview={data?.isPlannerDemoPreview}
      role={data?.role}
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
              <div className="text-xs sm:text-sm">
                <p className="font-semibold text-[color:var(--wed-ink)]">
                  {t('label_delayed_by')} <span className="weds-tabular">+{delayMinutes} {t('label_minutes')}</span>
                </p>
                <p className="text-[color:var(--wed-muted-ink)]">
                  Updated timings for {heroCeremony.title} are reflected live below.
                </p>
              </div>
            </div>
          )}

          {/* Active / Up Next Hero Card */}
          {heroCeremony && (
            <section className="weds-ornamental-card rounded-[28px] p-5 sm:p-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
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

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs sm:text-sm">
                <div className="rounded-2xl bg-[color:var(--wed-bg)]/85 p-3.5 border border-[color:var(--wed-accent)]/25 space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-[color:var(--wed-primary)]">
                    <Clock className="w-4 h-4" />
                    <span>{t('label_timings')}</span>
                  </div>
                  {(() => {
                    const fmt = formatTimeRange(
                      heroCeremony.startTime,
                      heroCeremony.endTime,
                      heroCeremony.delayMinutes
                    );
                    return (
                      <p className="weds-tabular font-medium">
                        {fmt.day} · {fmt.range}
                      </p>
                    );
                  })()}
                </div>

                <div className="rounded-2xl bg-[color:var(--wed-bg)]/85 p-3.5 border border-[color:var(--wed-accent)]/25 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-semibold text-[color:var(--wed-primary)]">
                    <Shirt className="w-4 h-4" />
                    <span>{t('label_dress_code')}</span>
                  </div>
                  <p className="font-medium">
                    {heroCeremony.localizedDressCode?.[activeLocale] || heroCeremony.dressCode}
                  </p>
                  <CeremonyAttireSwatches
                    dressCode={heroCeremony.localizedDressCode?.[activeLocale] || heroCeremony.dressCode}
                    phaseKey={heroCeremony.phaseKey}
                  />
                </div>

                <div className="rounded-2xl bg-[color:var(--wed-bg)]/85 p-3.5 border border-[color:var(--wed-accent)]/25 space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-[color:var(--wed-primary)]">
                    <MapPin className="w-4 h-4" />
                    <span>{t('label_venue')}</span>
                  </div>
                  <p className="font-medium">
                    {heroCeremony.usingBackupVenue && heroCeremony.backupVenueName
                      ? heroCeremony.backupVenueName
                      : heroCeremony.venueName}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-1">
                {(heroCeremony.usingBackupVenue ? heroCeremony.backupVenueMapUrl || heroCeremony.venueMapUrl : heroCeremony.venueMapUrl) && (
                  <a
                    href={
                      heroCeremony.usingBackupVenue && heroCeremony.backupVenueMapUrl
                        ? heroCeremony.backupVenueMapUrl
                        : heroCeremony.venueMapUrl
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 min-h-[42px] px-5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-xs sm:text-sm font-semibold"
                  >
                    <MapPin className="w-4 h-4" />
                    <span>{t('cta_open_maps')}</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setShowCalendarModal(true)}
                  className="inline-flex items-center gap-2 min-h-[42px] px-5 rounded-full border border-[color:var(--wed-accent)]/45 bg-[color:var(--wed-bg)] text-xs sm:text-sm font-semibold text-[color:var(--wed-ink)] cursor-pointer"
                >
                  <CalendarPlus className="w-4 h-4 text-[color:var(--wed-primary)]" />
                  <span>{t('cta_add_calendar')}</span>
                </button>
              </div>
            </section>
          )}

          {/* Household Invite Tier & Quick Split RSVP Bar */}
          {members.length > 0 && visibleCeremonies.length > 0 && (
            <section className="weds-ornamental-card rounded-[24px] p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--wed-accent)]">
                    <Users className="w-3.5 h-3.5" />
                    <span>
                      {household?.inviteTier?.label || 'Household Celebration Pass'}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)] weds-tabular">
                    {members.length} of {invitedSeatCap} invited seat{invitedSeatCap === 1 ? '' : 's'} in household · Tap names under each ceremony to confirm split attendance
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {rsvpCeremonies.length > 0 && (
                    <button
                      type="button"
                      disabled={savingRsvp}
                      onClick={() => handleSaveSplitRsvp(true)}
                      className="min-h-[38px] px-4 rounded-full border border-[color:var(--wed-primary)]/40 bg-[color:var(--wed-bg)] text-xs font-semibold text-[color:var(--wed-primary)] cursor-pointer disabled:opacity-50"
                    >
                      All Invited Attending
                    </button>
                  )}
                  {rsvpDirty && (
                    <button
                      type="button"
                      disabled={savingRsvp}
                      onClick={() => handleSaveSplitRsvp(false)}
                      className="min-h-[38px] px-4 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {savingRsvp ? 'Saving...' : 'Save Ceremony RSVP'}
                    </button>
                  )}
                </div>
              </div>

              {rsvpNotice && (
                <p className="text-xs rounded-xl px-3 py-2 bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 text-[color:var(--wed-ink)]">
                  {rsvpNotice}
                </p>
              )}
            </section>
          )}

          {/* Gate 1 Scoped Invited Ceremonies Timeline */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="weds-editorial-heading text-xl sm:text-2xl font-semibold">
                {t('label_invited_events')}
              </h2>
              <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)] weds-tabular">
                {visibleCeremonies.length} events
              </span>
            </div>

            <div className="space-y-3">
              {visibleCeremonies.map((c) => {
                const fmt = formatTimeRange(c.startTime, c.endTime, c.delayMinutes);
                const venueLabel =
                  c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName;
                const mapHref =
                  c.usingBackupVenue && c.backupVenueMapUrl ? c.backupVenueMapUrl : c.venueMapUrl;
                const cId = String(c._id);
                const overrides = c.rsvpOverrides || {};
                const attendingMembersCount = members.filter((m) =>
                  (attendingDraft[String(m._id)] || []).includes(cId)
                ).length;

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

                    {/* Per-Ceremony Overrides + Household Member Split RSVP Row */}
                    {members.length > 0 && !overrides.skipRsvp && (
                      <div className="rounded-2xl px-4 py-3 bg-[color:var(--wed-surface)]/80 border border-[color:var(--wed-accent)]/25 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-semibold text-[color:var(--wed-ink)] weds-tabular">
                              Attending: {attendingMembersCount} / {members.length}
                            </span>
                            {overrides.pureVegOnly && (
                              <span className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold bg-emerald-500/12 text-emerald-800 border border-emerald-500/25">
                                {overrides.customMealLabel || 'Pure Veg Kitchen'}
                              </span>
                            )}
                            {overrides.barDisabled && (
                              <span className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold bg-amber-500/12 text-amber-800 border border-amber-500/25">
                                Dry Ceremony (Mocktails)
                              </span>
                            )}
                          </div>
                          {rsvpDirty && (
                            <button
                              type="button"
                              disabled={savingRsvp}
                              onClick={() => handleSaveSplitRsvp(false)}
                              className="text-xs font-semibold text-[color:var(--wed-primary)] underline cursor-pointer disabled:opacity-50"
                            >
                              {savingRsvp ? 'Saving...' : 'Save'}
                            </button>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {members.map((m) => {
                            const mId = String(m._id);
                            const isAttending = (attendingDraft[mId] || []).includes(cId);
                            return (
                              <button
                                key={mId}
                                type="button"
                                onClick={() => toggleMemberCeremony(mId, cId)}
                                className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                                  isAttending
                                    ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] border-transparent'
                                    : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-muted-ink)] border-[color:var(--wed-accent)]/35'
                                }`}
                              >
                                {isAttending && <Check className="w-3.5 h-3.5 shrink-0" />}
                                <span>{m.fullName}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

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
