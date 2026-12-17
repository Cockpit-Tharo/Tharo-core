'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BedDouble,
  Car,
  Check,
  Clock,
  FileUp,
  Home,
  LogOut,
  MailOpen,
  MessageCircle,
  Phone,
  PlaneLanding,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { GuestBottomSheet } from './GuestBottomSheet';
import { GuestIdMaskingModal } from './GuestIdMaskingModal';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingHref, buildWeddingPlannerHref } from '@/weds/lib/routing';
import { clearOfflineGuestPass } from '@/weds/lib/offlineVault';
import {
  buildHospitalityEntries,
  formatHour12,
  formatShortVenueTime,
  formatUnitLabel,
  isLocalGuestOrigin,
} from '../shared/consumerHelpers';

export type GuestMyInfoFocusSection = 'rsvp' | 'stay' | 'travel' | null;

interface GuestMyInfoSheetProps {
  open: boolean;
  onClose: () => void;
  slug: string;
  host: string;
  weddingId?: string;
  data: any;
  reload: () => Promise<void>;
  initialSection?: GuestMyInfoFocusSection;
}

function toDatetimeLocalValue(iso?: string | Date | null): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return new Date(dt.getTime() - dt.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

const DEFAULT_MEAL_TAGS = ['Veg', 'Non-Veg', 'Jain', 'Kids Meal'];

export function GuestMyInfoSheet({
  open,
  onClose,
  slug,
  host,
  weddingId,
  data,
  reload,
  initialSection = null,
}: GuestMyInfoSheetProps) {
  const wedding = data?.wedding;
  const household = data?.household;
  const role: string | null = data?.role || null;
  const isReadOnlyPreview = Boolean(data?.isPlannerDemoPreview || role === 'HOST' || role === 'PLANNER');
  const members: any[] = data?.unlockedDetails?.members || [];
  const publishedRooms: any[] = data?.unlockedDetails?.publishedRooms || [];
  const pickupBatches: any[] = data?.unlockedDetails?.pickupBatches || [];
  const visibleCeremonies: any[] = data?.ceremonyView?.visibleCeremonies || [];
  const venueTz = wedding?.venueTimezone || 'Asia/Kolkata';

  const isLocal = isLocalGuestOrigin(household);
  const showRoomSection = !isLocal || publishedRooms.length > 0;
  const showTravelSection = !isLocal;

  const mealTagOptions: string[] = useMemo(() => {
    const raw = wedding?.rsvpConfig?.mealTags;
    if (Array.isArray(raw) && raw.length > 0) {
      return raw.filter((tag: any) => typeof tag === 'string' && tag.trim().length > 0);
    }
    const dietaryOpts = (wedding?.rsvpConfig?.dietaryOptions || [])
      .filter((d: any) => d?.enabled !== false && d?.label)
      .map((d: any) => String(d.label));
    return dietaryOpts.length > 0 ? dietaryOpts : DEFAULT_MEAL_TAGS;
  }, [wedding?.rsvpConfig?.mealTags, wedding?.rsvpConfig?.dietaryOptions]);

  // Member RSVP (`attending | maybe | declined`) + Per-Ceremony Selection + Meal + Sangeet Dance draft
  const [memberDraft, setMemberDraft] = useState<
    Record<string, { status: 'attending' | 'maybe' | 'declined'; mealTag: string; ceremonyIds: string[] }>
  >({});
  const [danceOptIn, setDanceOptIn] = useState(false);
  const [savingRsvp, setSavingRsvp] = useState(false);

  // Request +1 extra seat inline state
  const [plusOneOpen, setPlusOneOpen] = useState(false);
  const [plusOneName, setPlusOneName] = useState('');
  const [plusOneNote, setPlusOneNote] = useState('');
  const [submittingPlusOne, setSubmittingPlusOne] = useState(false);

  const allowMaybeRsvp = wedding?.rsvpConfig?.allowMaybeRsvp !== false;
  const allowDanceOptIn = Boolean(wedding?.rsvpConfig?.allowDanceOptIn);

  // ID Proof upload state
  const [dpdpConsent, setDpdpConsent] = useState(true);
  const [pendingMask, setPendingMask] = useState<{ file: File; memberId: string; memberName: string } | null>(null);
  const [uploadingMemberId, setUploadingMemberId] = useState<string | null>(null);
  const [deletingMemberId, setDeletingMemberId] = useState<string | null>(null);

  // Early check-in request state
  const [requestingEarly, setRequestingEarly] = useState(false);

  // Travel state
  const [arrivalMode, setArrivalMode] = useState<'flight' | 'train' | 'road'>('flight');
  const [arrivalCode, setArrivalCode] = useState('');
  const [arrivalDateTime, setArrivalDateTime] = useState('');
  const [departureCode, setDepartureCode] = useState('');
  const [departureDateTime, setDepartureDateTime] = useState('');
  const [savingTravel, setSavingTravel] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (!open) return;
    setNotice(null);
    setErrorMsg(null);
    const allRsvpCerIds = visibleCeremonies
      .filter((c) => !c.rsvpOverrides?.skipRsvp)
      .map((c) => String(c._id));
    const nextDraft: Record<
      string,
      { status: 'attending' | 'maybe' | 'declined'; mealTag: string; ceremonyIds: string[] }
    > = {};
    for (const m of members) {
      const mId = String(m._id);
      const rsvps = Array.isArray(m.ceremonyRsvps) ? m.ceremonyRsvps : [];
      const hasExplicitDecline = rsvps.length > 0 && rsvps.every((r: any) => r.status === 'declined');
      const hasMaybe =
        household?.rsvpStatus === 'maybe' ||
        (rsvps.length > 0 && rsvps.some((r: any) => r.status === 'maybe'));
      const status: 'attending' | 'maybe' | 'declined' =
        hasExplicitDecline || household?.rsvpStatus === 'declined'
          ? 'declined'
          : hasMaybe
            ? 'maybe'
            : 'attending';
      const attendingOrMaybeIds = rsvps
        .filter((r: any) => r.status === 'attending' || r.status === 'maybe')
        .map((r: any) => String(r.ceremonyId))
        .filter((id: string) => allRsvpCerIds.includes(id));
      const ceremonyIds =
        status === 'declined'
          ? []
          : attendingOrMaybeIds.length > 0
            ? attendingOrMaybeIds
            : allRsvpCerIds;
      const firstTag =
        Array.isArray(m.dietaryTags) && m.dietaryTags.length > 0
          ? String(m.dietaryTags[0])
          : mealTagOptions[0] || 'Veg';
      nextDraft[mId] = { status, mealTag: firstTag, ceremonyIds };
    }
    setMemberDraft(nextDraft);
    setDanceOptIn(Boolean(household?.sangeetPerformanceOptIn));

    const primaryMember = members[0];
    const arrival = (primaryMember?.travelLegs || []).find((l: any) => l.direction !== 'departure');
    const departure = (primaryMember?.travelLegs || []).find((l: any) => l.direction === 'departure');
    setArrivalMode(arrival?.mode || 'flight');
    setArrivalCode(arrival?.carrierCode || '');
    setArrivalDateTime(toDatetimeLocalValue(arrival?.arrivalTime));
    setDepartureCode(departure?.carrierCode || '');
    setDepartureDateTime(toDatetimeLocalValue(departure?.departureTime || departure?.arrivalTime));
  }, [open, members, household?.rsvpStatus, household?.sangeetPerformanceOptIn, mealTagOptions]);

  useEffect(() => {
    if (!open || !initialSection) return;
    const timer = window.setTimeout(() => {
      const targetId =
        initialSection === 'stay'
          ? 'guest-info-section-stay'
          : initialSection === 'travel'
            ? 'guest-info-section-travel'
            : 'guest-info-section-rsvp';
      document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [open, initialSection]);

  const handleSaveFamilyRsvp = async () => {
    if (!members.length) return;
    setSavingRsvp(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const rsvpCeremonyIds = visibleCeremonies
        .filter((c) => !c.rsvpOverrides?.skipRsvp)
        .map((c) => String(c._id));
      const statuses = members.map((m) => memberDraft[String(m._id)]?.status || 'attending');
      const anyAttending = statuses.some((s) => s === 'attending');
      const anyMaybe = statuses.some((s) => s === 'maybe');
      const mode: 'attending' | 'maybe' | 'declined' = anyAttending
        ? 'attending'
        : anyMaybe
          ? 'maybe'
          : 'declined';

      await weddingApiFetch(`/guest/portal/${encodeURIComponent(slug)}/me/rsvp`, {
        method: 'POST',
        body: JSON.stringify({
          mode,
          sangeetPerformanceOptIn: allowDanceOptIn ? danceOptIn : undefined,
          memberUpdates: members.map((m) => {
            const mId = String(m._id);
            const draft = memberDraft[mId] || {
              status: 'attending',
              mealTag: mealTagOptions[0] || 'Veg',
              ceremonyIds: rsvpCeremonyIds,
            };
            const chosenCerIds = draft.ceremonyIds.length > 0 ? draft.ceremonyIds : rsvpCeremonyIds;
            return {
              memberId: mId,
              attendingCeremonyIds: draft.status === 'attending' ? chosenCerIds : [],
              maybeCeremonyIds: draft.status === 'maybe' ? chosenCerIds : [],
              dietaryTags: draft.mealTag ? [draft.mealTag] : [],
            };
          }),
        }),
      });
      setNotice(
        mode === 'maybe'
          ? 'Saved as Will Decide Later — you can confirm anytime.'
          : 'Family RSVP & meal preferences saved.'
      );
      await reload();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to save RSVP preferences.');
    } finally {
      setSavingRsvp(false);
    }
  };

  const handleSubmitPlusOneRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plusOneName.trim()) return;
    setSubmittingPlusOne(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      await weddingApiFetch(`/guest/portal/${encodeURIComponent(slug)}/me/extra-seat-request`, {
        method: 'POST',
        body: JSON.stringify({
          guestName: plusOneName.trim(),
          requestedExtraSeats: 1,
          note: plusOneNote.trim() || undefined,
        }),
      });
      setPlusOneName('');
      setPlusOneNote('');
      setPlusOneOpen(false);
      setNotice('Extra seat (+1) request sent to the wedding planners for approval.');
      await reload();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not submit extra seat request.');
    } finally {
      setSubmittingPlusOne(false);
    }
  };

  const handleUploadMaskedId = async (maskedFile: File) => {
    if (!pendingMask) return;
    const { memberId } = pendingMask;
    setPendingMask(null);
    setUploadingMemberId(memberId);
    setNotice(null);
    setErrorMsg(null);
    try {
      const signed = await weddingApiFetch<{ storageKey: string; uploadUrl: string }>(
        `/guest/portal/${encodeURIComponent(slug)}/me/upload-url`,
        {
          method: 'POST',
          body: JSON.stringify({
            category: 'id_doc',
            fileName: maskedFile.name,
            mimeType: maskedFile.type || 'image/jpeg',
          }),
        }
      );

      const putRes = await fetch(signed.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': maskedFile.type || 'image/jpeg' },
        body: maskedFile,
      });
      if (!putRes.ok) {
        throw new Error('Could not upload ID copy. Please check your connection and try again.');
      }

      await weddingApiFetch(`/guest/portal/${encodeURIComponent(slug)}/me/member-docs`, {
        method: 'POST',
        body: JSON.stringify({
          memberId,
          idDocKey: signed.storageKey,
          idDocumentType: 'aadhaar_masked',
          consentAccepted: true,
        }),
      });
      setNotice('Masked check-in ID saved securely.');
      await reload();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to upload ID document.');
    } finally {
      setUploadingMemberId(null);
    }
  };

  const handleDeleteId = async (memberId: string) => {
    setDeletingMemberId(memberId);
    setNotice(null);
    setErrorMsg(null);
    try {
      await weddingApiFetch(
        `/guest/portal/${encodeURIComponent(slug)}/me/member-docs/${encodeURIComponent(memberId)}`,
        { method: 'DELETE' }
      );
      setNotice('Check-in ID removed permanently.');
      await reload();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not remove ID.');
    } finally {
      setDeletingMemberId(null);
    }
  };

  const handleRequestEarlyCheckIn = async () => {
    setRequestingEarly(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      await weddingApiFetch(`/guest/portal/${encodeURIComponent(slug)}/me/rsvp`, {
        method: 'POST',
        body: JSON.stringify({
          mode: household?.rsvpStatus === 'declined' ? 'declined' : 'attending',
          earlyArrivalRequested: true,
        }),
      });
      setNotice('Early check-in request sent to the Wedding Hospitality team.');
      await reload();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not submit early check-in request.');
    } finally {
      setRequestingEarly(false);
    }
  };

  const handleSaveTravel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!members.length) return;
    setSavingTravel(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const legs: any[] = [];
      if (arrivalCode.trim() || arrivalDateTime) {
        legs.push({
          direction: 'arrival',
          mode: arrivalMode,
          carrierCode: arrivalCode.trim() || undefined,
          arrivalTime: arrivalDateTime ? new Date(arrivalDateTime).toISOString() : undefined,
        });
      }
      if (departureCode.trim() || departureDateTime) {
        const depIso = departureDateTime ? new Date(departureDateTime).toISOString() : undefined;
        legs.push({
          direction: 'departure',
          mode: arrivalMode,
          carrierCode: departureCode.trim() || undefined,
          arrivalTime: depIso,
          departureTime: depIso,
        });
      }
      await weddingApiFetch(`/guest/portal/${encodeURIComponent(slug)}/me/rsvp`, {
        method: 'POST',
        body: JSON.stringify({
          mode: household?.rsvpStatus === 'declined' ? 'declined' : 'attending',
          applyFirstTravelToAllMembers: true,
          memberUpdates: [
            {
              memberId: String(members[0]._id),
              travelLegs: legs,
            },
          ],
        }),
      });
      setNotice('Travel details updated for your pickup schedule.');
      await reload();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to save travel details.');
    } finally {
      setSavingTravel(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await weddingApiFetch(`/${encodeURIComponent(slug)}/session/logout`, {
        method: 'POST',
        body: JSON.stringify({ clearPlanner: false }),
      }).catch(() => { });
      await clearOfflineGuestPass(weddingId).catch(() => { });
      window.location.href = buildWeddingHref(host, slug, '');
    } finally {
      setSigningOut(false);
    }
  };

  const primaryRoom = publishedRooms[0] || null;
  const driverBatch = pickupBatches.find((b) => b.driverPhoneE164 || b.driverName) || pickupBatches[0] || null;
  const hotelDeskEntry = buildHospitalityEntries(wedding, household?.householdName || '').find(
    (e) => e.category === 'hotel' || e.category === 'planner'
  );

  const checkInDateLabel = wedding?.startDate
    ? new Date(wedding.startDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: venueTz })
    : 'Arrival Day';
  const checkOutDateLabel = wedding?.endDate
    ? new Date(wedding.endDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: venueTz })
    : 'Departure Day';

  return (
    <>
      <GuestBottomSheet
        open={open && !pendingMask}
        onClose={onClose}
        title="My Info & Pass"
        subtitle={
          household?.householdName
            ? `${household.salutation ? `${household.salutation} ` : ''}${household.householdName}`
            : 'Family preferences, stay & travel'
        }
        maxWidth="lg"
      >
        {isReadOnlyPreview && (
          <div className="rounded-2xl px-3.5 py-2.5 bg-[color:var(--wed-badge-neutral-bg)] text-[color:var(--wed-badge-neutral-ink)] text-xs font-medium">
            Preview mode — edits are saved when signed in as an invited guest.
          </div>
        )}

        {notice && (
          <div className="rounded-2xl px-3.5 py-2.5 bg-[color:var(--wed-badge-ok-bg)] text-[color:var(--wed-badge-ok-ink)] text-xs font-semibold flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-2xl px-3.5 py-2.5 bg-[color:var(--wed-badge-danger-bg)] text-[color:var(--wed-badge-danger-ink)] text-xs font-semibold">
            {errorMsg}
          </div>
        )}

        {/* SECTION 1: Family, RSVP & ID Proof */}
        <section
          id="guest-info-section-rsvp"
          className="rounded-[22px] bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25 p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0" />
              <h4 className="weds-editorial-heading text-lg font-semibold">
                Family, RSVP &amp; ID Proof
              </h4>
            </div>
            <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)] weds-tabular">
              {members.length} {members.length === 1 ? 'Member' : 'Members'}
            </span>
          </div>

          <div className="space-y-3">
            {members.map((m) => {
              const mId = String(m._id);
              const rsvpEligibleCers = visibleCeremonies.filter((c) => !c.rsvpOverrides?.skipRsvp);
              const draft = memberDraft[mId] || {
                status: 'attending' as const,
                mealTag: mealTagOptions[0] || 'Veg',
                ceremonyIds: rsvpEligibleCers.map((c) => String(c._id)),
              };
              const hasId = Boolean(m.hasIdDoc);
              return (
                <div
                  key={mId}
                  className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/20 p-3.5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[color:var(--wed-ink)] leading-snug">
                        {m.fullName}
                      </p>
                      <span
                        className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${hasId
                          ? 'bg-[color:var(--wed-badge-ok-bg)] text-[color:var(--wed-badge-ok-ink)]'
                          : 'bg-[color:var(--wed-badge-warn-bg)] text-[color:var(--wed-badge-warn-ink)]'
                          }`}
                      >
                        <ShieldCheck className="w-3 h-3 shrink-0" />
                        <span>ID {hasId ? 'Verified' : 'Pending'}</span>
                      </span>
                    </div>

                    {/* Going / Maybe / Unable Tactile Segmented Toggle */}
                    <div className="inline-flex rounded-full p-0.5 bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25">
                      <button
                        type="button"
                        disabled={isReadOnlyPreview}
                        onClick={() =>
                          setMemberDraft((prev) => ({
                            ...prev,
                            [mId]: { ...draft, status: 'attending' },
                          }))
                        }
                        className={`min-h-[36px] px-3 rounded-full text-xs font-semibold transition cursor-pointer disabled:opacity-60 ${draft.status === 'attending'
                          ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                          : 'text-[color:var(--wed-muted-ink)]'
                          }`}
                      >
                        Going
                      </button>
                      {allowMaybeRsvp && (
                        <button
                          type="button"
                          disabled={isReadOnlyPreview}
                          onClick={() =>
                            setMemberDraft((prev) => ({
                              ...prev,
                              [mId]: { ...draft, status: 'maybe' },
                            }))
                          }
                          className={`min-h-[36px] px-2.5 rounded-full text-xs font-semibold transition cursor-pointer disabled:opacity-60 ${draft.status === 'maybe'
                            ? 'bg-[color:var(--wed-accent)] text-[color:var(--wed-bg)]'
                            : 'text-[color:var(--wed-muted-ink)]'
                            }`}
                        >
                          Maybe
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isReadOnlyPreview}
                        onClick={() =>
                          setMemberDraft((prev) => ({
                            ...prev,
                            [mId]: { ...draft, status: 'declined' },
                          }))
                        }
                        className={`min-h-[36px] px-3 rounded-full text-xs font-semibold transition cursor-pointer disabled:opacity-60 ${draft.status === 'declined'
                          ? 'bg-[color:var(--wed-ink)] text-[color:var(--wed-bg)]'
                          : 'text-[color:var(--wed-muted-ink)]'
                          }`}
                      >
                        Unable
                      </button>
                    </div>
                  </div>

                  {/* Per-Ceremony Selection Pills (when 2+ ceremonies) */}
                  {draft.status !== 'declined' && rsvpEligibleCers.length > 1 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--wed-muted-ink)]">
                        Events Attending
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {rsvpEligibleCers.map((cer) => {
                          const cid = String(cer._id);
                          const selected = draft.ceremonyIds.includes(cid);
                          return (
                            <button
                              key={cid}
                              type="button"
                              disabled={isReadOnlyPreview}
                              onClick={() =>
                                setMemberDraft((prev) => {
                                  const curr = prev[mId] || draft;
                                  const nextIds = curr.ceremonyIds.includes(cid)
                                    ? curr.ceremonyIds.filter((id) => id !== cid)
                                    : [...curr.ceremonyIds, cid];
                                  return {
                                    ...prev,
                                    [mId]: { ...curr, ceremonyIds: nextIds },
                                  };
                                })
                              }
                              className={`min-h-[34px] px-3 rounded-full text-xs font-semibold border transition cursor-pointer disabled:opacity-60 ${
                                selected
                                  ? 'bg-[color:var(--wed-primary)]/15 text-[color:var(--wed-primary)] border-[color:var(--wed-primary)]/45'
                                  : 'bg-[color:var(--wed-surface)] text-[color:var(--wed-muted-ink)] border-[color:var(--wed-accent)]/20 line-through opacity-70'
                              }`}
                            >
                              {cer.title}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Meal Tag Pills */}
                  {draft.status !== 'declined' && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--wed-muted-ink)]">
                        Meal Preference
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {mealTagOptions.map((tag) => {
                          const selected = draft.mealTag.toLowerCase() === tag.toLowerCase();
                          return (
                            <button
                              key={tag}
                              type="button"
                              disabled={isReadOnlyPreview}
                              onClick={() =>
                                setMemberDraft((prev) => ({
                                  ...prev,
                                  [mId]: { ...draft, mealTag: tag },
                                }))
                              }
                              className={`min-h-[36px] px-3 rounded-full text-xs font-semibold border transition cursor-pointer disabled:opacity-60 ${selected
                                ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent'
                                : 'bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/25'
                                }`}
                            >
                              {tag}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 1-Tap ID Proof Upload Row */}
                  {!isLocal && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[color:var(--wed-accent)]/15">
                      <label className="min-h-[40px] px-3.5 rounded-full border border-[color:var(--wed-primary)]/40 bg-[color:var(--wed-surface)] text-[color:var(--wed-primary)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                        <FileUp className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {uploadingMemberId === mId
                            ? 'Uploading...'
                            : hasId
                              ? 'Replace ID Copy'
                              : 'Upload Check-in ID'}
                        </span>
                        <input
                          type="file"
                          accept="image/*,application/pdf"
                          disabled={isReadOnlyPreview || !dpdpConsent || Boolean(uploadingMemberId)}
                          className="sr-only"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (f) {
                              setPendingMask({ file: f, memberId: mId, memberName: m.fullName });
                            }
                          }}
                        />
                      </label>
                      {hasId && !isReadOnlyPreview && (
                        <button
                          type="button"
                          disabled={deletingMemberId === mId}
                          onClick={() => handleDeleteId(mId)}
                          className="min-h-[40px] px-3 rounded-full text-xs font-semibold text-[color:var(--wed-badge-danger-ink)] bg-[color:var(--wed-badge-danger-bg)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                          <span>{deletingMemberId === mId ? 'Removing...' : 'Remove'}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {!isLocal && (
            <button
              type="button"
              role="switch"
              aria-checked={dpdpConsent}
              onClick={() => setDpdpConsent((v) => !v)}
              className="w-full rounded-2xl px-3 py-2.5 bg-[color:var(--wed-bg)]/80 border border-[color:var(--wed-accent)]/20 flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <span className="text-xs text-[color:var(--wed-muted-ink)] leading-snug">
                Mask sensitive digits on-device &amp; share solely for hotel check-in (auto-purged after wedding).
              </span>
              <span
                className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 inline-flex items-center ${dpdpConsent ? 'bg-[color:var(--wed-primary)] justify-end' : 'bg-[color:var(--wed-badge-neutral-bg)] justify-start'
                  }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
              </span>
            </button>
          )}

          {allowDanceOptIn && !isReadOnlyPreview && (
            <button
              type="button"
              role="switch"
              aria-checked={danceOptIn}
              onClick={() => setDanceOptIn((v) => !v)}
              className="w-full rounded-2xl px-3.5 py-2.5 bg-[color:var(--wed-bg)]/80 border border-[color:var(--wed-accent)]/25 flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <span className="text-xs font-medium text-[color:var(--wed-ink)] leading-snug">
                Count our family in for a Sangeet / Dance Performance!
              </span>
              <span
                className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 inline-flex items-center ${
                  danceOptIn
                    ? 'bg-[color:var(--wed-primary)] justify-end'
                    : 'bg-[color:var(--wed-badge-neutral-bg)] justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
              </span>
            </button>
          )}

          {!isReadOnlyPreview && members.length > 0 && (
            <button
              type="button"
              disabled={savingRsvp}
              onClick={handleSaveFamilyRsvp}
              className="w-full min-h-[46px] rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {savingRsvp ? 'Saving Family RSVP...' : 'Save RSVP & Meal Preferences'}
            </button>
          )}

          {!isReadOnlyPreview && (
            <div className="pt-1 border-t border-[color:var(--wed-accent)]/15">
              {!plusOneOpen ? (
                <button
                  type="button"
                  onClick={() => setPlusOneOpen(true)}
                  className="w-full min-h-[40px] rounded-full border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-bg)] text-xs font-semibold text-[color:var(--wed-ink)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5 text-[color:var(--wed-primary)]" />
                  <span>Bringing a Plus-One? Request Extra Seat</span>
                </button>
              ) : (
                <form onSubmit={handleSubmitPlusOneRequest} className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 p-3 space-y-2.5">
                  <p className="text-xs font-semibold text-[color:var(--wed-ink)]">
                    Request an Extra Seat (+1)
                  </p>
                  <input
                    type="text"
                    required
                    value={plusOneName}
                    onChange={(e) => setPlusOneName(e.target.value)}
                    placeholder="Additional guest full name"
                    className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 text-[color:var(--wed-ink)]"
                  />
                  <input
                    type="text"
                    value={plusOneNote}
                    onChange={(e) => setPlusOneNote(e.target.value)}
                    placeholder="Relation or note (optional)"
                    className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 text-[color:var(--wed-ink)]"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setPlusOneOpen(false)}
                      className="min-h-[38px] px-3.5 rounded-full text-xs font-semibold text-[color:var(--wed-muted-ink)] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submittingPlusOne || !plusOneName.trim()}
                      className="min-h-[38px] px-4 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {submittingPlusOne ? 'Sending...' : 'Send Request'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </section>

        {/* SECTION 2: My Room & Stay (Outstation/NRI or Room-Assigned Only) */}
        {showRoomSection && (
          <section
            id="guest-info-section-stay"
            className="rounded-[22px] bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25 p-4 space-y-3.5"
          >
            <div className="flex items-center gap-2">
              <BedDouble className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0" />
              <h4 className="weds-editorial-heading text-lg font-semibold">My Room &amp; Stay</h4>
            </div>

            {primaryRoom ? (
              <div className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/20 p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-base font-semibold text-[color:var(--wed-ink)]">
                      {primaryRoom.hotelName || wedding?.venueName || 'Wedding Resort'}
                    </p>
                    <p className="text-xs text-[color:var(--wed-muted-ink)] mt-0.5">
                      {[primaryRoom.wing, primaryRoom.floor].filter(Boolean).join(' · ') || 'Main Property'}
                    </p>
                  </div>
                  <span className="rounded-full px-3 py-1 text-xs font-bold bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] weds-tabular shrink-0">
                    {formatUnitLabel(primaryRoom)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[color:var(--wed-muted-ink)] pt-1 weds-tabular">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    Check-in: {checkInDateLabel} ({formatHour12(wedding?.rsvpConfig?.hotelCheckInHour ?? 14)})
                  </span>
                  <span>
                    Check-out: {checkOutDateLabel} ({formatHour12(wedding?.rsvpConfig?.hotelCheckOutHour ?? 11)})
                  </span>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/20 p-3.5 space-y-1.5">
                <p className="text-sm font-semibold text-[color:var(--wed-ink)]">
                  {wedding?.venueName || 'Celebration Property'}
                </p>
                <p className="text-xs text-[color:var(--wed-muted-ink)] leading-relaxed">
                  Your suite number will unlock here on check-in morning ({checkInDateLabel} ·{' '}
                  {formatHour12(wedding?.rsvpConfig?.hotelCheckInHour ?? 14)}).
                </p>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {household?.earlyArrivalRequested ? (
                <span className="min-h-[42px] px-4 rounded-full bg-[color:var(--wed-badge-ok-bg)] text-[color:var(--wed-badge-ok-ink)] text-xs font-semibold inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>Early Check-in Requested</span>
                </span>
              ) : (
                <button
                  type="button"
                  disabled={isReadOnlyPreview || requestingEarly}
                  onClick={handleRequestEarlyCheckIn}
                  className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-primary)]/45 bg-[color:var(--wed-bg)] text-[color:var(--wed-primary)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>{requestingEarly ? 'Sending Request...' : 'Request Early Check-in / Room Help'}</span>
                </button>
              )}

              {hotelDeskEntry && (
                <a
                  href={hotelDeskEntry.whatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Message Hotel Desk</span>
                </a>
              )}
            </div>
          </section>
        )}

        {/* SECTION 3: My Travel & Pickup (Outstation/NRI Only) */}
        {showTravelSection && (
          <section
            id="guest-info-section-travel"
            className="rounded-[22px] bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25 p-4 space-y-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <PlaneLanding className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0" />
                <h4 className="weds-editorial-heading text-lg font-semibold">My Travel &amp; Pickup</h4>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 text-[11px] font-semibold text-[color:var(--wed-muted-ink)] weds-tabular">
                Venue Time: {venueTz}
              </span>
            </div>

            {driverBatch && (
              <div className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--wed-accent)]">
                      Assigned Pickup Driver
                    </p>
                    <p className="text-sm font-semibold text-[color:var(--wed-ink)]">
                      {driverBatch.driverName || driverBatch.batchLabel || 'Chauffeur Assigned'}
                    </p>
                    <p className="text-xs text-[color:var(--wed-muted-ink)] weds-tabular">
                      {[
                        driverBatch.vehicleLabel,
                        driverBatch.vehiclePlate,
                        driverBatch.windowStart ? formatShortVenueTime(driverBatch.windowStart, venueTz) : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  <span className="w-9 h-9 rounded-full bg-[color:var(--wed-primary)]/12 text-[color:var(--wed-primary)] inline-flex items-center justify-center shrink-0">
                    <Car className="w-4 h-4" />
                  </span>
                </div>
                {driverBatch.driverPhoneE164 && (
                  <a
                    href={`tel:${driverBatch.driverPhoneE164}`}
                    className="w-full min-h-[44px] rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Phone className="w-3.5 h-3.5 shrink-0" />
                    <span>Call Driver</span>
                  </a>
                )}
              </div>
            )}

            <form onSubmit={handleSaveTravel} className="space-y-3">
              <div className="inline-flex rounded-full p-0.5 bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25">
                {(['flight', 'train', 'road'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    disabled={isReadOnlyPreview}
                    onClick={() => setArrivalMode(m)}
                    className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold capitalize cursor-pointer disabled:opacity-60 ${arrivalMode === m
                      ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                      : 'text-[color:var(--wed-muted-ink)]'
                      }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-[color:var(--wed-muted-ink)]">
                    Arrival {arrivalMode === 'train' ? 'Train No.' : arrivalMode === 'road' ? 'Car / Note' : 'Flight No.'}
                  </span>
                  <input
                    type="text"
                    disabled={isReadOnlyPreview}
                    value={arrivalCode}
                    onChange={(e) => setArrivalCode(e.target.value)}
                    placeholder={arrivalMode === 'flight' ? 'e.g. 6E 2142' : 'Details'}
                    className="w-full min-h-[44px] rounded-xl px-3 text-base bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 text-[color:var(--wed-ink)]"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-[color:var(--wed-muted-ink)]">
                    Arrival Date &amp; Time
                  </span>
                  <input
                    type="datetime-local"
                    disabled={isReadOnlyPreview}
                    value={arrivalDateTime}
                    onChange={(e) => setArrivalDateTime(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl px-3 text-base bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 text-[color:var(--wed-ink)] weds-tabular"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-[color:var(--wed-muted-ink)]">
                    Return Flight / Train (Optional)
                  </span>
                  <input
                    type="text"
                    disabled={isReadOnlyPreview}
                    value={departureCode}
                    onChange={(e) => setDepartureCode(e.target.value)}
                    placeholder="e.g. AI 472"
                    className="w-full min-h-[44px] rounded-xl px-3 text-base bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 text-[color:var(--wed-ink)]"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-[color:var(--wed-muted-ink)]">
                    Departure Date &amp; Time
                  </span>
                  <input
                    type="datetime-local"
                    disabled={isReadOnlyPreview}
                    value={departureDateTime}
                    onChange={(e) => setDepartureDateTime(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl px-3 text-base bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 text-[color:var(--wed-ink)] weds-tabular"
                  />
                </label>
              </div>

              {!isReadOnlyPreview && (
                <button
                  type="submit"
                  disabled={savingTravel}
                  className="w-full min-h-[46px] rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold cursor-pointer disabled:opacity-50"
                >
                  {savingTravel ? 'Saving Travel Plan...' : 'Save Travel Details'}
                </button>
              )}
            </form>
          </section>
        )}

        {/* Quiet Session / Role Controls */}
        <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[color:var(--wed-accent)]/20">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={buildWeddingHref(host, slug, '?view=invite&replay=1')}
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/40 bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <MailOpen className="w-3.5 h-3.5 text-[color:var(--wed-primary)] shrink-0" />
              <span>View Invitation Card</span>
            </Link>
            {role === 'PLANNER' ? (
              <a
                href={buildWeddingPlannerHref(host, slug)}
                className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-primary)]/40 text-[color:var(--wed-primary)] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Home className="w-3.5 h-3.5 shrink-0" />
                <span>Return to Planner View</span>
              </a>
            ) : role === 'HOST' ? (
              <Link
                href={buildWeddingHref(host, slug, 'host')}
                className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-primary)]/40 text-[color:var(--wed-primary)] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Home className="w-3.5 h-3.5 shrink-0" />
                <span>Return to Host Lounge</span>
              </Link>
            ) : null}
          </div>
          {!data?.isPlannerDemoPreview && role !== 'PLANNER' && (
            <button
              type="button"
              disabled={signingOut}
              onClick={handleSignOut}
              className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/35 text-xs font-semibold text-[color:var(--wed-ink)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>{signingOut ? 'Signing Out...' : 'Sign Out'}</span>
            </button>
          )}
        </div>
      </GuestBottomSheet>

      {pendingMask && (
        <GuestIdMaskingModal
          file={pendingMask.file}
          memberName={pendingMask.memberName}
          documentTypeLabel="Check-in ID"
          onCancel={() => setPendingMask(null)}
          onConfirmMasked={handleUploadMaskedId}
        />
      )}
    </>
  );
}
