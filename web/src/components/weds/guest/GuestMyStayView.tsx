'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  BedDouble,
  Camera,
  Car,
  Check,
  Copy,
  FileUp,
  KeyRound,
  MessageCircle,
  Phone,
  QrCode,
  Share2,
  Users,
  Utensils,
} from 'lucide-react';
import { GuestBottomNavShell } from './GuestBottomNavShell';
import { useGuestPortalData } from './useGuestPortalData';
import { useWeddingLocale } from '../WeddingLocaleProvider';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingAbsoluteUrl, buildWeddingHref, copyTextSafe } from '@/weds/lib/routing';

interface GuestMyStayViewProps {
  slug: string;
  host: string;
  weddingId: string;
  coupleLabel: string;
}

/**
 * Deterministic lightweight SVG quick-lookup badge for optional Hotel Hospitality Desk scanning.
 */
function HotelDeskLookupBadge({ token, label }: { token: string; label: string }) {
  // Deterministic 7x7 pattern seeded from token chars (zero external imports)
  const cells: boolean[] = [];
  for (let i = 0; i < 49; i++) {
    const code = token.charCodeAt(i % Math.max(1, token.length)) + i * 17;
    cells.push((code % 3) !== 0);
  }

  return (
    <div className="flex items-center gap-4 rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 p-3.5">
      <svg
        viewBox="0 0 70 70"
        className="w-16 h-16 shrink-0 rounded-lg bg-white p-1.5 border border-black/10"
        aria-label={`Hotel desk pass ${token}`}
      >
        {cells.map((filled, idx) => {
          if (!filled) return null;
          const x = (idx % 7) * 10;
          const y = Math.floor(idx / 7) * 10;
          return <rect key={idx} x={x} y={y} width="9" height="9" rx="1.5" fill="#18181b" />;
        })}
      </svg>
      <div className="min-w-0 space-y-0.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[color:var(--wed-primary)]">
          <QrCode className="w-3.5 h-3.5" />
          <span>Hotel Desk Quick-Lookup Pass</span>
        </div>
        <p className="text-sm font-semibold truncate">{label}</p>
        <p className="text-xs text-[color:var(--wed-muted-ink)] font-mono weds-tabular">
          REF: {token.toUpperCase()}
        </p>
      </div>
    </div>
  );
}

export function GuestMyStayView({ slug, host, weddingId, coupleLabel }: GuestMyStayViewProps) {
  const router = useRouter();
  const { t } = useWeddingLocale();
  const { data, loading, error, isOffline, reload } = useGuestPortalData(slug, weddingId);

  const [copied, setCopied] = useState(false);
  const [copiedMoments, setCopiedMoments] = useState(false);
  const [uploading, setUploading] = useState<'id_doc' | 'travel_ticket' | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [selectedDocMemberId, setSelectedDocMemberId] = useState('');
  const [flightCode, setFlightCode] = useState('');
  const [arrivalDateTime, setArrivalDateTime] = useState('');
  const [travelTargetScope, setTravelTargetScope] = useState<'household' | 'member'>('household');
  const [savingTravel, setSavingTravel] = useState(false);

  const [prefDraft, setPrefDraft] = useState<
    Record<
      string,
      {
        dietaryTags: string[];
        beverageChoice: string;
        rsvpAnswers: Record<string, string | boolean>;
      }
    >
  >({});
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefNotice, setPrefNotice] = useState<string | null>(null);

  useEffect(() => {
    if (data?.role === 'MOMENTS_VIEWER' || data?.isMomentsViewer) {
      router.replace(buildWeddingHref(host, slug, 'moments'));
    }
  }, [data?.role, data?.isMomentsViewer, host, slug, router]);

  const household = data?.household;
  const details = data?.unlockedDetails;
  const rsvpConfig = data?.wedding?.rsvpConfig;
  const visibleCeremonies: any[] = data?.ceremonyView?.visibleCeremonies || [];
  const familyInviteCode: string = details?.familyInviteCode || household?.familyInviteCode || '';
  const momentsViewerCode: string =
    details?.momentsViewerCode || household?.momentsViewerCode || '';
  const allowMomentsViewerSharing = Boolean(rsvpConfig?.allowMomentsViewerSharing);
  const members: any[] = details?.members || [];
  const publishedRooms: any[] = details?.publishedRooms || [];
  const pickupBatches: any[] = details?.pickupBatches || [];

  const inviteScope: 'individual' | 'couple' | 'sahparivar' | 'named_only' =
    household?.inviteScope || details?.inviteScope || 'sahparivar';
  const invitedSeatCap: number =
    household?.invitedSeatCap ?? details?.invitedSeatCap ?? details?.maxMembersCap ?? members.length;
  const canShareFamilyCode =
    Boolean(familyInviteCode) &&
    (inviteScope === 'sahparivar' || inviteScope === 'couple') &&
    members.length < invitedSeatCap;

  const enabledDietaryOptions = useMemo(
    () => (rsvpConfig?.dietaryOptions || []).filter((opt: any) => opt?.enabled !== false),
    [rsvpConfig?.dietaryOptions]
  );

  const showBarPreferences = useMemo(() => {
    const cfg = rsvpConfig?.beverageConfig;
    if (!cfg || cfg.isDryWedding || !cfg.showBeveragePreference) return false;
    const anyBarEnabledCeremony = visibleCeremonies.some(
      (c) => !c.rsvpOverrides?.barDisabled && !c.rsvpOverrides?.pureVegOnly
    );
    return anyBarEnabledCeremony || visibleCeremonies.length === 0;
  }, [rsvpConfig?.beverageConfig, visibleCeremonies]);

  const beverageOptions: string[] = useMemo(
    () =>
      (rsvpConfig?.beverageConfig?.options || []).filter(Boolean),
    [rsvpConfig?.beverageConfig?.options]
  );

  const activeTierVis = household?.inviteTier?.questionVisibility || {};
  const configuredQuestions = useMemo(() => {
    const raw = (rsvpConfig?.questions || []).filter((q: any) => q?.enabled !== false);
    return raw.filter((q: any) => {
      const k = String(q.key || '').toLowerCase();
      if (k.includes('stay') || k.includes('hotel')) {
        return activeTierVis.showStayNeeded !== false;
      }
      if (k.includes('arrival') || k.includes('flight') || k.includes('train') || k.includes('travel')) {
        return activeTierVis.showTravelArrival !== false;
      }
      if (k.includes('access') || k.includes('elder') || k.includes('wheelchair') || k.includes('mobility')) {
        return activeTierVis.showAccessibility !== false;
      }
      return true;
    });
  }, [rsvpConfig?.questions, activeTierVis.showStayNeeded, activeTierVis.showTravelArrival, activeTierVis.showAccessibility]);

  const showTravelAndStaySection =
    activeTierVis.showTravelArrival !== false || activeTierVis.showStayNeeded !== false;

  useEffect(() => {
    if (!members.length) return;
    const resolvedId =
      selectedDocMemberId && members.some((m) => String(m._id) === selectedDocMemberId)
        ? selectedDocMemberId
        : String(members[0]._id);
    if (!selectedDocMemberId) {
      setSelectedDocMemberId(resolvedId);
    }
    const activeMember = members.find((m) => String(m._id) === resolvedId) || members[0];
    const existingArrival = (activeMember?.travelLegs || []).find(
      (l: any) => l.direction === 'arrival'
    );
    if (existingArrival) {
      setFlightCode(existingArrival.carrierCode || '');
      if (existingArrival.arrivalTime) {
        const dt = new Date(existingArrival.arrivalTime);
        if (!Number.isNaN(dt.getTime())) {
          const localIso = new Date(dt.getTime() - dt.getTimezoneOffset() * 60000)
            .toISOString()
            .slice(0, 16);
          setArrivalDateTime(localIso);
        }
      } else {
        setArrivalDateTime('');
      }
    }
    const nextDraft: Record<
      string,
      { dietaryTags: string[]; beverageChoice: string; rsvpAnswers: Record<string, string | boolean> }
    > = {};
    for (const m of members) {
      nextDraft[String(m._id)] = {
        dietaryTags: Array.isArray(m.dietaryTags) ? [...m.dietaryTags] : [],
        beverageChoice: m.beverageChoice || '',
        rsvpAnswers: m.rsvpAnswers && typeof m.rsvpAnswers === 'object' ? { ...m.rsvpAnswers } : {},
      };
    }
    setPrefDraft(nextDraft);
  }, [members, selectedDocMemberId]);

  const handleCopyCode = async () => {
    if (!familyInviteCode) return;
    await copyTextSafe(familyInviteCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyMomentsCode = async () => {
    if (!momentsViewerCode) return;
    await copyTextSafe(momentsViewerCode);
    setCopiedMoments(true);
    setTimeout(() => setCopiedMoments(false), 2000);
  };

  const shareWhatsAppHref = familyInviteCode
    ? `https://wa.me/?text=${encodeURIComponent(
        `Join our family on ${data?.wedding?.title || coupleLabel}'s wedding portal! Open ${buildWeddingAbsoluteUrl(
          slug,
          '',
          host
        )}?code=${encodeURIComponent(familyInviteCode)} and enter code: ${familyInviteCode}`
      )}`
    : '#';

  const shareMomentsWhatsAppHref = momentsViewerCode
    ? `https://wa.me/?text=${encodeURIComponent(
        `Watch ${data?.wedding?.title || coupleLabel}'s celebration Moments & BTS highlights live! Open ${buildWeddingAbsoluteUrl(
          slug,
          '',
          host
        )}?mode=moments&code=${encodeURIComponent(momentsViewerCode)}`
      )}`
    : '#';

  const hostSupportWhatsAppHref = data?.wedding?.hospitalityDeskPhoneE164
    ? `https://wa.me/${String(data.wedding.hospitalityDeskPhoneE164).replace('+', '')}?text=${encodeURIComponent(
        `Namaste! Regarding our invitation for ${household?.householdName || 'our family'} (${data?.wedding?.title || coupleLabel}): `
      )}`
    : null;

  const toggleMemberDietary = (memberId: string, label: string, key: string) => {
    setPrefNotice(null);
    setPrefDraft((prev) => {
      const cur = prev[memberId] || { dietaryTags: [], beverageChoice: '', rsvpAnswers: {} };
      const exists = cur.dietaryTags.some(
        (tag) => tag.toLowerCase() === label.toLowerCase() || tag.toLowerCase() === key.toLowerCase()
      );
      const nextTags = exists
        ? cur.dietaryTags.filter(
            (tag) => tag.toLowerCase() !== label.toLowerCase() && tag.toLowerCase() !== key.toLowerCase()
          )
        : [label];
      return {
        ...prev,
        [memberId]: { ...cur, dietaryTags: nextTags },
      };
    });
  };

  const toggleMemberPreSunset = (memberId: string) => {
    setPrefNotice(null);
    setPrefDraft((prev) => {
      const cur = prev[memberId] || { dietaryTags: [], beverageChoice: '', rsvpAnswers: {} };
      const hasChauvihar = cur.dietaryTags.some((tag) => tag.toLowerCase().includes('chauvihar'));
      const nextTags = hasChauvihar
        ? cur.dietaryTags.filter((tag) => !tag.toLowerCase().includes('chauvihar'))
        : [...cur.dietaryTags, 'Jain Chauvihar'];
      return {
        ...prev,
        [memberId]: { ...cur, dietaryTags: nextTags },
      };
    });
  };

  const setMemberBeverage = (memberId: string, beverageChoice: string) => {
    setPrefNotice(null);
    setPrefDraft((prev) => {
      const cur = prev[memberId] || { dietaryTags: [], beverageChoice: '', rsvpAnswers: {} };
      return {
        ...prev,
        [memberId]: {
          ...cur,
          beverageChoice: cur.beverageChoice === beverageChoice ? '' : beverageChoice,
        },
      };
    });
  };

  const setMemberAnswer = (memberId: string, key: string, value: string | boolean) => {
    setPrefNotice(null);
    setPrefDraft((prev) => {
      const cur = prev[memberId] || { dietaryTags: [], beverageChoice: '', rsvpAnswers: {} };
      return {
        ...prev,
        [memberId]: {
          ...cur,
          rsvpAnswers: { ...cur.rsvpAnswers, [key]: value },
        },
      };
    });
  };

  const handleSaveHospitalityPreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!members.length) return;
    setSavingPrefs(true);
    setPrefNotice(null);
    try {
      const hhQs =
        data?.isPlannerDemoPreview && household?.id
          ? `?householdId=${encodeURIComponent(String(household.id))}`
          : '';
      await weddingApiFetch(`/guest/portal/${encodeURIComponent(slug)}/me/rsvp${hhQs}`, {
        method: 'POST',
        body: JSON.stringify({
          mode: household?.rsvpStatus === 'declined' ? 'declined' : 'attending',
          memberUpdates: members.map((m) => {
            const mId = String(m._id);
            const draft = prefDraft[mId] || {
              dietaryTags: m.dietaryTags || [],
              beverageChoice: m.beverageChoice || '',
              rsvpAnswers: m.rsvpAnswers || {},
            };
            return {
              memberId: mId,
              dietaryTags: draft.dietaryTags,
              beverageChoice: showBarPreferences ? draft.beverageChoice || undefined : undefined,
              rsvpAnswers: draft.rsvpAnswers,
            };
          }),
        }),
      });
      setPrefNotice('Hospitality & dining preferences saved for the wedding team.');
      await reload();
    } catch (err: any) {
      setPrefNotice(err?.message || 'Could not save hospitality preferences.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handlePresignedUpload = async (
    category: 'id_doc' | 'travel_ticket',
    file: File | undefined
  ) => {
    if (!file) return;
    setUploading(category);
    setUploadNotice(null);
    try {
      const hhQs =
        data?.isPlannerDemoPreview && household?.id
          ? `?householdId=${encodeURIComponent(String(household.id))}`
          : '';
      const signed = await weddingApiFetch<{ storageKey: string; uploadUrl: string }>(
        `/guest/portal/${encodeURIComponent(slug)}/me/upload-url${hhQs}`,
        {
          method: 'POST',
          body: JSON.stringify({
            category,
            fileName: file.name,
            mimeType: file.type || 'application/octet-stream',
          }),
        }
      );

      await fetch(signed.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        body: file,
      });

      await weddingApiFetch(`/guest/portal/${encodeURIComponent(slug)}/me/member-docs${hhQs}`, {
        method: 'POST',
        body: JSON.stringify({
          memberId: selectedDocMemberId || members[0]?._id,
          ...(category === 'id_doc'
            ? { idDocKey: signed.storageKey }
            : { ticketStorageKey: signed.storageKey }),
        }),
      });

      setUploadNotice(
        category === 'id_doc'
          ? 'Check-in ID securely uploaded to private vault.'
          : 'Travel ticket uploaded and synced with pickup desk.'
      );
      await reload();
    } catch (err: any) {
      setUploadNotice(err?.message || 'Upload failed.');
    } finally {
      setUploading(null);
    }
  };

  const handleSaveTravelLeg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!flightCode.trim()) return;
    setSavingTravel(true);
    setUploadNotice(null);
    try {
      const hhQs =
        data?.isPlannerDemoPreview && household?.id
          ? `?householdId=${encodeURIComponent(String(household.id))}`
          : '';
      const activeMemberId = selectedDocMemberId || String(members[0]?._id || '');
      const legPayload = {
        direction: 'arrival',
        mode: 'flight',
        carrierCode: flightCode.trim(),
        arrivalTime: arrivalDateTime ? new Date(arrivalDateTime).toISOString() : undefined,
      };
      await weddingApiFetch(`/guest/portal/${encodeURIComponent(slug)}/me/rsvp${hhQs}`, {
        method: 'POST',
        body: JSON.stringify(
          travelTargetScope === 'member' && activeMemberId
            ? {
                mode: household?.rsvpStatus === 'declined' ? 'declined' : 'attending',
                applyFirstTravelToAllMembers: false,
                memberUpdates: [{ memberId: activeMemberId, travelLeg: legPayload }],
              }
            : {
                mode: household?.rsvpStatus === 'declined' ? 'declined' : 'attending',
                applyFirstTravelToAllMembers: true,
                memberUpdates: members.map((m, idx) => ({
                  memberId: String(m._id),
                  ...(idx === 0 ? { travelLeg: legPayload } : {}),
                })),
              }
        ),
      });
      setUploadNotice(
        travelTargetScope === 'member'
          ? 'Updated individual member arrival schedule and synced ceremony reminders.'
          : 'Arrival schedule updated for household and synced with ceremony reminders.'
      );
      await reload();
    } catch (err: any) {
      setUploadNotice(err?.message || 'Could not save arrival details.');
    } finally {
      setSavingTravel(false);
    }
  };

  return (
    <GuestBottomNavShell
      slug={slug}
      host={host}
      activeTab="my-stay"
      coupleLabel={data?.wedding?.title || coupleLabel}
      isOffline={isOffline}
      isPlannerDemoPreview={data?.isPlannerDemoPreview}
      role={data?.role}
    >
      {loading ? (
        <div className="space-y-4 animate-pulse">
          <div className="h-36 rounded-3xl bg-[color:var(--wed-surface)]" />
          <div className="h-44 rounded-3xl bg-[color:var(--wed-surface)]" />
        </div>
      ) : error ? (
        <div className="weds-ornamental-card rounded-3xl p-6 text-center text-sm text-red-700">
          {error}
        </div>
      ) : (
        <div className="space-y-5">
          {/* 1. Strict Seat-Cap Aware Family Invite Code / Personal Invite Card */}
          <section className="weds-ornamental-card rounded-[26px] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-xs uppercase tracking-[0.18em] font-semibold text-[color:var(--wed-accent)]">
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>
                    {canShareFamilyCode ? t('label_family_code') : 'Invitation Allotment'}
                  </span>
                </div>
                <h1 className="weds-editorial-heading text-2xl font-semibold">
                  {household?.householdName}
                </h1>
                {canShareFamilyCode ? (
                  <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)] weds-tabular">
                    Share this code with family members who want the portal on their own phone ({invitedSeatCap - members.length} of {invitedSeatCap} seat{invitedSeatCap === 1 ? '' : 's'} remaining).
                  </p>
                ) : (
                  <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)] weds-tabular">
                    {inviteScope === 'individual'
                      ? 'Personal invitation for 1 reserved seat.'
                      : inviteScope === 'named_only'
                      ? `Named guest invitation (${members.length} of ${invitedSeatCap} reserved seats).`
                      : `All ${invitedSeatCap} invited seat${invitedSeatCap === 1 ? '' : 's'} for your household are registered.`}
                  </p>
                )}
              </div>

              {canShareFamilyCode && (
                <div className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/40 px-4 py-2.5 text-center">
                  <p className="text-[10px] uppercase tracking-widest text-[color:var(--wed-muted-ink)]">
                    Code
                  </p>
                  <p className="text-xl font-bold tracking-[0.14em] text-[color:var(--wed-primary)] weds-tabular">
                    {familyInviteCode}
                  </p>
                </div>
              )}
            </div>

            {canShareFamilyCode ? (
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="min-h-[42px] px-4 rounded-full border border-[color:var(--wed-accent)]/45 bg-[color:var(--wed-bg)] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? t('cta_copied') : t('cta_copy_code')}</span>
                </button>
                <a
                  href={shareWhatsAppHref}
                  target="_blank"
                  rel="noreferrer"
                  className="min-h-[42px] px-5 rounded-full bg-[#25D366] text-[#052e16] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  <Share2 className="w-4 h-4" />
                  <span>{t('cta_share_whatsapp')}</span>
                </a>
              </div>
            ) : hostSupportWhatsAppHref ? (
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <a
                  href={hostSupportWhatsAppHref}
                  target="_blank"
                  rel="noreferrer"
                  className="min-h-[40px] px-4 rounded-full border border-[color:var(--wed-primary)]/40 bg-[color:var(--wed-bg)] text-xs font-semibold text-[color:var(--wed-primary)] inline-flex items-center gap-1.5"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Need a guest list change? Message Host / Planner</span>
                </a>
              </div>
            ) : null}
          </section>

          {/* 1b. Optional Separate Virtual Moments Viewer Pass (0 Physical Seats) */}
          {allowMomentsViewerSharing && momentsViewerCode && (
            <section className="weds-ornamental-card rounded-[24px] p-5 space-y-3 border border-[color:var(--wed-accent)]/30">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-xs uppercase tracking-[0.18em] font-semibold text-[color:var(--wed-primary)]">
                    <Camera className="w-3.5 h-3.5" />
                    <span>Moments Viewer Pass (Virtual)</span>
                  </div>
                  <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)]">
                    Share this read-only pass with friends or extended relatives who want to watch celebration highlights without occupying ceremony seats.
                  </p>
                </div>
                <div className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 px-3.5 py-2 text-center">
                  <p className="text-[10px] uppercase tracking-widest text-[color:var(--wed-muted-ink)]">
                    Moments Code
                  </p>
                  <p className="text-base font-bold tracking-[0.12em] text-[color:var(--wed-primary)] weds-tabular">
                    {momentsViewerCode}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCopyMomentsCode}
                  className="min-h-[38px] px-4 rounded-full border border-[color:var(--wed-accent)]/40 bg-[color:var(--wed-bg)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedMoments ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedMoments ? 'Copied' : 'Copy Moments Code'}</span>
                </button>
                <a
                  href={shareMomentsWhatsAppHref}
                  target="_blank"
                  rel="noreferrer"
                  className="min-h-[38px] px-4 rounded-full border border-[color:var(--wed-primary)]/35 bg-[color:var(--wed-bg)] text-xs font-semibold text-[color:var(--wed-primary)] inline-flex items-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share Moments Pass</span>
                </a>
              </div>
            </section>
          )}

          {/* 2. Room Allotment (Reveal Lock Aware) & Assigned Pickup Driver */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <section className="weds-ornamental-card rounded-3xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[color:var(--wed-primary)]">
                <BedDouble className="w-4 h-4" />
                <span>{t('label_room_number')}</span>
              </div>
              {publishedRooms.length > 0 ? (
                <div className="space-y-2.5">
                  {publishedRooms.map((r, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 p-3.5"
                    >
                      <p className="text-lg font-bold weds-tabular text-[color:var(--wed-ink)]">
                        Room #{r.roomNumber}
                      </p>
                      <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)]">
                        {r.hotelName} · Floor {r.floor} · {r.wing} wing ({r.roomType})
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[color:var(--wed-muted-ink)] leading-relaxed">
                  {t('label_room_assigning')}
                </p>
              )}

              {household?.accessToken && (
                <HotelDeskLookupBadge
                  token={household.accessToken}
                  label={household.householdName}
                />
              )}
            </section>

            <section className="weds-ornamental-card rounded-3xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[color:var(--wed-primary)]">
                <Car className="w-4 h-4" />
                <span>{t('label_pickup_driver')}</span>
              </div>
              {pickupBatches.length > 0 ? (
                <div className="space-y-2.5">
                  {pickupBatches.map((b, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 p-3.5 space-y-1.5"
                    >
                      <p className="text-sm font-semibold">{b.vehicleLabel} {b.vehiclePlate ? `(${b.vehiclePlate})` : ''}</p>
                      <p className="text-xs text-[color:var(--wed-muted-ink)]">
                        Driver: <strong>{b.driverName}</strong> · Gate: {b.pickupGate || 'Main Arrival'}
                      </p>
                      {b.driverPhoneE164 && (
                        <a
                          href={`tel:${b.driverPhoneE164}`}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[color:var(--wed-primary)]"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span className="weds-tabular">{b.driverPhoneE164}</span>
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[color:var(--wed-muted-ink)]">
                  Share your flight or train number below so our airport desk assigns your pickup car.
                </p>
              )}

              {data?.wedding?.hospitalityDeskPhoneE164 && (
                <a
                  href={`https://wa.me/${data.wedding.hospitalityDeskPhoneE164.replace('+', '')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-full border border-[color:var(--wed-primary)]/40 text-xs font-semibold text-[color:var(--wed-primary)]"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>{t('label_hospitality_desk')}</span>
                </a>
              )}
            </section>
          </div>

          {/* 3. Confirmed Household Roster + Planner-Configured Hospitality & Dining Preferences */}
          <section className="weds-ornamental-card rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-[color:var(--wed-primary)]">
                <Users className="w-4 h-4" />
                <span>{t('label_family_members')}</span>
              </div>
              <span className="text-xs text-[color:var(--wed-muted-ink)] weds-tabular">
                {members.length} / {invitedSeatCap} invited seat{invitedSeatCap === 1 ? '' : 's'}
              </span>
            </div>

            <form onSubmit={handleSaveHospitalityPreferences} className="space-y-3">
              <div className="grid grid-cols-1 gap-3">
                {members.map((m) => {
                  const mId = String(m._id);
                  const draft = prefDraft[mId] || {
                    dietaryTags: m.dietaryTags || [],
                    beverageChoice: m.beverageChoice || '',
                    rsvpAnswers: m.rsvpAnswers || {},
                  };
                  const hasChauvihar = draft.dietaryTags.some((tag) =>
                    tag.toLowerCase().includes('chauvihar')
                  );

                  return (
                    <div
                      key={mId}
                      className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{m.fullName}</p>
                          <p className="text-xs text-[color:var(--wed-muted-ink)]">
                            {draft.dietaryTags.length > 0
                              ? draft.dietaryTags.join(', ')
                              : 'Dining preference'}
                          </p>
                        </div>
                        {m.joinSource === 'invite_code' && (
                          <span className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold bg-[color:var(--wed-accent)]/20 text-[color:var(--wed-ink)] shrink-0">
                            {t('label_join_source_code')}
                          </span>
                        )}
                      </div>

                      {/* Planner-Configured Dietary Chips (Zero Hardcoding) */}
                      {enabledDietaryOptions.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[11px] font-semibold text-[color:var(--wed-muted-ink)] inline-flex items-center gap-1">
                            <Utensils className="w-3 h-3 text-[color:var(--wed-primary)]" />
                            <span>Dining Preference</span>
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {enabledDietaryOptions.map((opt: any) => {
                              const selected = draft.dietaryTags.some(
                                (tag) =>
                                  tag.toLowerCase() === String(opt.label).toLowerCase() ||
                                  tag.toLowerCase() === String(opt.key).toLowerCase()
                              );
                              return (
                                <button
                                  key={opt.key}
                                  type="button"
                                  onClick={() => toggleMemberDietary(mId, opt.label, opt.key)}
                                  className={`px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
                                    selected
                                      ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] border-transparent'
                                      : 'bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/30'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}

                            {rsvpConfig?.enableChauviharOption && (
                              <button
                                type="button"
                                onClick={() => toggleMemberPreSunset(mId)}
                                className={`px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
                                  hasChauvihar
                                    ? 'bg-amber-600 text-white border-transparent'
                                    : 'bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] border-amber-500/35'
                                }`}
                              >
                                Jain Chauvihar (Pre-Sunset)
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Planner-Configured Bar / Beverage Choice (Hidden cleanly on Dry weddings) */}
                      {showBarPreferences && beverageOptions.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[11px] font-semibold text-[color:var(--wed-muted-ink)]">
                            Beverage Preference (Where Served)
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {beverageOptions.map((bev) => {
                              const selected = draft.beverageChoice === bev;
                              return (
                                <button
                                  key={bev}
                                  type="button"
                                  onClick={() => setMemberBeverage(mId, bev)}
                                  className={`px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
                                    selected
                                      ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] border-transparent'
                                      : 'bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/30'
                                  }`}
                                >
                                  {bev}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Configurable Hospitality Questions (Tier-Filtered) */}
                      {configuredQuestions.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                          {configuredQuestions.map((q: any) => {
                            const val = draft.rsvpAnswers?.[q.key];
                            if (q.type === 'toggle') {
                              const boolVal = Boolean(val);
                              return (
                                <button
                                  key={q.key}
                                  type="button"
                                  onClick={() => setMemberAnswer(mId, q.key, !boolVal)}
                                  className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-left text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer ${
                                    boolVal
                                      ? 'bg-[color:var(--wed-primary)]/12 border-[color:var(--wed-primary)] text-[color:var(--wed-primary)]'
                                      : 'bg-[color:var(--wed-surface)] border-[color:var(--wed-accent)]/25 text-[color:var(--wed-ink)]'
                                  }`}
                                >
                                  <span>{q.label}</span>
                                  <span>{boolVal ? 'Yes' : 'No'}</span>
                                </button>
                              );
                            }
                            if (q.type === 'select' && Array.isArray(q.options) && q.options.length > 0) {
                              return (
                                <div key={q.key} className="space-y-1 sm:col-span-2">
                                  <span className="text-[11px] font-semibold text-[color:var(--wed-muted-ink)]">
                                    {q.label}
                                  </span>
                                  <div className="flex flex-wrap gap-1.5">
                                    {q.options.map((opt: string) => (
                                      <button
                                        key={opt}
                                        type="button"
                                        onClick={() =>
                                          setMemberAnswer(mId, q.key, val === opt ? '' : opt)
                                        }
                                        className={`px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
                                          val === opt
                                            ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] border-transparent'
                                            : 'bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/30'
                                        }`}
                                      >
                                        {opt}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              );
                            }
                            return (
                              <label key={q.key} className="block space-y-1 sm:col-span-2">
                                <span className="text-[11px] font-semibold text-[color:var(--wed-muted-ink)]">
                                  {q.label}
                                </span>
                                <input
                                  type="text"
                                  value={typeof val === 'string' ? val : ''}
                                  onChange={(e) => setMemberAnswer(mId, q.key, e.target.value)}
                                  placeholder="Optional note..."
                                  className="w-full min-h-[38px] px-3 rounded-xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 text-xs"
                                />
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {(enabledDietaryOptions.length > 0 || showBarPreferences || configuredQuestions.length > 0) && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={savingPrefs}
                    className="min-h-[40px] px-5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {savingPrefs ? 'Saving Preferences...' : 'Save Dining & Stay Preferences'}
                  </button>
                  {prefNotice && (
                    <p className="text-xs font-medium text-[color:var(--wed-primary)]">{prefNotice}</p>
                  )}
                </div>
              )}
            </form>
          </section>

          {/* 4. Travel Details & Presigned Private Ticket / ID Proof Uploader (Gated by Tier Visibility) */}
          {showTravelAndStaySection && (
            <section className="weds-ornamental-card rounded-3xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="weds-editorial-heading text-lg font-semibold">
                  Travel Details &amp; Pre-Check-In IDs
                </h2>
                {members.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-[color:var(--wed-muted-ink)]">
                      Upload for:
                    </span>
                    {members.map((m) => {
                      const mId = String(m._id);
                      const active = selectedDocMemberId === mId;
                      return (
                        <button
                          key={mId}
                          type="button"
                          onClick={() => setSelectedDocMemberId(mId)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer ${
                            active
                              ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] border-transparent'
                              : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-muted-ink)] border-[color:var(--wed-accent)]/30'
                          }`}
                        >
                          {m.fullName}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {Array.isArray(data?.travelGateNotices) && data.travelGateNotices.length > 0 && (
                <div className="rounded-2xl bg-amber-50/90 border border-amber-200/80 px-3.5 py-2.5 text-xs text-amber-950 space-y-1">
                  {data.travelGateNotices.map((n: any) => (
                    <p key={String(n.ceremonyId)}>{n.message}</p>
                  ))}
                </div>
              )}

              {members.length > 1 && (
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="font-semibold text-[color:var(--wed-muted-ink)]">Apply arrival to:</span>
                  <button
                    type="button"
                    onClick={() => setTravelTargetScope('household')}
                    className={`px-2.5 py-1 rounded-full font-semibold border cursor-pointer ${
                      travelTargetScope === 'household'
                        ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] border-transparent'
                        : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-muted-ink)] border-[color:var(--wed-accent)]/30'
                    }`}
                  >
                    Whole Household
                  </button>
                  <button
                    type="button"
                    onClick={() => setTravelTargetScope('member')}
                    className={`px-2.5 py-1 rounded-full font-semibold border cursor-pointer ${
                      travelTargetScope === 'member'
                        ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] border-transparent'
                        : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-muted-ink)] border-[color:var(--wed-accent)]/30'
                    }`}
                  >
                    Selected Member Only
                  </button>
                </div>
              )}

              <form onSubmit={handleSaveTravelLeg} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={flightCode}
                  onChange={(e) => setFlightCode(e.target.value)}
                  placeholder="Flight / Train # (e.g. 6E-2045)"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 text-sm"
                />
                <input
                  type="datetime-local"
                  value={arrivalDateTime}
                  onChange={(e) => setArrivalDateTime(e.target.value)}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 text-sm weds-tabular"
                />
                <button
                  type="submit"
                  disabled={savingTravel}
                  className="min-h-[44px] px-5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-sm font-semibold cursor-pointer disabled:opacity-50"
                >
                  {savingTravel ? 'Saving...' : 'Save Arrival'}
                </button>
              </form>

              <div className="flex flex-wrap gap-3 pt-1">
                <label className="min-h-[42px] px-4 rounded-full border border-[color:var(--wed-accent)]/45 bg-[color:var(--wed-bg)] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer">
                  <FileUp className="w-4 h-4 text-[color:var(--wed-primary)]" />
                  <span>{uploading === 'travel_ticket' ? 'Uploading...' : t('cta_upload_ticket')}</span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={(e) => handlePresignedUpload('travel_ticket', e.target.files?.[0])}
                  />
                </label>

                <label className="min-h-[42px] px-4 rounded-full border border-[color:var(--wed-accent)]/45 bg-[color:var(--wed-bg)] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer">
                  <FileUp className="w-4 h-4 text-[color:var(--wed-primary)]" />
                  <span>{uploading === 'id_doc' ? 'Uploading...' : t('cta_upload_id')}</span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={(e) => handlePresignedUpload('id_doc', e.target.files?.[0])}
                  />
                </label>
              </div>

              {uploadNotice && (
                <p className="text-xs sm:text-sm rounded-xl px-3.5 py-2 bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35">
                  {uploadNotice}
                </p>
              )}
            </section>
          )}
        </div>
      )}
    </GuestBottomNavShell>
  );
}
