'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  BedDouble,
  Camera,
  Car,
  Check,
  ChevronRight,
  Copy,
  FileUp,
  HeartPulse,
  KeyRound,
  Link2Off,
  Lock,
  MessageCircle,
  Phone,
  PlaneLanding,
  QrCode,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  Users,
  Utensils,
} from 'lucide-react';
import { GuestBottomNavShell } from './GuestBottomNavShell';
import { GuestIdMaskingModal } from './GuestIdMaskingModal';
import { GuestBottomSheet } from './GuestBottomSheet';
import { useGuestPortalData } from './useGuestPortalData';
import { useWeddingLocale } from '../WeddingLocaleProvider';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingAbsoluteUrl, buildWeddingHref, copyTextSafe } from '@/weds/lib/routing';

type StaySheetKey = 'room' | 'travel' | 'id' | 'dining' | 'family' | null;

const ID_DOC_TYPE_OPTIONS = [
  { value: 'aadhaar_masked', label: 'Masked Aadhaar (Recommended)' },
  { value: 'passport', label: 'Passport' },
  { value: 'driving_license', label: 'Driving License' },
  { value: 'voter_id', label: 'Voter ID' },
  { value: 'other', label: 'Other Govt ID' },
] as const;

const HELPDESK_CATEGORY_LABEL: Record<string, string> = {
  medical_wheelchair: 'Medical & Wheelchair',
  hotel_desk: 'Hotel Check-In Desk',
  transport: 'Transport & Pickups',
  planner_desk: 'Wedding Concierge',
  emergency: 'Emergency Support',
};

function formatVenueTime(iso: string | Date | undefined | null, timeZone = 'Asia/Kolkata'): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone,
    }).format(dt);
  } catch {
    return dt.toLocaleString('en-IN');
  }
}

function formatHour12(hour?: number): string {
  const h = Number.isFinite(Number(hour)) ? Math.max(0, Math.min(23, Math.floor(Number(hour)))) : 14;
  if (h === 0) return '12:00 AM';
  if (h < 12) return `${h}:00 AM`;
  if (h === 12) return '12:00 PM';
  return `${h - 12}:00 PM`;
}

function toDatetimeLocalValue(iso?: string | Date | null): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return new Date(dt.getTime() - dt.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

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
  const cells: boolean[] = [];
  for (let i = 0; i < 49; i++) {
    const code = token.charCodeAt(i % Math.max(1, token.length)) + i * 17;
    cells.push(code % 3 !== 0);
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
          <QrCode className="w-3.5 h-3.5 shrink-0" />
          <span>Hotel Desk Quick-Lookup Pass</span>
        </div>
        <p className="text-sm font-semibold whitespace-normal break-words">{label}</p>
        <p className="text-xs text-[color:var(--wed-muted-ink)] font-mono weds-tabular break-all">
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

  const [activeSheet, setActiveSheet] = useState<StaySheetKey>(null);
  const [deepLinkHandled, setDeepLinkHandled] = useState(false);

  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedMoments, setCopiedMoments] = useState(false);
  const [uploading, setUploading] = useState<'id_doc' | 'travel_ticket' | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [selectedDocMemberId, setSelectedDocMemberId] = useState('');
  const [idDocType, setIdDocType] = useState<string>('aadhaar_masked');
  const [dpdpConsentChecked, setDpdpConsentChecked] = useState(false);
  const [pendingMaskFile, setPendingMaskFile] = useState<File | null>(null);
  const [reopenIdAfterMask, setReopenIdAfterMask] = useState(false);
  const [confirmDeleteIdMemberId, setConfirmDeleteIdMemberId] = useState<string | null>(null);
  const [deletingIdMemberId, setDeletingIdMemberId] = useState<string | null>(null);
  const [confirmUnlinkMemberId, setConfirmUnlinkMemberId] = useState<string | null>(null);
  const [unlinkingMemberId, setUnlinkingMemberId] = useState<string | null>(null);
  const [togglingLinkLock, setTogglingLinkLock] = useState(false);

  // Arrival + Return / Departure Travel state
  const [arrivalMode, setArrivalMode] = useState<'flight' | 'train' | 'road'>('flight');
  const [flightCode, setFlightCode] = useState('');
  const [arrivalDateTime, setArrivalDateTime] = useState('');
  const [departureMode, setDepartureMode] = useState<'flight' | 'train' | 'road'>('flight');
  const [departureCode, setDepartureCode] = useState('');
  const [departureDateTime, setDepartureDateTime] = useState('');
  const [travelTargetScope, setTravelTargetScope] = useState<'household' | 'member'>('household');
  const [travelDirty, setTravelDirty] = useState(false);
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
  const [prefsDirty, setPrefsDirty] = useState(false);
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
  const helpdeskContacts: any[] = data?.wedding?.helpdeskContacts || [];
  const venueTimezone: string = data?.wedding?.venueTimezone || 'Asia/Kolkata';
  const checkInHour = rsvpConfig?.hotelCheckInHour ?? 14;
  const checkOutHour = rsvpConfig?.hotelCheckOutHour ?? 11;
  const checkoutNote: string | undefined = rsvpConfig?.hotelCheckoutNote;
  const familyLinkLocked = Boolean(household?.familyLinkLocked || details?.familyLinkLocked);
  const isPrimarySession = Boolean(household?.isPrimarySession || details?.isPrimarySession);
  const effectiveSeatCap: number =
    household?.effectiveSeatCap ?? details?.effectiveSeatCap ?? household?.invitedSeatCap ?? members.length;

  const inviteScope: 'individual' | 'couple' | 'sahparivar' | 'named_only' =
    household?.inviteScope || details?.inviteScope || 'sahparivar';
  const invitedSeatCap: number =
    household?.invitedSeatCap ?? details?.invitedSeatCap ?? details?.maxMembersCap ?? members.length;
  const canShareFamilyCode =
    Boolean(familyInviteCode) &&
    !familyLinkLocked &&
    (inviteScope === 'sahparivar' || inviteScope === 'couple') &&
    members.length < effectiveSeatCap;
  const familyShareUrl = household?.accessToken
    ? buildWeddingAbsoluteUrl(slug, `g/${household.accessToken}`, host)
    : '';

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
    () => (rsvpConfig?.beverageConfig?.options || []).filter(Boolean),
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

  const showStaySection = activeTierVis.showStayNeeded !== false;
  const showTravelAndStaySection =
    activeTierVis.showTravelArrival !== false || showStaySection;

  // Deep link handler (?open=travel|id|dining|family|room)
  useEffect(() => {
    if (loading || !data || deepLinkHandled || typeof window === 'undefined') return;
    const openParam = new URLSearchParams(window.location.search).get('open');
    if (openParam) {
      if (openParam === 'id' && !showStaySection) {
        setActiveSheet('dining');
      } else if (openParam === 'travel' && !showTravelAndStaySection) {
        setActiveSheet('dining');
      } else if (['room', 'travel', 'id', 'dining', 'family'].includes(openParam)) {
        setActiveSheet(openParam as StaySheetKey);
      }
    }
    setDeepLinkHandled(true);
  }, [loading, data, deepLinkHandled, showStaySection, showTravelAndStaySection]);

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
    const existingArrival = (activeMember?.travelLegs || []).find((l: any) => l.direction === 'arrival');
    const existingDeparture = (activeMember?.travelLegs || []).find((l: any) => l.direction === 'departure');

    setArrivalMode(existingArrival?.mode || 'flight');
    setFlightCode(existingArrival?.carrierCode || '');
    setArrivalDateTime(toDatetimeLocalValue(existingArrival?.arrivalTime));

    setDepartureMode(existingDeparture?.mode || 'flight');
    setDepartureCode(existingDeparture?.carrierCode || '');
    setDepartureDateTime(toDatetimeLocalValue(existingDeparture?.arrivalTime));
    setTravelDirty(false);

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
    setPrefsDirty(false);
  }, [members, selectedDocMemberId]);

  const staySummary = useMemo(() => {
    const isDeclined = household?.rsvpStatus === 'declined';
    const arrivalLeg = members.flatMap((m) => m.travelLegs || []).find((l: any) => l.direction !== 'departure');
    const departureLeg = members.flatMap((m) => m.travelLegs || []).find((l: any) => l.direction === 'departure');
    const idCount = members.filter((m) => Boolean(m.hasIdDoc)).length;
    const linkedPhoneCount = members.filter((m) => Boolean(m.hasPhone)).length;
    const distinctDiets = Array.from(
      new Set(members.flatMap((m) => (Array.isArray(m.dietaryTags) ? m.dietaryTags : [])).filter(Boolean))
    );

    const travelDone =
      isDeclined ||
      activeTierVis.showTravelArrival === false ||
      Boolean(arrivalLeg && (arrivalLeg.carrierCode || arrivalLeg.arrivalTime));
    const dietaryDone =
      isDeclined ||
      members.length === 0 ||
      members.every((m) => Array.isArray(m.dietaryTags) && m.dietaryTags.length > 0);
    const idDone = isDeclined || !showStaySection || idCount > 0;
    const attentionCount = (travelDone && dietaryDone ? 0 : 1) + (idDone ? 0 : 1);

    return {
      arrivalLeg,
      departureLeg,
      idCount,
      linkedPhoneCount,
      distinctDiets,
      attentionCount,
    };
  }, [household?.rsvpStatus, members, activeTierVis.showTravelArrival, showStaySection]);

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
    ? `https://wa.me/${String(data.wedding.hospitalityDeskPhoneE164).replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
        `Namaste! Regarding our invitation for ${household?.householdName || 'our family'} (${data?.wedding?.title || coupleLabel}): `
      )}`
    : null;

  const toggleMemberDietary = (memberId: string, label: string, key: string) => {
    setPrefNotice(null);
    setPrefsDirty(true);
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
    setPrefsDirty(true);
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
    setPrefsDirty(true);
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
    setPrefsDirty(true);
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
      setPrefsDirty(false);
      setPrefNotice('Dining & hospitality preferences saved.');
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
    if (category === 'id_doc' && !dpdpConsentChecked) {
      setUploadNotice('Please tick the DPDP hotel check-in consent box before uploading an ID.');
      return;
    }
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

      const putRes = await fetch(signed.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        body: file,
      });
      if (!putRes.ok) {
        throw new Error(`Upload failed (${putRes.status}). Please retry on a stable connection.`);
      }

      await weddingApiFetch(`/guest/portal/${encodeURIComponent(slug)}/me/member-docs${hhQs}`, {
        method: 'POST',
        body: JSON.stringify({
          memberId: selectedDocMemberId || members[0]?._id,
          ...(category === 'id_doc'
            ? {
                idDocKey: signed.storageKey,
                idDocumentType: idDocType,
                consentAccepted: true,
              }
            : { ticketStorageKey: signed.storageKey }),
        }),
      });

      setUploadNotice(
        category === 'id_doc'
          ? 'Masked check-in ID securely saved to private vault.'
          : 'Travel ticket uploaded and synced with pickup desk.'
      );
      await reload();
    } catch (err: any) {
      setUploadNotice(err?.message || 'Upload failed.');
    } finally {
      setUploading(null);
    }
  };

  const handleDeleteMemberId = async (memberId: string) => {
    setDeletingIdMemberId(memberId);
    setUploadNotice(null);
    try {
      const hhQs =
        data?.isPlannerDemoPreview && household?.id
          ? `?householdId=${encodeURIComponent(String(household.id))}`
          : '';
      await weddingApiFetch(
        `/guest/portal/${encodeURIComponent(slug)}/me/member-docs/${encodeURIComponent(memberId)}${hhQs}`,
        { method: 'DELETE' }
      );
      setConfirmDeleteIdMemberId(null);
      setUploadNotice('Check-in ID permanently erased from the private vault.');
      await reload();
    } catch (err: any) {
      setUploadNotice(err?.message || 'Could not erase ID right now.');
    } finally {
      setDeletingIdMemberId(null);
    }
  };

  const handleUnlinkMemberPhone = async (memberId: string) => {
    setUnlinkingMemberId(memberId);
    setPrefNotice(null);
    try {
      const hhQs =
        data?.isPlannerDemoPreview && household?.id
          ? `?householdId=${encodeURIComponent(String(household.id))}`
          : '';
      await weddingApiFetch(
        `/guest/portal/${encodeURIComponent(slug)}/me/members/${encodeURIComponent(memberId)}/unlink${hhQs}`,
        { method: 'POST' }
      );
      setConfirmUnlinkMemberId(null);
      setPrefNotice('Phone unlinked and previous session signed out.');
      await reload();
    } catch (err: any) {
      setPrefNotice(err?.message || 'Could not unlink phone.');
    } finally {
      setUnlinkingMemberId(null);
    }
  };

  const handleToggleFamilyLinkLock = async () => {
    setTogglingLinkLock(true);
    setPrefNotice(null);
    try {
      const hhQs =
        data?.isPlannerDemoPreview && household?.id
          ? `?householdId=${encodeURIComponent(String(household.id))}`
          : '';
      await weddingApiFetch(`/guest/portal/${encodeURIComponent(slug)}/me/family-link-lock${hhQs}`, {
        method: 'PATCH',
        body: JSON.stringify({ locked: !familyLinkLocked }),
      });
      await reload();
    } catch (err: any) {
      setPrefNotice(err?.message || 'Could not update family link lock.');
    } finally {
      setTogglingLinkLock(false);
    }
  };

  const handleSaveTravelLeg = async (e: React.FormEvent) => {
    e.preventDefault();
    const legsToSave: Array<{
      direction: 'arrival' | 'departure';
      mode: 'flight' | 'train' | 'road';
      carrierCode?: string;
      arrivalTime?: string;
    }> = [];

    if (flightCode.trim() || arrivalDateTime) {
      legsToSave.push({
        direction: 'arrival',
        mode: arrivalMode,
        carrierCode: flightCode.trim() || undefined,
        arrivalTime: arrivalDateTime ? new Date(arrivalDateTime).toISOString() : undefined,
      });
    }
    if (departureCode.trim() || departureDateTime) {
      legsToSave.push({
        direction: 'departure',
        mode: departureMode,
        carrierCode: departureCode.trim() || undefined,
        arrivalTime: departureDateTime ? new Date(departureDateTime).toISOString() : undefined,
      });
    }
    if (legsToSave.length === 0) {
      setUploadNotice('Enter your arrival flight/train details or return checkout timing first.');
      return;
    }

    setSavingTravel(true);
    setUploadNotice(null);
    try {
      const hhQs =
        data?.isPlannerDemoPreview && household?.id
          ? `?householdId=${encodeURIComponent(String(household.id))}`
          : '';
      const activeMemberId = selectedDocMemberId || String(members[0]?._id || '');
      await weddingApiFetch(`/guest/portal/${encodeURIComponent(slug)}/me/rsvp${hhQs}`, {
        method: 'POST',
        body: JSON.stringify(
          travelTargetScope === 'member' && activeMemberId
            ? {
                mode: household?.rsvpStatus === 'declined' ? 'declined' : 'attending',
                applyFirstTravelToAllMembers: false,
                memberUpdates: [{ memberId: activeMemberId, travelLegs: legsToSave }],
              }
            : {
                mode: household?.rsvpStatus === 'declined' ? 'declined' : 'attending',
                applyFirstTravelToAllMembers: true,
                memberUpdates: members.map((m, idx) => ({
                  memberId: String(m._id),
                  ...(idx === 0 ? { travelLegs: legsToSave } : {}),
                })),
              }
        ),
      });
      setTravelDirty(false);
      setUploadNotice(
        travelTargetScope === 'member'
          ? 'Updated arrival & departure schedule for this member.'
          : 'Arrival & departure schedule synced for your household.'
      );
      await reload();
    } catch (err: any) {
      setUploadNotice(err?.message || 'Could not save travel details.');
    } finally {
      setSavingTravel(false);
    }
  };

  const activeIdMember = members.find((m) => String(m._id) === selectedDocMemberId) || members[0];
  const activeIdMemberId = activeIdMember ? String(activeIdMember._id) : '';
  const activeIdDocLabel =
    ID_DOC_TYPE_OPTIONS.find((o) => o.value === (activeIdMember?.idDocumentType || idDocType))?.label ||
    'Government ID';

  return (
    <GuestBottomNavShell
      slug={slug}
      host={host}
      activeTab="my-stay"
      coupleLabel={data?.wedding?.title || coupleLabel}
      isOffline={isOffline}
      isPlannerDemoPreview={data?.isPlannerDemoPreview}
      role={data?.role}
      weddingId={weddingId}
      stayAttentionCount={staySummary.attentionCount}
    >
      {loading ? (
        <div className="space-y-4 animate-pulse">
          <div className="h-32 rounded-3xl bg-[color:var(--wed-surface)]" />
          <div className="h-64 rounded-3xl bg-[color:var(--wed-surface)]" />
        </div>
      ) : error ? (
        <div className="weds-ornamental-card rounded-3xl p-6 text-center text-sm text-red-700">
          {error}
        </div>
      ) : (
        <div className="space-y-5 max-w-2xl mx-auto">
          {/* Household Pass Summary Header */}
          <section className="weds-ornamental-card rounded-[26px] p-5 space-y-2">
            <p className="text-xs uppercase tracking-[0.16em] font-semibold text-[color:var(--wed-accent)]">
              {household?.inviteTier?.label || 'Household Hospitality Pass'}
            </p>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h1 className="weds-editorial-heading text-2xl sm:text-3xl font-semibold">
                {household?.householdName}
              </h1>
              <span className="rounded-full px-3 py-1 text-xs font-semibold bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 weds-tabular">
                {members.length} of {invitedSeatCap} seat{invitedSeatCap === 1 ? '' : 's'}
              </span>
            </div>
            <p className="text-sm text-[color:var(--wed-muted-ink)]">
              Tap any row below to manage rooms, arrival/return travel, hotel check-in IDs, dining, or family phone links.
            </p>
          </section>

          {/* Gate-3 Travel Notice Banner */}
          {Array.isArray(data?.travelGateNotices) && data.travelGateNotices.length > 0 && (
            <section className="rounded-2xl bg-amber-50/95 border border-amber-200 px-4 py-3 text-sm text-amber-950 space-y-1">
              {data.travelGateNotices.map((n: any) => (
                <p key={String(n.ceremonyId)} className="leading-snug">
                  {n.message}
                </p>
              ))}
            </section>
          )}

          {/* Apple Grouped Inset Summary Rows */}
          <section className="rounded-[26px] bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 divide-y divide-[color:var(--wed-accent)]/20 overflow-hidden shadow-xs">
            {/* Row 1: Room & Check-In / Checkout */}
            <button
              type="button"
              onClick={() => setActiveSheet('room')}
              className="w-full min-h-[68px] px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[color:var(--wed-bg)]/60 transition-colors cursor-pointer"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <span className="w-10 h-10 rounded-2xl bg-[color:var(--wed-primary)]/12 text-[color:var(--wed-primary)] inline-flex items-center justify-center shrink-0 mt-0.5">
                  <BedDouble className="w-5 h-5" />
                </span>
                <div className="min-w-0 space-y-0.5">
                  <p className="text-base font-semibold text-[color:var(--wed-ink)] leading-snug">
                    Room Pass &amp; Check-In / Check-Out
                  </p>
                  <p className="text-sm text-[color:var(--wed-muted-ink)] leading-snug weds-tabular">
                    {publishedRooms.length > 0
                      ? `Room #${publishedRooms[0].roomNumber} (${publishedRooms[0].hotelName})`
                      : 'Room desk QR pass ready · Suite assigning'}
                    {' · '}Check-In {formatHour12(checkInHour)} / Check-Out {formatHour12(checkOutHour)}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-[color:var(--wed-muted-ink)] shrink-0" />
            </button>

            {/* Row 2: Arrival & Return Travel */}
            {showTravelAndStaySection && (
              <button
                type="button"
                onClick={() => {
                  setUploadNotice(null);
                  setActiveSheet('travel');
                }}
                className="w-full min-h-[68px] px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[color:var(--wed-bg)]/60 transition-colors cursor-pointer"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <span className="w-10 h-10 rounded-2xl bg-[color:var(--wed-primary)]/12 text-[color:var(--wed-primary)] inline-flex items-center justify-center shrink-0 mt-0.5">
                    <PlaneLanding className="w-5 h-5" />
                  </span>
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-base font-semibold text-[color:var(--wed-ink)] leading-snug">
                      Arrival, Return &amp; Pickup Chauffeur
                    </p>
                    <p className="text-sm text-[color:var(--wed-muted-ink)] leading-snug weds-tabular">
                      {staySummary.arrivalLeg?.carrierCode
                        ? `Arrival: ${staySummary.arrivalLeg.carrierCode}`
                        : 'Arrival: Add flight / train'}
                      {staySummary.arrivalLeg?.arrivalTime
                        ? ` (${formatVenueTime(staySummary.arrivalLeg.arrivalTime, venueTimezone)})`
                        : ''}
                      {staySummary.departureLeg?.carrierCode || staySummary.departureLeg?.arrivalTime
                        ? ` · Return: ${staySummary.departureLeg.carrierCode || 'Set'}`
                        : ''}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-[color:var(--wed-muted-ink)] shrink-0" />
              </button>
            )}

            {/* Row 3: Hotel Check-In IDs (Hidden cleanly if showStayNeeded === false) */}
            {showStaySection && (
              <button
                type="button"
                onClick={() => {
                  setUploadNotice(null);
                  setConfirmDeleteIdMemberId(null);
                  setActiveSheet('id');
                }}
                className="w-full min-h-[68px] px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[color:var(--wed-bg)]/60 transition-colors cursor-pointer"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <span className="w-10 h-10 rounded-2xl bg-[color:var(--wed-primary)]/12 text-[color:var(--wed-primary)] inline-flex items-center justify-center shrink-0 mt-0.5">
                    <ShieldCheck className="w-5 h-5" />
                  </span>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-base font-semibold text-[color:var(--wed-ink)] leading-snug">
                        Hotel Check-In IDs
                      </p>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold weds-tabular ${
                          staySummary.idCount > 0
                            ? 'bg-emerald-600/12 text-emerald-800'
                            : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-muted-ink)] border border-[color:var(--wed-accent)]/25'
                        }`}
                      >
                        {staySummary.idCount}/{members.length} Saved
                      </span>
                    </div>
                    <p className="text-sm text-[color:var(--wed-muted-ink)] leading-snug">
                      Masked upload with automatic post-wedding erasure
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-[color:var(--wed-muted-ink)] shrink-0" />
              </button>
            )}

            {/* Row 4: Dining & Preferences */}
            <button
              type="button"
              onClick={() => {
                setPrefNotice(null);
                setActiveSheet('dining');
              }}
              className="w-full min-h-[68px] px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[color:var(--wed-bg)]/60 transition-colors cursor-pointer"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <span className="w-10 h-10 rounded-2xl bg-[color:var(--wed-primary)]/12 text-[color:var(--wed-primary)] inline-flex items-center justify-center shrink-0 mt-0.5">
                  <Utensils className="w-5 h-5" />
                </span>
                <div className="min-w-0 space-y-0.5">
                  <p className="text-base font-semibold text-[color:var(--wed-ink)] leading-snug">
                    Dining &amp; Comfort Preferences
                  </p>
                  <p className="text-sm text-[color:var(--wed-muted-ink)] leading-snug">
                    {staySummary.distinctDiets.length > 0
                      ? staySummary.distinctDiets.join(' · ')
                      : 'Set vegetarian, Jain, or allergy notes per guest'}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-[color:var(--wed-muted-ink)] shrink-0" />
            </button>

            {/* Row 5: Family Access & Link */}
            <button
              type="button"
              onClick={() => {
                setPrefNotice(null);
                setConfirmUnlinkMemberId(null);
                setActiveSheet('family');
              }}
              className="w-full min-h-[68px] px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[color:var(--wed-bg)]/60 transition-colors cursor-pointer"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <span className="w-10 h-10 rounded-2xl bg-[color:var(--wed-primary)]/12 text-[color:var(--wed-primary)] inline-flex items-center justify-center shrink-0 mt-0.5">
                  <Users className="w-5 h-5" />
                </span>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-base font-semibold text-[color:var(--wed-ink)] leading-snug">
                      Family Phones &amp; Invite Link
                    </p>
                    <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 weds-tabular">
                      {staySummary.linkedPhoneCount}/{effectiveSeatCap} Linked ·{' '}
                      {familyLinkLocked ? 'Locked' : 'Open'}
                    </span>
                  </div>
                  <p className="text-sm text-[color:var(--wed-muted-ink)] leading-snug">
                    Share personal link with spouse/family or manage claimed phones
                  </p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-[color:var(--wed-muted-ink)] shrink-0" />
            </button>
          </section>

          {/* Direct Emergency & Hospitality Helpdesk Directory (Always Visible) */}
          {helpdeskContacts.length > 0 && (
            <section className="weds-ornamental-card rounded-[26px] p-5 space-y-3.5">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-[color:var(--wed-primary)]">
                  <HeartPulse className="w-4 h-4 shrink-0" />
                  <span>Hospitality &amp; Assistance Desk</span>
                </div>
                <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)]">
                  1-tap call or WhatsApp our on-ground team for check-in, pickups, wheelchair assist, or urgent medical help.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {helpdeskContacts.map((c: any) => {
                  const digits = String(c.phoneE164 || '').replace(/[^0-9]/g, '');
                  const catLabel = HELPDESK_CATEGORY_LABEL[c.category] || 'Assistance Desk';
                  return (
                    <div
                      key={c.contactId || `${c.category}-${c.phoneE164}`}
                      className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 p-4 flex flex-col gap-3"
                    >
                      <div className="space-y-0.5">
                        <p className="text-xs font-semibold uppercase tracking-wider text-[color:var(--wed-accent)]">
                          {catLabel}
                        </p>
                        <p className="text-base font-semibold text-[color:var(--wed-ink)] whitespace-normal break-words">
                          {c.label}
                        </p>
                        <p className="text-sm text-[color:var(--wed-muted-ink)] whitespace-normal break-words">
                          {c.contactName}
                          {c.deskLocation ? ` · ${c.deskLocation}` : ''}
                        </p>
                        {c.notes && (
                          <p className="text-xs text-[color:var(--wed-muted-ink)] leading-snug whitespace-normal break-words">
                            {c.notes}
                          </p>
                        )}
                      </div>
                      <div className="mt-auto flex flex-wrap gap-3">
                        <a
                          href={`tel:${c.phoneE164}`}
                          className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-primary)]/40 bg-[color:var(--wed-surface)] text-sm font-semibold text-[color:var(--wed-primary)] inline-flex items-center gap-1.5"
                        >
                          <Phone className="w-4 h-4 shrink-0" />
                          <span>Call</span>
                        </a>
                        {digits && (
                          <a
                            href={`https://wa.me/${digits}?text=${encodeURIComponent(
                              `Namaste ${c.contactName}, this is ${household?.householdName || 'a wedding guest'} at ${data?.wedding?.title || coupleLabel}. `
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                            className="min-h-[44px] px-4 rounded-full bg-[#25D366] text-[#052e16] text-sm font-semibold inline-flex items-center gap-1.5"
                          >
                            <MessageCircle className="w-4 h-4 shrink-0" />
                            <span>WhatsApp</span>
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* DPDP Privacy Notice Footer */}
          <footer className="rounded-2xl px-4 py-3.5 bg-[color:var(--wed-surface)]/75 border border-[color:var(--wed-accent)]/20 text-xs text-[color:var(--wed-muted-ink)] flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 text-[color:var(--wed-primary)]" />
              <span>
                Your travel &amp; masked check-in IDs are stored privately for this wedding only and auto-purged post-celebration.
              </span>
            </span>
            {(data?.wedding?.privacyContactEmail || data?.wedding?.privacyContactPhoneE164) && (
              <span className="font-medium text-[color:var(--wed-ink)] weds-tabular">
                Privacy Contact:{' '}
                {data?.wedding?.privacyContactEmail || data?.wedding?.privacyContactPhoneE164}
              </span>
            )}
          </footer>
        </div>
      )}

      {/* SHEET 1: Room & Hotel Check-In / Checkout */}
      <GuestBottomSheet
        open={activeSheet === 'room'}
        onClose={() => setActiveSheet(null)}
        title="Room & Hotel Check-In"
        subtitle={`Venue Standard: Check-In ${formatHour12(checkInHour)} · Check-Out ${formatHour12(checkOutHour)}`}
      >
        <div className="space-y-4">
          {publishedRooms.length > 0 ? (
            <div className="space-y-2.5">
              {publishedRooms.map((r, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 p-4 space-y-1"
                >
                  <p className="text-xl font-bold weds-tabular text-[color:var(--wed-ink)]">
                    Room #{r.roomNumber}
                  </p>
                  <p className="text-sm text-[color:var(--wed-muted-ink)]">
                    {r.hotelName} · Floor {r.floor} · {r.wing} wing ({r.roomType})
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25 p-4 text-sm text-[color:var(--wed-muted-ink)] leading-relaxed">
              {t('label_room_assigning')}
            </div>
          )}

          {checkoutNote && (
            <div className="rounded-2xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25 p-3.5 text-sm text-[color:var(--wed-ink)]">
              <p className="text-xs font-semibold uppercase tracking-wider text-[color:var(--wed-primary)] mb-1">
                Check-Out &amp; Concierge Note
              </p>
              <p className="leading-snug">{checkoutNote}</p>
            </div>
          )}

          {household?.accessToken && (
            <HotelDeskLookupBadge token={household.accessToken} label={household.householdName} />
          )}
        </div>
      </GuestBottomSheet>

      {/* SHEET 2: Arrival, Return / Departure & Assigned Pickup Driver */}
      <GuestBottomSheet
        open={activeSheet === 'travel'}
        onClose={() => {
          setTravelDirty(false);
          setActiveSheet(null);
        }}
        title="Arrival, Return & Pickups"
        subtitle={`Times shown in ${venueTimezone}`}
        hasUnsavedChanges={travelDirty}
        footer={
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                setTravelDirty(false);
                setActiveSheet(null);
              }}
              className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/40 bg-[color:var(--wed-bg)] text-sm font-semibold cursor-pointer"
            >
              Close
            </button>
            <button
              type="submit"
              form="guest-travel-form"
              disabled={savingTravel}
              className="flex-1 sm:flex-none min-h-[44px] px-6 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {savingTravel ? 'Saving…' : 'Save Travel Details'}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          {pickupBatches.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[color:var(--wed-primary)] inline-flex items-center gap-1.5">
                <Car className="w-4 h-4" />
                <span>Assigned Pickup Chauffeur</span>
              </p>
              {pickupBatches.map((b, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 p-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-semibold">
                      {b.vehicleLabel} {b.vehiclePlate ? `(${b.vehiclePlate})` : ''}
                    </p>
                    <p className="text-xs text-[color:var(--wed-muted-ink)]">
                      Driver: <strong>{b.driverName}</strong> · Gate: {b.pickupGate || 'Main Arrival'}
                    </p>
                  </div>
                  {b.driverPhoneE164 && (
                    <a
                      href={`tel:${b.driverPhoneE164}`}
                      className="min-h-[44px] px-4 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-sm font-semibold inline-flex items-center gap-1.5"
                    >
                      <Phone className="w-4 h-4" />
                      <span>Call Driver</span>
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}

          {members.length > 1 && (
            <div className="space-y-2">
              <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)] block">
                Apply schedule to
              </span>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setTravelTargetScope('household')}
                  className={`min-h-[44px] px-4 rounded-full text-sm font-semibold border cursor-pointer ${
                    travelTargetScope === 'household'
                      ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] border-transparent'
                      : 'bg-[color:var(--wed-surface)] text-[color:var(--wed-muted-ink)] border-[color:var(--wed-accent)]/30'
                  }`}
                >
                  Whole Household
                </button>
                <button
                  type="button"
                  onClick={() => setTravelTargetScope('member')}
                  className={`min-h-[44px] px-4 rounded-full text-sm font-semibold border cursor-pointer ${
                    travelTargetScope === 'member'
                      ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] border-transparent'
                      : 'bg-[color:var(--wed-surface)] text-[color:var(--wed-muted-ink)] border-[color:var(--wed-accent)]/30'
                  }`}
                >
                  Single Member
                </button>
              </div>
              {travelTargetScope === 'member' && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {members.map((m) => {
                    const mId = String(m._id);
                    return (
                      <button
                        key={mId}
                        type="button"
                        onClick={() => setSelectedDocMemberId(mId)}
                        className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold border cursor-pointer ${
                          selectedDocMemberId === mId
                            ? 'bg-[color:var(--wed-primary)]/15 text-[color:var(--wed-primary)] border-[color:var(--wed-primary)]'
                            : 'bg-[color:var(--wed-surface)] text-[color:var(--wed-muted-ink)] border-[color:var(--wed-accent)]/30'
                        }`}
                      >
                        {m.fullName}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <form id="guest-travel-form" onSubmit={handleSaveTravelLeg} className="space-y-4">
            <div className="rounded-2xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[color:var(--wed-ink)]">Arrival Transfer</p>
                <div className="flex gap-1.5">
                  {(['flight', 'train', 'road'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setArrivalMode(m);
                        setTravelDirty(true);
                      }}
                      className={`min-h-[36px] px-3 rounded-full text-xs font-semibold capitalize border cursor-pointer ${
                        arrivalMode === m
                          ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] border-transparent'
                          : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-muted-ink)] border-[color:var(--wed-accent)]/25'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="text"
                value={flightCode}
                onChange={(e) => {
                  setFlightCode(e.target.value);
                  setTravelDirty(true);
                }}
                placeholder="Flight / Train # or Pickup Note (e.g. 6E-2045)"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 text-base"
              />
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                  Arrival Date &amp; Time
                </span>
                <input
                  type="datetime-local"
                  value={arrivalDateTime}
                  onChange={(e) => {
                    setArrivalDateTime(e.target.value);
                    setTravelDirty(true);
                  }}
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 text-base weds-tabular"
                />
              </label>
            </div>

            <div className="rounded-2xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[color:var(--wed-ink)]">
                  Return / Checkout Drop-Off (Optional)
                </p>
                <div className="flex gap-1.5">
                  {(['flight', 'train', 'road'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setDepartureMode(m);
                        setTravelDirty(true);
                      }}
                      className={`min-h-[36px] px-3 rounded-full text-xs font-semibold capitalize border cursor-pointer ${
                        departureMode === m
                          ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] border-transparent'
                          : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-muted-ink)] border-[color:var(--wed-accent)]/25'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="text"
                value={departureCode}
                onChange={(e) => {
                  setDepartureCode(e.target.value);
                  setTravelDirty(true);
                }}
                placeholder="Return Flight / Train # (e.g. UK-812)"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 text-base"
              />
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                  Departure Date &amp; Time
                </span>
                <input
                  type="datetime-local"
                  value={departureDateTime}
                  onChange={(e) => {
                    setDepartureDateTime(e.target.value);
                    setTravelDirty(true);
                  }}
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 text-base weds-tabular"
                />
              </label>
            </div>
          </form>

          <label className="w-full min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/45 bg-[color:var(--wed-surface)] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer">
            <FileUp className="w-4 h-4 text-[color:var(--wed-primary)]" />
            <span>{uploading === 'travel_ticket' ? 'Uploading Ticket…' : t('cta_upload_ticket')}</span>
            <input
              type="file"
              accept="image/*,application/pdf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                handlePresignedUpload('travel_ticket', f);
              }}
            />
          </label>

          {uploadNotice && (
            <p className="text-sm rounded-xl px-3.5 py-2.5 bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/35">
              {uploadNotice}
            </p>
          )}
        </div>
      </GuestBottomSheet>

      {/* SHEET 3: DPDP Check-In ID Vault (1-sheet-at-a-time swap before GuestIdMaskingModal) */}
      <GuestBottomSheet
        open={activeSheet === 'id'}
        onClose={() => {
          setConfirmDeleteIdMemberId(null);
          setActiveSheet(null);
        }}
        title="Hotel Check-In IDs"
        subtitle="Optional pre-check-in ID upload with client-side blackout & automatic purge."
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setActiveSheet(null)}
              className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/40 bg-[color:var(--wed-bg)] text-sm font-semibold cursor-pointer"
            >
              Done
            </button>
            <label
              className={`min-h-[44px] px-5 rounded-full text-sm font-semibold inline-flex items-center gap-2 ${
                dpdpConsentChecked
                  ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] cursor-pointer'
                  : 'border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-bg)] text-[color:var(--wed-muted-ink)] opacity-60 cursor-not-allowed'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>
                {uploading === 'id_doc'
                  ? 'Uploading Masked ID…'
                  : activeIdMember?.hasIdDoc
                  ? 'Replace & Mask ID'
                  : 'Select & Mask Check-In ID'}
              </span>
              <input
                type="file"
                disabled={!dpdpConsentChecked || uploading === 'id_doc'}
                accept="image/*,application/pdf"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) {
                    setReopenIdAfterMask(true);
                    setActiveSheet(null);
                    setPendingMaskFile(f);
                  }
                }}
              />
            </label>
          </div>
        }
      >
        <div className="space-y-4">
          {members.length > 1 && (
            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)] block">
                Select Family Member
              </span>
              <div className="flex flex-wrap gap-2">
                {members.map((m) => {
                  const mId = String(m._id);
                  const active = activeIdMemberId === mId;
                  return (
                    <button
                      key={mId}
                      type="button"
                      onClick={() => {
                        setSelectedDocMemberId(mId);
                        setConfirmDeleteIdMemberId(null);
                      }}
                      className={`min-h-[44px] px-3.5 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 border cursor-pointer ${
                        active
                          ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] border-transparent'
                          : 'bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/30'
                      }`}
                    >
                      {m.hasIdDoc && <Check className="w-3.5 h-3.5" />}
                      <span>{m.fullName}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeIdMember?.hasIdDoc && (
            <div className="rounded-2xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-[color:var(--wed-ink)]">
                    {activeIdMember.fullName} · {activeIdDocLabel}
                  </p>
                  {activeIdMember.idDocUploadedAt && (
                    <p className="text-xs text-[color:var(--wed-muted-ink)] weds-tabular">
                      Uploaded {formatVenueTime(activeIdMember.idDocUploadedAt, venueTimezone)} (Venue Time)
                    </p>
                  )}
                </div>
                <span className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold bg-[color:var(--wed-badge-ok-bg)] text-[color:var(--wed-badge-ok-ink)]">
                  <Check className="w-3.5 h-3.5" />
                  <span>ID Saved</span>
                </span>
              </div>

              {confirmDeleteIdMemberId === activeIdMemberId ? (
                <div className="rounded-xl bg-[color:var(--wed-badge-danger-bg)] border border-[color:var(--wed-badge-danger-ink)]/30 p-3 space-y-2.5">
                  <p className="text-xs sm:text-sm text-[color:var(--wed-badge-danger-ink)] leading-snug">
                    Deleting erases your ID immediately. You can simply show a physical ID at hotel reception.
                  </p>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={deletingIdMemberId === activeIdMemberId}
                      onClick={() => handleDeleteMemberId(activeIdMemberId)}
                      className="min-h-[44px] px-4 rounded-full bg-red-700 text-white text-sm font-semibold cursor-pointer"
                    >
                      {deletingIdMemberId === activeIdMemberId ? 'Deleting…' : 'Delete Permanently'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteIdMemberId(null)}
                      className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/40 bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] text-sm font-semibold cursor-pointer"
                    >
                      Keep
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteIdMemberId(activeIdMemberId)}
                  className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-badge-danger-ink)]/40 bg-[color:var(--wed-badge-danger-bg)] text-[color:var(--wed-badge-danger-ink)] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete My ID Now</span>
                </button>
              )}
            </div>
          )}

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
              ID Document Type
            </span>
            <select
              value={idDocType}
              onChange={(e) => setIdDocType(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/35 text-base text-[color:var(--wed-ink)]"
            >
              {ID_DOC_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-start gap-3 rounded-2xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25 p-3.5 cursor-pointer text-sm text-[color:var(--wed-ink)] leading-snug">
            <input
              type="checkbox"
              checked={dpdpConsentChecked}
              onChange={(e) => setDpdpConsentChecked(e.target.checked)}
              className="mt-0.5 w-5 h-5 shrink-0 accent-[color:var(--wed-primary)]"
            />
            <span>
              I consent to share this masked ID solely for statutory hotel check-in. It auto-purges after the wedding and I can erase it anytime.
            </span>
          </label>

          {uploadNotice && (
            <p className="text-sm rounded-xl px-3.5 py-2.5 bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/35">
              {uploadNotice}
            </p>
          )}
        </div>
      </GuestBottomSheet>

      {/* SHEET 4: Dining & Comfort Preferences */}
      <GuestBottomSheet
        open={activeSheet === 'dining'}
        onClose={() => {
          setPrefsDirty(false);
          setActiveSheet(null);
        }}
        title="Dining & Comfort Preferences"
        subtitle="Update dietary needs, pre-sunset meals, and hospitality questions."
        hasUnsavedChanges={prefsDirty}
        footer={
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                setPrefsDirty(false);
                setActiveSheet(null);
              }}
              className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/40 bg-[color:var(--wed-bg)] text-sm font-semibold cursor-pointer"
            >
              Close
            </button>
            <button
              type="submit"
              form="guest-dining-form"
              disabled={savingPrefs}
              className="flex-1 sm:flex-none min-h-[44px] px-6 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {savingPrefs ? 'Saving…' : 'Save Preferences'}
            </button>
          </div>
        }
      >
        <form id="guest-dining-form" onSubmit={handleSaveHospitalityPreferences} className="space-y-4">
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
                className="rounded-2xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25 p-4 space-y-3"
              >
                <p className="text-base font-semibold text-[color:var(--wed-ink)] whitespace-normal break-words">
                  {m.fullName}
                </p>

                {enabledDietaryOptions.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                      Meal Preference
                    </p>
                    <div className="flex flex-wrap gap-2">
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
                            className={`min-h-[44px] px-4 rounded-full text-sm font-semibold border cursor-pointer transition-colors ${
                              selected
                                ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] border-transparent'
                                : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/30'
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
                          className={`min-h-[44px] px-4 rounded-full text-sm font-semibold border cursor-pointer transition-colors ${
                            hasChauvihar
                              ? 'bg-amber-700 text-white border-transparent'
                              : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] border-amber-500/35'
                          }`}
                        >
                          Jain Chauvihar (Pre-Sunset)
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {showBarPreferences && beverageOptions.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                      Beverage Preference
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {beverageOptions.map((bev) => {
                        const selected = draft.beverageChoice === bev;
                        return (
                          <button
                            key={bev}
                            type="button"
                            onClick={() => setMemberBeverage(mId, bev)}
                            className={`min-h-[44px] px-4 rounded-full text-sm font-semibold border cursor-pointer ${
                              selected
                                ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] border-transparent'
                                : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/30'
                            }`}
                          >
                            {bev}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {configuredQuestions.length > 0 && (
                  <div className="space-y-2.5 pt-1">
                    {configuredQuestions.map((q: any) => {
                      const val = draft.rsvpAnswers?.[q.key];
                      if (q.type === 'toggle' || q.type === 'boolean') {
                        const boolVal = Boolean(val);
                        return (
                          <button
                            key={q.key}
                            type="button"
                            onClick={() => setMemberAnswer(mId, q.key, !boolVal)}
                            className={`w-full min-h-[44px] px-4 py-2 rounded-xl border text-left text-sm font-semibold flex items-center justify-between gap-2 cursor-pointer ${
                              boolVal
                                ? 'bg-[color:var(--wed-primary)]/12 border-[color:var(--wed-primary)] text-[color:var(--wed-primary)]'
                                : 'bg-[color:var(--wed-bg)] border-[color:var(--wed-accent)]/25 text-[color:var(--wed-ink)]'
                            }`}
                          >
                            <span>{q.label}</span>
                            <span>{boolVal ? 'Yes' : 'No'}</span>
                          </button>
                        );
                      }
                      if (
                        (q.type === 'select' || q.type === 'single_choice') &&
                        Array.isArray(q.options) &&
                        q.options.length > 0
                      ) {
                        return (
                          <div key={q.key} className="space-y-1.5">
                            <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                              {q.label}
                            </span>
                            <div className="flex flex-wrap gap-2">
                              {q.options.map((opt: string) => (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => setMemberAnswer(mId, q.key, val === opt ? '' : opt)}
                                  className={`min-h-[44px] px-4 rounded-full text-sm font-semibold border cursor-pointer ${
                                    val === opt
                                      ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] border-transparent'
                                      : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/30'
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
                        <label key={q.key} className="block space-y-1">
                          <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                            {q.label}
                          </span>
                          <input
                            type="text"
                            value={typeof val === 'string' ? val : ''}
                            onChange={(e) => setMemberAnswer(mId, q.key, e.target.value)}
                            placeholder="Optional note..."
                            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 text-base"
                          />
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {prefNotice && (
            <p className="text-sm font-medium text-[color:var(--wed-primary)] px-1">{prefNotice}</p>
          )}
        </form>
      </GuestBottomSheet>

      {/* SHEET 5: Family Access, Phone Claim Status & Moments Code */}
      <GuestBottomSheet
        open={activeSheet === 'family'}
        onClose={() => {
          setConfirmUnlinkMemberId(null);
          setActiveSheet(null);
        }}
        title="Family Phones & Invite Link"
        subtitle={`${members.length} of ${invitedSeatCap} invited seat${invitedSeatCap === 1 ? '' : 's'} registered`}
      >
        <div className="space-y-4">
          {familyShareUrl && !familyLinkLocked && inviteScope !== 'individual' && (
            <div className="rounded-2xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 p-4 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[color:var(--wed-primary)]">
                Single-Link Family Join
              </p>
              <p className="text-sm text-[color:var(--wed-muted-ink)]">
                Forward this link so spouses or elders can sign in on their own phone without typing a code.
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={async () => {
                    await copyTextSafe(familyShareUrl);
                    setCopiedLink(true);
                    setTimeout(() => setCopiedLink(false), 2000);
                  }}
                  className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/45 bg-[color:var(--wed-bg)] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedLink ? 'Copied Link' : 'Copy Family Link'}</span>
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `Tap our family invitation for ${data?.wedding?.title || coupleLabel} and sign in with your own phone number: ${familyShareUrl}`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="min-h-[44px] px-4 rounded-full bg-[#25D366] text-[#052e16] text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Forward on WhatsApp</span>
                </a>
                {canShareFamilyCode && (
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/45 bg-[color:var(--wed-bg)] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer weds-tabular"
                  >
                    {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <KeyRound className="w-4 h-4" />}
                    <span>{copied ? t('cta_copied') : `Code: ${familyInviteCode}`}</span>
                  </button>
                )}
              </div>
              {shareWhatsAppHref !== '#' && canShareFamilyCode && (
                <a
                  href={shareWhatsAppHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block text-xs font-semibold text-[color:var(--wed-primary)] underline"
                >
                  Share Family Code via WhatsApp
                </a>
              )}
            </div>
          )}

          {isPrimarySession && inviteScope !== 'individual' && (
            <div className="rounded-2xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25 p-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[color:var(--wed-muted-ink)] flex-1">
                {familyLinkLocked
                  ? 'Family link is locked — no new phones can join via the shared URL.'
                  : 'Primary guest control: lock your family link once everyone joins.'}
              </p>
              <button
                type="button"
                disabled={togglingLinkLock}
                onClick={handleToggleFamilyLinkLock}
                className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/40 bg-[color:var(--wed-bg)] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {familyLinkLocked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                <span>
                  {togglingLinkLock
                    ? 'Updating…'
                    : familyLinkLocked
                    ? 'Unlock Family Link'
                    : 'Lock Family Link'}
                </span>
              </button>
            </div>
          )}

          {/* Per-Member Phone Claim Status */}
          <div className="space-y-2.5">
            {members.map((m) => {
              const mId = String(m._id);
              return (
                <div
                  key={mId}
                  className="rounded-2xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25 p-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-base font-semibold text-[color:var(--wed-ink)] whitespace-normal break-words">
                      {m.fullName}
                    </p>
                    <p className="text-xs text-[color:var(--wed-muted-ink)]">
                      {m.isPrimary
                        ? 'Primary Invitee'
                        : m.hasPhone
                        ? `Phone Linked (${m.phoneMasked || 'Verified'})`
                        : 'Unclaimed Slot — Managed from your phone'}
                    </p>
                  </div>
                  {isPrimarySession && !m.isPrimary && m.hasPhone && (
                    confirmUnlinkMemberId === mId ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={unlinkingMemberId === mId}
                          onClick={() => handleUnlinkMemberPhone(mId)}
                          className="min-h-[44px] px-3.5 rounded-full bg-red-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          {unlinkingMemberId === mId ? 'Unlinking…' : 'Confirm Unlink'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmUnlinkMemberId(null)}
                          className="min-h-[44px] px-3 rounded-full border border-[color:var(--wed-accent)]/35 text-xs font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmUnlinkMemberId(mId)}
                        className="min-h-[44px] px-3.5 rounded-full border border-[color:var(--wed-accent)]/35 text-xs font-semibold text-[color:var(--wed-muted-ink)] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Link2Off className="w-3.5 h-3.5" />
                        <span>Unlink Phone</span>
                      </button>
                    )
                  )}
                </div>
              );
            })}
          </div>

          {!canShareFamilyCode && hostSupportWhatsAppHref && (
            <a
              href={hostSupportWhatsAppHref}
              target="_blank"
              rel="noreferrer"
              className="w-full min-h-[44px] px-4 rounded-full border border-[color:var(--wed-primary)]/40 bg-[color:var(--wed-surface)] text-sm font-semibold text-[color:var(--wed-primary)] inline-flex items-center justify-center gap-2"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Need a guest list change? Message Host</span>
            </a>
          )}

          {allowMomentsViewerSharing && momentsViewerCode && (
            <div className="rounded-2xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[color:var(--wed-primary)] inline-flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5" />
                    <span>Moments Viewer Pass (0 Seats)</span>
                  </p>
                  <p className="text-xs text-[color:var(--wed-muted-ink)] mt-0.5">
                    Share for extended friends &amp; blessings from afar.
                  </p>
                </div>
                <span className="rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 px-3 py-1.5 text-sm font-bold tracking-wider text-[color:var(--wed-primary)] weds-tabular">
                  {momentsViewerCode}
                </span>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleCopyMomentsCode}
                  className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/40 bg-[color:var(--wed-bg)] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedMoments ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedMoments ? 'Copied' : 'Copy Code'}</span>
                </button>
                <a
                  href={shareMomentsWhatsAppHref}
                  target="_blank"
                  rel="noreferrer"
                  className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-primary)]/35 bg-[color:var(--wed-bg)] text-sm font-semibold text-[color:var(--wed-primary)] inline-flex items-center gap-1.5"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Share Moments Pass</span>
                </a>
              </div>
            </div>
          )}

          {prefNotice && (
            <p className="text-sm font-medium text-[color:var(--wed-primary)]">{prefNotice}</p>
          )}
        </div>
      </GuestBottomSheet>

      {/* Isolated Client-Side ID Blackout Modal (Never stacked atop GuestBottomSheet) */}
      {pendingMaskFile && (
        <GuestIdMaskingModal
          file={pendingMaskFile}
          memberName={activeIdMember?.fullName || household?.householdName || 'Guest'}
          documentTypeLabel={activeIdDocLabel}
          onCancel={() => {
            setPendingMaskFile(null);
            if (reopenIdAfterMask) {
              setReopenIdAfterMask(false);
              setActiveSheet('id');
            }
          }}
          onConfirmMasked={(maskedFile) => {
            setPendingMaskFile(null);
            if (reopenIdAfterMask) {
              setReopenIdAfterMask(false);
              setActiveSheet('id');
            }
            handlePresignedUpload('id_doc', maskedFile);
          }}
        />
      )}
    </GuestBottomNavShell>
  );
}
