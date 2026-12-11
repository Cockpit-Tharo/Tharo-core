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

  // Member RSVP + Meal draft
  const [memberDraft, setMemberDraft] = useState<
    Record<string, { going: boolean; mealTag: string }>
  >({});
  const [savingRsvp, setSavingRsvp] = useState(false);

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
    const nextDraft: Record<string, { going: boolean; mealTag: string }> = {};
    for (const m of members) {
      const mId = String(m._id);
      const rsvps = Array.isArray(m.ceremonyRsvps) ? m.ceremonyRsvps : [];
      const hasExplicitDecline = rsvps.length > 0 && rsvps.every((r: any) => r.status === 'declined');
      const going = !hasExplicitDecline && household?.rsvpStatus !== 'declined';
      const firstTag =
        Array.isArray(m.dietaryTags) && m.dietaryTags.length > 0
          ? String(m.dietaryTags[0])
          : mealTagOptions[0] || 'Veg';
      nextDraft[mId] = { going, mealTag: firstTag };
    }
    setMemberDraft(nextDraft);

    const primaryMember = members[0];
    const arrival = (primaryMember?.travelLegs || []).find((l: any) => l.direction !== 'departure');
    const departure = (primaryMember?.travelLegs || []).find((l: any) => l.direction === 'departure');
    setArrivalMode(arrival?.mode || 'flight');
    setArrivalCode(arrival?.carrierCode || '');
    setArrivalDateTime(toDatetimeLocalValue(arrival?.arrivalTime));
    setDepartureCode(departure?.carrierCode || '');
    setDepartureDateTime(toDatetimeLocalValue(departure?.arrivalTime));
  }, [open, members, household?.rsvpStatus, mealTagOptions]);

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
      const anyGoing = members.some((m) => memberDraft[String(m._id)]?.going !== false);

      await weddingApiFetch(`/guest/portal/${encodeURIComponent(slug)}/me/rsvp`, {
        method: 'POST',
        body: JSON.stringify({
          mode: anyGoing ? 'attending' : 'declined',
          memberUpdates: members.map((m) => {
            const mId = String(m._id);
            const draft = memberDraft[mId] || { going: true, mealTag: mealTagOptions[0] || 'Veg' };
            return {
              memberId: mId,
              attendingCeremonyIds: draft.going ? rsvpCeremonyIds : [],
              dietaryTags: draft.mealTag ? [draft.mealTag] : [],
            };
          }),
        }),
      });
      setNotice('Family RSVP & meal preferences saved.');
      await reload();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to save RSVP preferences.');
    } finally {
      setSavingRsvp(false);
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
        legs.push({
          direction: 'departure',
          mode: arrivalMode,
          carrierCode: departureCode.trim() || undefined,
          arrivalTime: departureDateTime ? new Date(departureDateTime).toISOString() : undefined,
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
              const draft = memberDraft[mId] || { going: true, mealTag: mealTagOptions[0] || 'Veg' };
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

                    {/* Going / Not Going Tactile Segmented Toggle */}
                    <div className="inline-flex rounded-full p-0.5 bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25">
                      <button
                        type="button"
                        disabled={isReadOnlyPreview}
                        onClick={() =>
                          setMemberDraft((prev) => ({
                            ...prev,
                            [mId]: { ...draft, going: true },
                          }))
                        }
                        className={`min-h-[36px] px-3 rounded-full text-xs font-semibold transition cursor-pointer disabled:opacity-60 ${draft.going
                          ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                          : 'text-[color:var(--wed-muted-ink)]'
                          }`}
                      >
                        Going
                      </button>
                      <button
                        type="button"
                        disabled={isReadOnlyPreview}
                        onClick={() =>
                          setMemberDraft((prev) => ({
                            ...prev,
                            [mId]: { ...draft, going: false },
                          }))
                        }
                        className={`min-h-[36px] px-3 rounded-full text-xs font-semibold transition cursor-pointer disabled:opacity-60 ${!draft.going
                          ? 'bg-[color:var(--wed-ink)] text-[color:var(--wed-bg)]'
                          : 'text-[color:var(--wed-muted-ink)]'
                          }`}
                      >
                        Not Going
                      </button>
                    </div>
                  </div>

                  {/* Meal Tag Pills */}
                  {draft.going && (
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
            <div className="flex items-center gap-2">
              <PlaneLanding className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0" />
              <h4 className="weds-editorial-heading text-lg font-semibold">My Travel &amp; Pickup</h4>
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
          ) : (
            <span className="text-xs text-[color:var(--wed-muted-ink)]">
              Private family session
            </span>
          )}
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
