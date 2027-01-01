'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  ScanText,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { GuestBottomSheet } from './GuestBottomSheet';
import { GuestIdMaskingModal } from './GuestIdMaskingModal';
import { useWeddingLocale } from '../WeddingLocaleProvider';
import { LocalePillSwitcher } from '../LocalePillSwitcher';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingHref, buildWeddingPlannerHref } from '@/weds/lib/routing';
import { purgeAllWeddingClientCaches } from '@/weds/lib/offlineVault';
import {
  resolveFrontendRsvpFieldPolicy,
  type FrontendGuestRsvpSectionKey,
} from '@/weds/lib/rsvpFieldPolicy';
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

function formatDatetimeLocalInTimeZone(iso?: string | Date | null, timeZone = 'Asia/Kolkata'): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(dt);
    const map = new Map(parts.map((p) => [p.type, p.value]));
    const hh = map.get('hour') === '24' ? '00' : map.get('hour') || '00';
    return `${map.get('year')}-${map.get('month')}-${map.get('day')}T${hh}:${map.get('minute')}`;
  } catch {
    return new Date(dt.getTime() - dt.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }
}

function venueLocalDatetimeToIso(localValue: string, timeZone = 'Asia/Kolkata'): string | undefined {
  if (!localValue || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(localValue)) return undefined;
  const [datePart, timePart] = localValue.split('T');
  const [y, mo, d] = datePart.split('-').map(Number);
  const [h, mi] = timePart.split(':').map(Number);
  const utcGuess = Date.UTC(y, mo - 1, d, h, mi);
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const parts = fmt.formatToParts(new Date(utcGuess));
    const map = new Map(parts.map((p) => [p.type, p.value]));
    const tzAsUtc = Date.UTC(
      Number(map.get('year')),
      Number(map.get('month')) - 1,
      Number(map.get('day')),
      map.get('hour') === '24' ? 0 : Number(map.get('hour')),
      Number(map.get('minute')),
      Number(map.get('second'))
    );
    const offsetMs = tzAsUtc - utcGuess;
    return new Date(utcGuess - offsetMs).toISOString();
  } catch {
    return new Date(localValue).toISOString();
  }
}

const DEFAULT_MEAL_TAGS = ['Vegetarian', 'Non-Vegetarian'];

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
  const { t, largeText, toggleLargeText } = useWeddingLocale();
  const wedding = data?.wedding;
  const household = data?.household;
  const role: string | null = data?.role || null;
  const isReadOnlyPreview = Boolean(data?.isPlannerDemoPreview || role === 'HOST' || role === 'PLANNER');
  const members: any[] = data?.unlockedDetails?.members || [];
  const ticketAttachments: any[] = data?.unlockedDetails?.ticketAttachments || [];
  const publishedRooms: any[] = data?.unlockedDetails?.publishedRooms || [];
  const pickupBatches: any[] = data?.unlockedDetails?.pickupBatches || [];
  const visibleCeremonies: any[] = data?.ceremonyView?.visibleCeremonies || [];
  const venueTz = wedding?.venueTimezone || 'Asia/Kolkata';
  const venueCityLabel = wedding?.venueCity || 'Venue';
  const inviteScope = household?.inviteScope || 'sahparivar';
  const invitedSeatCap = Number(household?.invitedSeatCap ?? household?.maxMembersCap ?? 6);
  const isHardCappedFamily = inviteScope !== 'sahparivar';
  const isSeatLimitReached = isHardCappedFamily && members.length >= invitedSeatCap;
  const policy = useMemo(
    () => resolveFrontendRsvpFieldPolicy(wedding, household, data?.rsvpFieldPolicy),
    [wedding, household, data?.rsvpFieldPolicy]
  );
  const allowPlusOneRequests = policy.allowPlusOneRequests;

  const isLocal = isLocalGuestOrigin(household);
  const showRoomSection = policy.showStayNeeded || publishedRooms.length > 0;
  const showTravelSection = policy.showTravelArrival;
  const showIdProofControls = !isLocal && policy.requireIdProofForOutstation;
  const orderedOuterKeys = useMemo(() => {
    const stayTravelIdx = policy.guestSectionOrder.indexOf('stay_travel');
    const rsvpMinIdx = Math.min(
      ...(['ceremonies', 'meals', 'questions', 'extras', 'gift_helpdesk', 'general'] as const).map(
        (k) => {
          const i = policy.guestSectionOrder.indexOf(k);
          return i === -1 ? 99 : i;
        }
      )
    );
    if (stayTravelIdx !== -1 && stayTravelIdx < rsvpMinIdx) {
      return ['stay', 'travel', 'rsvp'] as const;
    }
    return ['rsvp', 'stay', 'travel'] as const;
  }, [policy.guestSectionOrder]);
  const isDeadlineLocked = Boolean(
    policy.lockRsvpAfterDeadline &&
      policy.rsvpDeadline &&
      !Number.isNaN(new Date(policy.rsvpDeadline).getTime()) &&
      Date.now() > new Date(policy.rsvpDeadline).getTime()
  );

  const hasExplicitDietaryPolicy = Array.isArray(wedding?.rsvpConfig?.dietaryOptions);
  const mealTagOptions: string[] = useMemo(() => {
    if (policy.dietaryOptions.length > 0) {
      return policy.dietaryOptions.map((d) => String(d.label));
    }
    if (hasExplicitDietaryPolicy) {
      return [];
    }
    const raw = wedding?.rsvpConfig?.mealTags;
    if (Array.isArray(raw) && raw.length > 0) {
      return raw.filter((tag: any) => typeof tag === 'string' && tag.trim().length > 0);
    }
    return DEFAULT_MEAL_TAGS;
  }, [policy.dietaryOptions, hasExplicitDietaryPolicy, wedding?.rsvpConfig?.mealTags]);

  // Member RSVP (`attending | maybe | declined`) + Per-Ceremony Selection + Meal + Drink + Sangeet Dance draft
  const [memberDraft, setMemberDraft] = useState<
    Record<string, { status: 'attending' | 'pending' | 'declined'; mealTag: string; beverageChoice: string; ceremonyIds: string[] }>
  >({});
  const [danceOptIn, setDanceOptIn] = useState(false);
  const [sectionNotes, setSectionNotes] = useState<{
    meals: string;
    drinks: string;
    rooms: string;
    travel: string;
    general: string;
  }>(() => ({
    meals: String(household?.sectionNotes?.meals ?? household?.importantNotes ?? ''),
    drinks: String(household?.sectionNotes?.drinks ?? ''),
    rooms: String(household?.sectionNotes?.rooms ?? ''),
    travel: String(household?.sectionNotes?.travel ?? ''),
    general: String(household?.sectionNotes?.general ?? ''),
  }));
  const [savingRoomNote, setSavingRoomNote] = useState(false);
  const [songRequestText, setSongRequestText] = useState<string>(() =>
    String(household?.songRequest || '')
  );
  const [wheelchairReq, setWheelchairReq] = useState<boolean>(() =>
    Boolean(household?.wheelchairNeeded)
  );
  const [cribReq, setCribReq] = useState<boolean>(() => Boolean(household?.cribNeeded));
  const [savingRsvp, setSavingRsvp] = useState(false);

  // Request +1 extra seat inline state
  const [plusOneOpen, setPlusOneOpen] = useState(false);
  const [plusOneName, setPlusOneName] = useState('');
  const [plusOneNote, setPlusOneNote] = useState('');
  const [submittingPlusOne, setSubmittingPlusOne] = useState(false);

  // Family Head Member Self-Service state
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [memberFormName, setMemberFormName] = useState('');
  const [memberFormRelation, setMemberFormRelation] = useState('');
  const [memberFormAge, setMemberFormAge] = useState('');
  const [memberFormPhone, setMemberFormPhone] = useState('');
  const [memberFormWa, setMemberFormWa] = useState(false);
  const [savingMember, setSavingMember] = useState(false);

  // Multi-Ticket PDF/Image Uploader state
  const [ticketDirection, setTicketDirection] = useState<'arrival' | 'departure' | 'roundtrip'>('arrival');
  const [ticketAppliesTo, setTicketAppliesTo] = useState<string[]>([]);
  const [uploadingTicket, setUploadingTicket] = useState(false);
  const [deletingTicketId, setDeletingTicketId] = useState<string | null>(null);
  const [scanningTicketKey, setScanningTicketKey] = useState<string | null>(null);
  const [lastUploadedTicketKey, setLastUploadedTicketKey] = useState<{
    storageKey: string;
    fileName: string;
    mimeType: string;
  } | null>(null);
  const [undoingOcrId, setUndoingOcrId] = useState<string | null>(null);
  const aiOcrEnabled = wedding?.aiOcrEnabled !== false;
  const ocrAutoAppliedItems: any[] = data?.unlockedDetails?.ocrAutoAppliedItems || [];

  const allowMaybeRsvp = policy.allowMaybeRsvp;
  const allowDanceOptIn = policy.allowDanceOptIn;

  // ID Proof upload state
  const [dpdpConsent, setDpdpConsent] = useState(true);
  const [pendingMask, setPendingMask] = useState<{ file: File; memberId: string; memberName: string } | null>(null);
  const [uploadingMemberId, setUploadingMemberId] = useState<string | null>(null);
  const [deletingMemberId, setDeletingMemberId] = useState<string | null>(null);

  // Early check-in request state
  const [requestingEarly, setRequestingEarly] = useState(false);

  // Travel state
  const [travelTargetMemberId, setTravelTargetMemberId] = useState('');
  const [applyTravelToAll, setApplyTravelToAll] = useState(false);
  const [arrivalMode, setArrivalMode] = useState<'flight' | 'train' | 'bus' | 'road'>('flight');
  const [arrivalCode, setArrivalCode] = useState('');
  const [arrivalDateTime, setArrivalDateTime] = useState('');
  const [departureMode, setDepartureMode] = useState<'flight' | 'train' | 'bus' | 'road'>('flight');
  const [departureCode, setDepartureCode] = useState('');
  const [departureDateTime, setDepartureDateTime] = useState('');
  const [savingTravel, setSavingTravel] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const wasOpenRef = useRef(false);
  const hasUnsavedChangesRef = useRef(false);
  const travelTargetMemberIdRef = useRef('');
  travelTargetMemberIdRef.current = travelTargetMemberId;

  const initialSnapshotRef = useRef<{
    draftJson: string;
    danceOptIn: boolean;
    sectionNotesJson: string;
    arrivalMode: 'flight' | 'train' | 'bus' | 'road';
    arrivalCode: string;
    arrivalDateTime: string;
    departureMode: 'flight' | 'train' | 'bus' | 'road';
    departureCode: string;
    departureDateTime: string;
  } | null>(null);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      hasUnsavedChangesRef.current = false;
      initialSnapshotRef.current = null;
      return;
    }
    if (wasOpenRef.current && hasUnsavedChangesRef.current) {
      return;
    }
    wasOpenRef.current = true;
    setNotice(null);
    setErrorMsg(null);
    const allRsvpCerIds = visibleCeremonies
      .filter((c) => !c.rsvpOverrides?.skipRsvp)
      .map((c) => String(c._id));
    const allRsvpCerSet = new Set(allRsvpCerIds);
    const nextDraft: Record<
      string,
      { status: 'attending' | 'pending' | 'declined'; mealTag: string; beverageChoice: string; ceremonyIds: string[] }
    > = {};
    for (const m of members) {
      const mId = String(m._id);
      const rsvps = Array.isArray(m.ceremonyRsvps) ? m.ceremonyRsvps : [];
      const evalRsvps =
        allRsvpCerSet.size > 0
          ? rsvps.filter((r: any) => allRsvpCerSet.has(String(r.ceremonyId)))
          : rsvps;
      const hasExplicitDecline =
        evalRsvps.length > 0 && evalRsvps.every((r: any) => r.status === 'declined');
      const hasExplicitAttending = evalRsvps.some(
        (r: any) => r.status === 'attending' || r.status === 'confirmed'
      );
      const status: 'attending' | 'pending' | 'declined' =
        hasExplicitDecline || household?.rsvpStatus === 'declined'
          ? 'declined'
          : hasExplicitAttending || household?.rsvpStatus === 'confirmed' || household?.rsvpStatus === 'partial'
            ? 'attending'
            : 'pending';
      const attendingIds = rsvps
        .filter((r: any) => r.status === 'attending' || r.status === 'confirmed')
        .map((r: any) => String(r.ceremonyId))
        .filter((id: string) => allRsvpCerIds.includes(id));
      const ceremonyIds =
        status === 'declined'
          ? []
          : attendingIds.length > 0
            ? attendingIds
            : allRsvpCerIds;
      const firstTag =
        Array.isArray(m.dietaryTags) && m.dietaryTags.length > 0
          ? String(m.dietaryTags[0])
          : '';
      const existingBeverage = String(m.beverageChoice || '');
      nextDraft[mId] = { status, mealTag: firstTag, beverageChoice: existingBeverage, ceremonyIds };
    }
    setMemberDraft(nextDraft);
    setDanceOptIn(Boolean(household?.sangeetPerformanceOptIn));
    const nextSectionNotes = {
      meals: String(household?.sectionNotes?.meals ?? household?.importantNotes ?? ''),
      drinks: String(household?.sectionNotes?.drinks ?? ''),
      rooms: String(household?.sectionNotes?.rooms ?? ''),
      travel: String(household?.sectionNotes?.travel ?? ''),
      general: String(household?.sectionNotes?.general ?? ''),
    };
    setSectionNotes(nextSectionNotes);

    const currentTargetId = travelTargetMemberIdRef.current;
    const validTargetId =
      currentTargetId && members.some((m) => String(m._id) === currentTargetId)
        ? currentTargetId
        : String(members[0]?._id || '');
    setTravelTargetMemberId(validTargetId);
    const primaryMember = members.find((m) => String(m._id) === validTargetId) || members[0];
    const arrival = (primaryMember?.travelLegs || []).find((l: any) => l.direction !== 'departure');
    const departure = (primaryMember?.travelLegs || []).find((l: any) => l.direction === 'departure');
    const nextArrivalMode: 'flight' | 'train' | 'bus' | 'road' = arrival?.mode || 'flight';
    const nextArrivalCode = arrival?.carrierCode || '';
    const nextArrivalDateTime = formatDatetimeLocalInTimeZone(arrival?.arrivalTime, venueTz);
    const nextDepartureMode: 'flight' | 'train' | 'bus' | 'road' = departure?.mode || nextArrivalMode;
    const nextDepartureCode = departure?.carrierCode || '';
    const nextDepartureDateTime = formatDatetimeLocalInTimeZone(departure?.departureTime, venueTz);
    setArrivalMode(nextArrivalMode);
    setArrivalCode(nextArrivalCode);
    setArrivalDateTime(nextArrivalDateTime);
    setDepartureMode(nextDepartureMode);
    setDepartureCode(nextDepartureCode);
    setDepartureDateTime(nextDepartureDateTime);
    setTicketAppliesTo(members.map((m) => String(m._id)));
    initialSnapshotRef.current = {
      draftJson: JSON.stringify(nextDraft),
      danceOptIn: Boolean(household?.sangeetPerformanceOptIn),
      sectionNotesJson: JSON.stringify(nextSectionNotes),
      arrivalMode: nextArrivalMode,
      arrivalCode: nextArrivalCode,
      arrivalDateTime: nextArrivalDateTime,
      departureMode: nextDepartureMode,
      departureCode: nextDepartureCode,
      departureDateTime: nextDepartureDateTime,
    };
  }, [open, members, household?.rsvpStatus, household?.sangeetPerformanceOptIn, household?.sectionNotes, household?.importantNotes, mealTagOptions, venueTz]);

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
      const skipRsvpCeremonyIds = visibleCeremonies
        .filter((c) => Boolean(c.rsvpOverrides?.skipRsvp))
        .map((c) => String(c._id));
      const statuses = members.map((m) => memberDraft[String(m._id)]?.status || 'pending');
      const anyAttending = statuses.some((s) => s === 'attending');
      const anyPending = statuses.some((s) => s === 'pending');
      const mode: 'attending' | 'declined' = anyAttending || anyPending ? 'attending' : 'declined';

      const rsvpNoteKeys = ['meals', 'drinks', 'general'] as const;
      if (mode !== 'declined') {
        for (const nk of rsvpNoteKeys) {
          const cfg = policy.sectionNotes?.[nk];
          if (cfg?.enabled && cfg.required && !sectionNotes[nk].trim()) {
            setErrorMsg(`Please complete required note: ${cfg.label}`);
            setSavingRsvp(false);
            return;
          }
        }
      }
      const notesPayload: Record<string, string> = {};
      for (const nk of ['meals', 'drinks', 'rooms', 'travel', 'general'] as const) {
        if (policy.sectionNotes?.[nk]?.enabled) {
          notesPayload[nk] = sectionNotes[nk].trim();
        }
      }

      await weddingApiFetch(`/guest/portal/${encodeURIComponent(slug)}/me/rsvp`, {
        method: 'POST',
        body: JSON.stringify({
          mode: anyAttending ? 'attending' : anyPending ? 'preserve' : 'declined',
          sangeetPerformanceOptIn: allowDanceOptIn ? danceOptIn : undefined,
          ...(policy.sectionNotes?.meals?.enabled ? { importantNotes: sectionNotes.meals.trim() } : {}),
          ...(Object.keys(notesPayload).length > 0 ? { sectionNotes: notesPayload } : {}),
          ...(policy.songRequestEnabled ? { songRequest: songRequestText.trim() } : {}),
          ...(policy.wheelchairToggleEnabled ? { wheelchairNeeded: wheelchairReq } : {}),
          ...(policy.cribToggleEnabled ? { cribNeeded: cribReq } : {}),
          memberUpdates: members.map((m) => {
            const mId = String(m._id);
            const draft = memberDraft[mId] || {
              status: 'pending',
              mealTag: '',
              beverageChoice: '',
              ceremonyIds: rsvpCeremonyIds,
            };
            const chosenCerIds = draft.ceremonyIds.length > 0 ? draft.ceremonyIds : rsvpCeremonyIds;
            const attendingIds =
              draft.status === 'attending'
                ? Array.from(new Set([...chosenCerIds, ...skipRsvpCeremonyIds]))
                : [];
            const maybeIds =
              draft.status === 'pending'
                ? Array.from(new Set([...chosenCerIds, ...skipRsvpCeremonyIds]))
                : draft.status === 'declined' && skipRsvpCeremonyIds.length > 0
                ? skipRsvpCeremonyIds
                : [];
            return {
              memberId: mId,
              attendingCeremonyIds: attendingIds,
              maybeCeremonyIds: maybeIds,
              dietaryTags: draft.status !== 'declined' && draft.mealTag ? [draft.mealTag] : [],
              ...(draft.status !== 'declined' && policy.beverageConfig?.enabled && draft.beverageChoice
                ? { beverageChoice: draft.beverageChoice }
                : { beverageChoice: '' }),
            };
          }),
        }),
      });
      setNotice(
        mode === 'declined'
          ? 'Family RSVP saved as Declined.'
          : 'Family RSVP & meal preferences saved.'
      );
      hasUnsavedChangesRef.current = false;
      initialSnapshotRef.current = null;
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
          mode: 'preserve',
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

  const handleSaveRoomNote = async () => {
    const roomsCfg = policy.sectionNotes?.rooms;
    if (!roomsCfg?.enabled) return;
    if (roomsCfg.required && !sectionNotes.rooms.trim()) {
      setErrorMsg(`Please complete required note: ${roomsCfg.label}`);
      return;
    }
    setSavingRoomNote(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const notesPayload: Record<string, string> = { rooms: sectionNotes.rooms.trim() };
      for (const nk of ['meals', 'drinks', 'travel', 'general'] as const) {
        if (policy.sectionNotes?.[nk]?.enabled && sectionNotes[nk].trim()) {
          notesPayload[nk] = sectionNotes[nk].trim();
        }
      }
      await weddingApiFetch(`/guest/portal/${encodeURIComponent(slug)}/me/rsvp`, {
        method: 'POST',
        body: JSON.stringify({
          mode: 'preserve',
          sectionNotes: notesPayload,
        }),
      });
      setNotice('Room & stay note saved for the hospitality desk.');
      hasUnsavedChangesRef.current = false;
      initialSnapshotRef.current = null;
      await reload();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to save room note.');
    } finally {
      setSavingRoomNote(false);
    }
  };

  const handleSaveTravel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!members.length) return;
    const travelCfg = policy.sectionNotes?.travel;
    if (travelCfg?.enabled && travelCfg.required && !sectionNotes.travel.trim()) {
      setErrorMsg(`Please complete required note: ${travelCfg.label}`);
      return;
    }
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
          arrivalTime: arrivalDateTime ? venueLocalDatetimeToIso(arrivalDateTime, venueTz) : undefined,
        });
      }
      if (departureCode.trim() || departureDateTime) {
        const depIso = departureDateTime ? venueLocalDatetimeToIso(departureDateTime, venueTz) : undefined;
        legs.push({
          direction: 'departure',
          mode: departureMode,
          carrierCode: departureCode.trim() || undefined,
          departureTime: depIso,
        });
      }
      const targetMemberId =
        travelTargetMemberId && members.some((m) => String(m._id) === travelTargetMemberId)
          ? travelTargetMemberId
          : String(members[0]._id);
      const shouldSetNeedsPickup =
        legs.length > 0 && (!household?.needsPickup || household.needsPickup === 'unknown');
      const travelNotesPayload: Record<string, string> = {};
      if (travelCfg?.enabled) {
        travelNotesPayload.travel = sectionNotes.travel.trim();
      }
      for (const nk of ['meals', 'drinks', 'rooms', 'general'] as const) {
        if (policy.sectionNotes?.[nk]?.enabled && sectionNotes[nk].trim()) {
          travelNotesPayload[nk] = sectionNotes[nk].trim();
        }
      }
      await weddingApiFetch(`/guest/portal/${encodeURIComponent(slug)}/me/rsvp`, {
        method: 'POST',
        body: JSON.stringify({
          mode: 'preserve',
          ...(shouldSetNeedsPickup ? { needsPickup: 'yes' } : {}),
          ...(Object.keys(travelNotesPayload).length > 0 ? { sectionNotes: travelNotesPayload } : {}),
          applyFirstTravelToAllMembers: applyTravelToAll,
          memberUpdates: [
            {
              memberId: targetMemberId,
              travelLegs: legs,
            },
          ],
        }),
      });
      setNotice(`Travel details saved in ${venueCityLabel} Local Time (${venueTz}).`);
      hasUnsavedChangesRef.current = false;
      initialSnapshotRef.current = null;
      await reload();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to save travel details.');
    } finally {
      setSavingTravel(false);
    }
  };

  const handleSaveFamilyMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberFormName.trim()) return;
    setSavingMember(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const payload = {
        fullName: memberFormName.trim(),
        relationLabel: memberFormRelation.trim() || undefined,
        age: memberFormAge.trim() ? Number(memberFormAge) : undefined,
        phoneE164: memberFormPhone.trim() || undefined,
        whatsappRecipient: Boolean(memberFormPhone.trim() && memberFormWa),
      };
      if (editingMemberId) {
        await weddingApiFetch(
          `/guest/portal/${encodeURIComponent(slug)}/me/members/${encodeURIComponent(editingMemberId)}`,
          { method: 'PATCH', body: JSON.stringify(payload) }
        );
        setNotice('Family member updated.');
      } else {
        await weddingApiFetch(`/guest/portal/${encodeURIComponent(slug)}/me/members`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setNotice('Family member added.');
      }
      setAddMemberOpen(false);
      setEditingMemberId(null);
      setMemberFormName('');
      setMemberFormRelation('');
      setMemberFormAge('');
      setMemberFormPhone('');
      setMemberFormWa(false);
      await reload();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to save family member.');
    } finally {
      setSavingMember(false);
    }
  };

  const handleRemoveFamilyMember = async (memberId: string, name: string) => {
    setDeletingMemberId(memberId);
    setNotice(null);
    setErrorMsg(null);
    try {
      await weddingApiFetch(
        `/guest/portal/${encodeURIComponent(slug)}/me/members/${encodeURIComponent(memberId)}`,
        { method: 'DELETE' }
      );
      setNotice(`Removed ${name} from your family pass.`);
      await reload();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to remove family member.');
    } finally {
      setDeletingMemberId(null);
    }
  };

  const handleUploadTicketFile = async (file: File) => {
    setUploadingTicket(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const signRes = await weddingApiFetch<{ uploadUrl: string; storageKey: string }>(
        `/guest/portal/${encodeURIComponent(slug)}/me/upload-url`,
        {
          method: 'POST',
          body: JSON.stringify({
            category: 'travel_ticket',
            fileName: file.name,
            mimeType: file.type || 'application/pdf',
            fileSizeBytes: file.size,
          }),
        }
      );
      const putRes = await fetch(signRes.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'application/pdf' },
        body: file,
      });
      if (!putRes.ok) throw new Error('Could not upload ticket file.');

      await weddingApiFetch(`/guest/portal/${encodeURIComponent(slug)}/me/tickets`, {
        method: 'POST',
        body: JSON.stringify({
          storageKey: signRes.storageKey,
          fileName: file.name,
          mimeType: file.type || 'application/pdf',
          direction: ticketDirection,
          appliesToMemberIds: ticketAppliesTo.length > 0 ? ticketAppliesTo : members.map((m) => String(m._id)),
        }),
      });
      setLastUploadedTicketKey({
        storageKey: signRes.storageKey,
        fileName: file.name,
        mimeType: file.type || 'application/pdf',
      });
      setNotice(`Uploaded "${file.name}" for your travel desk.`);
      await reload();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to upload travel ticket.');
    } finally {
      setUploadingTicket(false);
    }
  };

  const handleScanTicketForAutoFill = async (payload: {
    storageKey?: string;
    ticketId?: string;
    fileName?: string;
    mimeType?: string;
  }) => {
    const key = payload.storageKey || payload.ticketId || 'scan';
    setScanningTicketKey(key);
    setNotice(null);
    setErrorMsg(null);
    try {
      const res = await weddingApiFetch<{
        detected: boolean;
        ticket?: {
          mode?: 'flight' | 'train' | 'bus' | 'road';
          direction?: 'arrival' | 'departure' | 'roundtrip';
          carrierCode?: string;
          arrivalAtUtc?: string | null;
          departureAtUtc?: string | null;
          matchedMemberIds?: string[];
        };
        tickets?: Array<{
          mode?: 'flight' | 'train' | 'bus' | 'road';
          direction?: 'arrival' | 'departure' | 'roundtrip';
          carrierCode?: string;
          arrivalAtUtc?: string | null;
          departureAtUtc?: string | null;
          matchedMemberIds?: string[];
        }>;
      }>(`/guest/portal/${encodeURIComponent(slug)}/me/tickets/ocr-preview`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const list = Array.isArray(res?.tickets) && res.tickets.length > 0 ? res.tickets : res?.ticket ? [res.ticket] : [];
      if (!res?.detected || list.length === 0) {
        setNotice(t('msg_ticket_no_match'));
        return;
      }
      const arrTk = list.find((x) => x.direction !== 'departure') || list[0];
      const depTk = list.find((x) => x.direction === 'departure');
      if (arrTk?.mode) setArrivalMode(arrTk.mode);
      if (arrTk && arrTk.direction !== 'departure') {
        if (arrTk.carrierCode) setArrivalCode(arrTk.carrierCode);
        if (arrTk.arrivalAtUtc) setArrivalDateTime(formatDatetimeLocalInTimeZone(arrTk.arrivalAtUtc, venueTz));
        if (!depTk && arrTk.departureAtUtc) {
          setDepartureDateTime(formatDatetimeLocalInTimeZone(arrTk.departureAtUtc, venueTz));
        }
      }
      if (depTk) {
        if (depTk.mode) setDepartureMode(depTk.mode);
        if (depTk.carrierCode) setDepartureCode(depTk.carrierCode);
        if (depTk.departureAtUtc) setDepartureDateTime(formatDatetimeLocalInTimeZone(depTk.departureAtUtc, venueTz));
      }
      const matched = arrTk?.matchedMemberIds?.length ? arrTk.matchedMemberIds : depTk?.matchedMemberIds;
      if (Array.isArray(matched) && matched.length > 0) {
        setTicketAppliesTo(matched);
        setTravelTargetMemberId(matched[0]);
      }
      hasUnsavedChangesRef.current = true;
      setNotice(t('msg_ticket_autofilled'));
      document.getElementById('guest-info-section-travel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err: any) {
      setErrorMsg(err?.message || t('msg_ticket_no_match'));
    } finally {
      setScanningTicketKey(null);
    }
  };

  const handleUndoAutoFilledOcr = async (itemId: string) => {
    setUndoingOcrId(itemId);
    setNotice(null);
    setErrorMsg(null);
    try {
      await weddingApiFetch(
        `/guest/portal/${encodeURIComponent(slug)}/me/ocr/${encodeURIComponent(itemId)}/undo`,
        { method: 'POST' }
      );
      setNotice(t('msg_ocr_undone'));
      await reload();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to undo auto-filled travel details.');
    } finally {
      setUndoingOcrId(null);
    }
  };

  const handleDeleteTicket = async (ticketId: string) => {
    setDeletingTicketId(ticketId);
    setNotice(null);
    setErrorMsg(null);
    try {
      await weddingApiFetch(
        `/guest/portal/${encodeURIComponent(slug)}/me/tickets/${encodeURIComponent(ticketId)}`,
        { method: 'DELETE' }
      );
      setNotice('Travel ticket removed.');
      await reload();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to remove ticket.');
    } finally {
      setDeletingTicketId(null);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await weddingApiFetch(`/${encodeURIComponent(slug)}/session/logout`, {
        method: 'POST',
        body: JSON.stringify({ clearPlanner: false }),
      }).catch(() => { });
      await purgeAllWeddingClientCaches(weddingId).catch(() => { });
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

  const hasUnsavedChanges = useMemo(() => {
    if (isReadOnlyPreview) return false;
    if (addMemberOpen && (Boolean(memberFormName.trim()) || Boolean(editingMemberId))) return true;
    if (plusOneOpen && Boolean(plusOneName.trim())) return true;
    const snap = initialSnapshotRef.current;
    if (!snap) return false;
    return (
      JSON.stringify(memberDraft) !== snap.draftJson ||
      danceOptIn !== snap.danceOptIn ||
      JSON.stringify(sectionNotes) !== snap.sectionNotesJson ||
      arrivalMode !== snap.arrivalMode ||
      arrivalCode !== snap.arrivalCode ||
      arrivalDateTime !== snap.arrivalDateTime ||
      departureMode !== snap.departureMode ||
      departureCode !== snap.departureCode ||
      departureDateTime !== snap.departureDateTime
    );
  }, [
    isReadOnlyPreview,
    addMemberOpen,
    memberFormName,
    editingMemberId,
    plusOneOpen,
    plusOneName,
    memberDraft,
    danceOptIn,
    sectionNotes,
    arrivalMode,
    arrivalCode,
    arrivalDateTime,
    departureMode,
    departureCode,
    departureDateTime,
  ]);
  hasUnsavedChangesRef.current = hasUnsavedChanges;

  const handleSelectTravelMember = (memberId: string) => {
    setTravelTargetMemberId(memberId);
    const chosen = members.find((m) => String(m._id) === memberId);
    const arr = (chosen?.travelLegs || []).find((l: any) => l.direction !== 'departure');
    const dep = (chosen?.travelLegs || []).find((l: any) => l.direction === 'departure');
    const nextMode: 'flight' | 'train' | 'bus' | 'road' = arr?.mode || 'flight';
    const nextArrCode = arr?.carrierCode || '';
    const nextArrTime = formatDatetimeLocalInTimeZone(arr?.arrivalTime, venueTz);
    const nextDepMode: 'flight' | 'train' | 'bus' | 'road' = dep?.mode || nextMode;
    const nextDepCode = dep?.carrierCode || '';
    const nextDepTime = formatDatetimeLocalInTimeZone(dep?.departureTime, venueTz);
    setArrivalMode(nextMode);
    setArrivalCode(nextArrCode);
    setArrivalDateTime(nextArrTime);
    setDepartureMode(nextDepMode);
    setDepartureCode(nextDepCode);
    setDepartureDateTime(nextDepTime);
    if (initialSnapshotRef.current) {
      initialSnapshotRef.current = {
        ...initialSnapshotRef.current,
        arrivalMode: nextMode,
        arrivalCode: nextArrCode,
        arrivalDateTime: nextArrTime,
        departureMode: nextDepMode,
        departureCode: nextDepCode,
        departureDateTime: nextDepTime,
      };
    }
  };

  return (
    <>
      <GuestBottomSheet
        open={open && !pendingMask}
        onClose={onClose}
        hasUnsavedChanges={hasUnsavedChanges}
        title={t('title_my_info_pass')}
        subtitle={
          household?.householdName
            ? `${household.salutation ? `${household.salutation} ` : ''}${household.householdName}`
            : t('sub_my_info_pass')
        }
        maxWidth="lg"
      >
        <div className="min-[430px]:hidden flex items-center justify-between gap-2 pb-2 border-b border-[color:var(--wed-accent)]/15">
          <button
            type="button"
            onClick={toggleLargeText}
            aria-pressed={largeText}
            title={largeText ? 'Standard text size' : 'Larger readable text'}
            className={`min-h-[44px] px-3 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
              largeText
                ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-[color:var(--wed-primary)]'
                : 'bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/30'
            }`}
          >
            <span>Aa</span>
          </button>
          <LocalePillSwitcher />
        </div>
        {isReadOnlyPreview && (
          <div className="rounded-2xl px-3.5 py-2.5 bg-[color:var(--wed-badge-neutral-bg)] text-[color:var(--wed-badge-neutral-ink)] text-xs font-medium">
            {t('msg_preview_mode')}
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

        {(() => {
          const outerSections: Record<'rsvp' | 'stay' | 'travel', () => React.ReactNode> = {
            rsvp: () => (
              <section
                id="guest-info-section-rsvp"
          className="rounded-[22px] bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25 p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0" />
              <h4 className="weds-editorial-heading text-lg font-semibold">
                {t('label_family_members')} &amp; {t('label_guest_id_proof')}
              </h4>
            </div>
            <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)] weds-tabular">
              {members.length} {members.length === 1 ? t('label_member_singular') : t('label_member_plural')}
            </span>
          </div>

          <div className="space-y-3">
            {members.map((m) => {
              const mId = String(m._id);
              const rsvpEligibleCers = visibleCeremonies.filter((c) => !c.rsvpOverrides?.skipRsvp);
              const draft = memberDraft[mId] || {
                status: 'attending' as const,
                mealTag: mealTagOptions[0] || 'Veg',
                beverageChoice: String(m.beverageChoice || ''),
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
                        <span>{hasId ? t('label_id_verified') : t('label_id_pending')}</span>
                      </span>
                    </div>

                    {/* Confirmed / Pending / Declined Tactile Segmented Toggle */}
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
                        className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold transition cursor-pointer disabled:opacity-60 ${draft.status === 'attending'
                          ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                          : 'text-[color:var(--wed-muted-ink)]'
                          }`}
                      >
                        {t('label_rsvp_confirmed')}
                      </button>
                      <button
                        type="button"
                        disabled={isReadOnlyPreview}
                        onClick={() =>
                          setMemberDraft((prev) => ({
                            ...prev,
                            [mId]: { ...draft, status: 'pending' },
                          }))
                        }
                        className={`min-h-[44px] px-3 rounded-full text-xs font-semibold transition cursor-pointer disabled:opacity-60 ${draft.status === 'pending'
                          ? 'bg-[color:var(--wed-accent)] text-[color:var(--wed-accent-ink)]'
                          : 'text-[color:var(--wed-muted-ink)]'
                          }`}
                      >
                        {t('label_rsvp_pending')}
                      </button>
                      <button
                        type="button"
                        disabled={isReadOnlyPreview}
                        onClick={() =>
                          setMemberDraft((prev) => ({
                            ...prev,
                            [mId]: { ...draft, status: 'declined' },
                          }))
                        }
                        className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold transition cursor-pointer disabled:opacity-60 ${draft.status === 'declined'
                          ? 'bg-[color:var(--wed-ink)] text-[color:var(--wed-bg)]'
                          : 'text-[color:var(--wed-muted-ink)]'
                          }`}
                      >
                        {t('label_rsvp_declined')}
                      </button>
                    </div>
                  </div>

                  {/* Per-Ceremony Selection Pills (when 2+ ceremonies) */}
                  {draft.status !== 'declined' && rsvpEligibleCers.length > 1 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--wed-muted-ink)]">
                        {t('label_events_attending')}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {rsvpEligibleCers.map((cer) => {
                          const cid = String(cer._id);
                          const selected = (draft.ceremonyIds || []).includes(cid);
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
                              className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold border transition cursor-pointer disabled:opacity-60 ${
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

                  {/* Meal & Drink Pills (strictly honors rsvpFieldPolicy) */}
                  {draft.status !== 'declined' && mealTagOptions.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--wed-muted-ink)]">
                        {t('label_meal_preference')}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={isReadOnlyPreview}
                          onClick={() =>
                            setMemberDraft((prev) => ({
                              ...prev,
                              [mId]: { ...draft, mealTag: '' },
                            }))
                          }
                          className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold border transition cursor-pointer disabled:opacity-60 ${!draft.mealTag
                            ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent'
                            : 'bg-[color:var(--wed-surface)] text-[color:var(--wed-muted-ink)] border-[color:var(--wed-accent)]/25'
                            }`}
                        >
                          No Preference
                        </button>
                        {mealTagOptions.map((tag) => {
                          const selected =
                            String(draft.mealTag || '').toLowerCase() === String(tag || '').toLowerCase();
                          return (
                            <button
                              key={tag}
                              type="button"
                              disabled={isReadOnlyPreview}
                              onClick={() =>
                                setMemberDraft((prev) => ({
                                  ...prev,
                                  [mId]: { ...draft, mealTag: selected ? '' : tag },
                                }))
                              }
                              className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold border transition cursor-pointer disabled:opacity-60 ${selected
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

                  {draft.status !== 'declined' &&
                    policy.beverageConfig?.enabled &&
                    Array.isArray(policy.beverageConfig.options) &&
                    policy.beverageConfig.options.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--wed-muted-ink)]">
                          {policy.beverageConfig.label || 'Drinks & Bar Preference'}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {policy.beverageConfig.options.map((opt) => {
                            const selected =
                              String(draft.beverageChoice || '').toLowerCase() ===
                              String(opt?.label || '').toLowerCase();
                            return (
                              <button
                                key={opt.key}
                                type="button"
                                disabled={isReadOnlyPreview}
                                onClick={() =>
                                  setMemberDraft((prev) => ({
                                    ...prev,
                                    [mId]: {
                                      ...draft,
                                      beverageChoice: selected ? '' : opt.label,
                                    },
                                  }))
                                }
                                className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold border transition cursor-pointer disabled:opacity-60 ${
                                  selected
                                    ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent'
                                    : 'bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/25'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                  {/* 1-Tap ID Proof Upload (policy-gated) + Member Edit/Remove */}
                  {(showIdProofControls || !isReadOnlyPreview) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[color:var(--wed-accent)]/15">
                      {showIdProofControls && (
                        <label className="min-h-[44px] px-3.5 rounded-full border border-[color:var(--wed-primary)]/40 bg-[color:var(--wed-surface)] text-[color:var(--wed-primary)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                          <FileUp className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {uploadingMemberId === mId
                              ? t('label_uploading')
                              : hasId
                                ? `${t('label_replace')} ${t('label_guest_id_proof')}`
                                : t('label_guest_id_proof')}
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
                      )}
                      {showIdProofControls && hasId && !isReadOnlyPreview && (
                        <button
                          type="button"
                          disabled={deletingMemberId === mId}
                          onClick={() => handleDeleteId(mId)}
                          className="min-h-[44px] px-3.5 rounded-full text-xs font-semibold text-[color:var(--wed-badge-danger-ink)] bg-[color:var(--wed-badge-danger-bg)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                          <span>{deletingMemberId === mId ? t('cta_remove') : t('cta_remove')}</span>
                        </button>
                      )}
                      {!isReadOnlyPreview && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMemberId(mId);
                            setMemberFormName(m.fullName || '');
                            setMemberFormRelation(m.relationLabel || '');
                            setMemberFormAge(m.age !== undefined ? String(m.age) : '');
                            setMemberFormPhone(m.phoneE164 || '');
                            setMemberFormWa(Boolean(m.whatsappRecipient));
                            setAddMemberOpen(true);
                          }}
                          className="min-h-[44px] px-3.5 rounded-full border border-[color:var(--wed-accent)]/30 bg-[color:var(--wed-surface)] text-xs font-semibold text-[color:var(--wed-ink)] cursor-pointer"
                        >
                          {t('cta_edit')}
                        </button>
                      )}
                      {!isReadOnlyPreview && !m.isPrimary && members.length > 1 && (
                        <button
                          type="button"
                          disabled={deletingMemberId === mId}
                          onClick={() => void handleRemoveFamilyMember(mId, m.fullName)}
                          className="min-h-[44px] px-3.5 rounded-full border border-[color:var(--wed-accent)]/30 text-xs font-semibold text-[color:var(--wed-muted-ink)] cursor-pointer disabled:opacity-50"
                        >
                          {t('cta_remove_guest')}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {showIdProofControls && (
            <button
              type="button"
              role="switch"
              aria-checked={dpdpConsent}
              onClick={() => setDpdpConsent((v) => !v)}
              className="w-full rounded-2xl px-3 py-2.5 bg-[color:var(--wed-bg)]/80 border border-[color:var(--wed-accent)]/20 flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <span className="text-xs text-[color:var(--wed-muted-ink)] leading-snug">
                {t('msg_id_consent_mask')}
              </span>
              <span
                className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 inline-flex items-center ${dpdpConsent ? 'bg-[color:var(--wed-primary)] justify-end' : 'bg-[color:var(--wed-badge-neutral-bg)] justify-start'
                  }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
              </span>
            </button>
          )}

          {(() => {
            const innerRsvpBlocks: Record<FrontendGuestRsvpSectionKey, () => React.ReactNode> = {
              ceremonies: () => null,
              stay_travel: () => null,
              questions: () => null,
              meals: () => (
                <>
                  {policy.sectionNotes?.meals?.enabled && !isReadOnlyPreview && (
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                        {policy.sectionNotes.meals.label}
                        {policy.sectionNotes.meals.required ? ' *' : ''}
                      </span>
                      <textarea
                        rows={2}
                        maxLength={500}
                        required={Boolean(policy.sectionNotes.meals.required)}
                        value={sectionNotes.meals}
                        onChange={(e) =>
                          setSectionNotes((prev) => ({ ...prev, meals: e.target.value }))
                        }
                        placeholder={policy.sectionNotes.meals.placeholder}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 text-base md:text-xs text-[color:var(--wed-ink)]"
                      />
                    </label>
                  )}

                  {policy.sectionNotes?.drinks?.enabled && !isReadOnlyPreview && (
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                        {policy.sectionNotes.drinks.label}
                        {policy.sectionNotes.drinks.required ? ' *' : ''}
                      </span>
                      <textarea
                        rows={2}
                        maxLength={500}
                        required={Boolean(policy.sectionNotes.drinks.required)}
                        value={sectionNotes.drinks}
                        onChange={(e) =>
                          setSectionNotes((prev) => ({ ...prev, drinks: e.target.value }))
                        }
                        placeholder={policy.sectionNotes.drinks.placeholder}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 text-base md:text-xs text-[color:var(--wed-ink)]"
                      />
                    </label>
                  )}
                </>
              ),
              extras: () => (
                <>
                  {allowDanceOptIn && !isReadOnlyPreview && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={danceOptIn}
                      onClick={() => setDanceOptIn((v) => !v)}
                      className="w-full rounded-2xl px-3.5 py-2.5 bg-[color:var(--wed-bg)]/80 border border-[color:var(--wed-accent)]/25 flex items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <span className="text-xs font-medium text-[color:var(--wed-ink)] leading-snug">
                        {t('msg_dance_opt_in')}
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

                  {(policy.wheelchairToggleEnabled || policy.cribToggleEnabled) && !isReadOnlyPreview && (
                    <div className="flex flex-wrap gap-2">
                      {policy.wheelchairToggleEnabled && (
                        <button
                          type="button"
                          role="switch"
                          aria-checked={wheelchairReq}
                          onClick={() => setWheelchairReq((v) => !v)}
                          className={`min-h-[44px] px-4 rounded-full border text-xs font-semibold cursor-pointer ${
                            wheelchairReq
                              ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent'
                              : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/25'
                          }`}
                        >
                          Wheelchair Needed
                        </button>
                      )}
                      {policy.cribToggleEnabled && (
                        <button
                          type="button"
                          role="switch"
                          aria-checked={cribReq}
                          onClick={() => setCribReq((v) => !v)}
                          className={`min-h-[44px] px-4 rounded-full border text-xs font-semibold cursor-pointer ${
                            cribReq
                              ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent'
                              : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/25'
                          }`}
                        >
                          Baby Crib Needed
                        </button>
                      )}
                    </div>
                  )}

                  {policy.songRequestEnabled && !isReadOnlyPreview && (
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                        DJ Song Request (Optional)
                      </span>
                      <input
                        type="text"
                        value={songRequestText}
                        onChange={(e) => setSongRequestText(e.target.value)}
                        placeholder="Track or artist"
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 text-base md:text-xs text-[color:var(--wed-ink)]"
                      />
                    </label>
                  )}
                </>
              ),
              general: () =>
                policy.sectionNotes?.general?.enabled && !isReadOnlyPreview ? (
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                      {policy.sectionNotes.general.label}
                      {policy.sectionNotes.general.required ? ' *' : ''}
                    </span>
                    <textarea
                      rows={2}
                      maxLength={500}
                      required={Boolean(policy.sectionNotes.general.required)}
                      value={sectionNotes.general}
                      onChange={(e) =>
                        setSectionNotes((prev) => ({ ...prev, general: e.target.value }))
                      }
                      placeholder={policy.sectionNotes.general.placeholder}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 text-base md:text-xs text-[color:var(--wed-ink)]"
                    />
                  </label>
                ) : null,
              gift_helpdesk: () =>
                policy.giftPolicy !== 'none' ? (
                  <div className="rounded-2xl bg-[color:var(--wed-bg)]/80 border border-[color:var(--wed-accent)]/20 px-3.5 py-2.5 text-xs text-[color:var(--wed-ink)] space-y-1">
                    <p className="font-semibold">
                      {policy.giftPolicy === 'blessings_only'
                        ? 'Your blessings are the greatest gift'
                        : policy.giftPolicy === 'no_boxed_gifts'
                        ? 'No boxed gifts, please'
                        : policy.giftPolicy === 'registry'
                        ? policy.giftPolicyNote || 'Gift Registry'
                        : policy.giftPolicyNote || 'Gift Policy'}
                    </p>
                    {policy.giftPolicy !== 'custom' && policy.giftPolicy !== 'registry' && policy.giftPolicyNote && (
                      <p className="text-[color:var(--wed-muted-ink)]">{policy.giftPolicyNote}</p>
                    )}
                    {policy.giftPolicy === 'registry' && policy.giftRegistryUrl && (
                      <a
                        href={policy.giftRegistryUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-block font-semibold text-[color:var(--wed-primary)] underline"
                      >
                        Open Registry Link
                      </a>
                    )}
                  </div>
                ) : null,
            };

            return policy.guestSectionOrder.map((sectionKey) => (
              <React.Fragment key={sectionKey}>{innerRsvpBlocks[sectionKey]()}</React.Fragment>
            ));
          })()}

          {isDeadlineLocked && (
            <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
              RSVP edits are locked after the deadline. Please reach out to the wedding helpdesk for changes.
            </div>
          )}

          {!isReadOnlyPreview && members.length > 0 && !isDeadlineLocked && (
            <button
              type="button"
              disabled={savingRsvp}
              onClick={handleSaveFamilyRsvp}
              className="w-full min-h-[46px] rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {savingRsvp ? t('label_saving') : t('cta_save_rsvp_meals')}
            </button>
          )}

          {!isReadOnlyPreview && (
            <div className="pt-2 border-t border-[color:var(--wed-accent)]/15 space-y-2.5">
              {addMemberOpen && (Boolean(editingMemberId) || !isSeatLimitReached) ? (
                <form onSubmit={handleSaveFamilyMember} className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 p-3 space-y-2.5">
                  <p className="text-xs font-semibold text-[color:var(--wed-ink)]">
                    {editingMemberId ? t('label_edit_family_member') : t('cta_add_family_member')}
                  </p>
                  <input
                    type="text"
                    required
                    value={memberFormName}
                    onChange={(e) => setMemberFormName(e.target.value)}
                    placeholder={t('ph_full_name')}
                    className="w-full min-h-[44px] rounded-xl px-3 text-sm bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 text-[color:var(--wed-ink)]"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={memberFormRelation}
                      onChange={(e) => setMemberFormRelation(e.target.value)}
                      placeholder={t('ph_relation')}
                      className="w-full min-h-[44px] rounded-xl px-3 text-sm bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 text-[color:var(--wed-ink)]"
                    />
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={memberFormAge}
                      onChange={(e) => setMemberFormAge(e.target.value)}
                      placeholder={t('ph_age_opt')}
                      className="w-full min-h-[44px] rounded-xl px-3 text-sm bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 text-[color:var(--wed-ink)]"
                    />
                  </div>
                  <input
                    type="tel"
                    value={memberFormPhone}
                    onChange={(e) => setMemberFormPhone(e.target.value)}
                    placeholder={t('ph_whatsapp_opt')}
                    className="w-full min-h-[44px] rounded-xl px-3 text-sm bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 text-[color:var(--wed-ink)]"
                  />
                  {memberFormPhone.trim() && (
                    <label className="flex items-center gap-2.5 text-xs text-[color:var(--wed-ink)] min-h-[44px] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={memberFormWa}
                        onChange={(e) => setMemberFormWa(e.target.checked)}
                        className="sr-only"
                      />
                      <span
                        aria-hidden="true"
                        className={`w-5 h-5 rounded-md border inline-flex items-center justify-center shrink-0 transition-colors ${
                          memberFormWa
                            ? 'bg-[color:var(--wed-primary)] border-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                            : 'bg-[color:var(--wed-bg)] border-[color:var(--wed-accent)]/40 text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </span>
                      <span>{t('label_wa_updates_member')}</span>
                    </label>
                  )}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAddMemberOpen(false);
                        setEditingMemberId(null);
                      }}
                      className="min-h-[44px] px-3.5 rounded-full text-xs font-semibold text-[color:var(--wed-muted-ink)] cursor-pointer"
                    >
                      {t('cta_cancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={savingMember}
                      className="min-h-[44px] px-4 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {savingMember ? t('label_saving') : editingMemberId ? t('cta_save_changes') : t('cta_add_member')}
                    </button>
                  </div>
                </form>
              ) : isSeatLimitReached ? (
                <div className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 p-3 text-xs text-[color:var(--wed-muted-ink)] flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[color:var(--wed-ink)] weds-tabular">
                    {t('msg_seat_limit_reached')} ({members.length}/{invitedSeatCap})
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setEditingMemberId(null);
                    setMemberFormName('');
                    setMemberFormRelation('');
                    setMemberFormAge('');
                    setMemberFormPhone('');
                    setMemberFormWa(false);
                    setAddMemberOpen(true);
                  }}
                  className="w-full min-h-[44px] rounded-full border border-[color:var(--wed-primary)]/40 bg-[color:var(--wed-bg)] text-xs font-semibold text-[color:var(--wed-primary)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>+ {t('cta_add_family_member')}</span>
                </button>
              )}

              {allowPlusOneRequests && (
                !plusOneOpen ? (
                  <button
                    type="button"
                    onClick={() => setPlusOneOpen(true)}
                    className="w-full min-h-[44px] rounded-full border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-bg)] text-xs font-semibold text-[color:var(--wed-ink)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5 text-[color:var(--wed-primary)]" />
                    <span>{t('cta_request_plus_one')}</span>
                  </button>
                ) : (
                  <form onSubmit={handleSubmitPlusOneRequest} className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 p-3 space-y-2.5">
                    <p className="text-xs font-semibold text-[color:var(--wed-ink)]">
                      {t('cta_request_plus_one')}
                    </p>
                    <input
                      type="text"
                      required
                      value={plusOneName}
                      onChange={(e) => setPlusOneName(e.target.value)}
                      placeholder={t('ph_full_name')}
                      className="w-full min-h-[44px] rounded-xl px-3 text-sm bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 text-[color:var(--wed-ink)]"
                    />
                    <input
                      type="text"
                      value={plusOneNote}
                      onChange={(e) => setPlusOneNote(e.target.value)}
                      placeholder={t('ph_relation')}
                      className="w-full min-h-[44px] rounded-xl px-3 text-sm bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 text-[color:var(--wed-ink)]"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setPlusOneOpen(false)}
                        className="min-h-[44px] px-3.5 rounded-full text-xs font-semibold text-[color:var(--wed-muted-ink)] cursor-pointer"
                      >
                        {t('cta_cancel')}
                      </button>
                      <button
                        type="submit"
                        disabled={submittingPlusOne || !plusOneName.trim()}
                        className="min-h-[44px] px-4 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {submittingPlusOne ? t('label_sending') : t('cta_send_request')}
                      </button>
                    </div>
                  </form>
                )
              )}
            </div>
          )}
        </section>
            ),
            stay: () =>
              showRoomSection ? (
                <section
                  id="guest-info-section-stay"
            className="rounded-[22px] bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25 p-4 space-y-3.5"
          >
            <div className="flex items-center gap-2">
              <BedDouble className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0" />
              <h4 className="weds-editorial-heading text-lg font-semibold">{t('label_my_room_stay')}</h4>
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
                    {t('label_checkin_colon')}: {checkInDateLabel} ({formatHour12(wedding?.rsvpConfig?.hotelCheckInHour ?? 14, wedding?.rsvpConfig?.hotelCheckInMinute ?? 0)})
                  </span>
                  <span>
                    {t('label_checkout_colon')}: {checkOutDateLabel} ({formatHour12(wedding?.rsvpConfig?.hotelCheckOutHour ?? 11, wedding?.rsvpConfig?.hotelCheckOutMinute ?? 0)})
                  </span>
                </div>
                {policy.hotelCheckoutNote && (
                  <p className="text-[11px] text-[color:var(--wed-muted-ink)] pt-0.5">
                    {policy.hotelCheckoutNote}
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/20 p-3.5 space-y-1.5">
                <p className="text-sm font-semibold text-[color:var(--wed-ink)]">
                  {wedding?.venueName || 'Celebration Property'}
                </p>
                <p className="text-xs text-[color:var(--wed-muted-ink)] leading-relaxed">
                  {t('msg_room_unlocks_prefix')} ({checkInDateLabel} ·{' '}
                  {formatHour12(wedding?.rsvpConfig?.hotelCheckInHour ?? 14, wedding?.rsvpConfig?.hotelCheckInMinute ?? 0)}).
                </p>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {household?.earlyArrivalRequested ? (
                <span className="min-h-[44px] px-4 rounded-full bg-[color:var(--wed-badge-ok-bg)] text-[color:var(--wed-badge-ok-ink)] text-xs font-semibold inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('msg_early_checkin_requested')}</span>
                </span>
              ) : (
                <button
                  type="button"
                  disabled={isReadOnlyPreview || requestingEarly}
                  onClick={handleRequestEarlyCheckIn}
                  className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-primary)]/45 bg-[color:var(--wed-bg)] text-[color:var(--wed-primary)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>{requestingEarly ? t('label_sending') : t('cta_request_early_checkin')}</span>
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
                  <span>{t('cta_call_hotel_desk')}</span>
                </a>
              )}
            </div>

            {policy.sectionNotes?.rooms?.enabled && !isReadOnlyPreview && (
              <div className="pt-2 border-t border-[color:var(--wed-accent)]/15 space-y-2">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                    {policy.sectionNotes.rooms.label}
                    {policy.sectionNotes.rooms.required ? ' *' : ''}
                  </span>
                  <textarea
                    rows={2}
                    maxLength={500}
                    required={Boolean(policy.sectionNotes.rooms.required)}
                    value={sectionNotes.rooms}
                    onChange={(e) =>
                      setSectionNotes((prev) => ({ ...prev, rooms: e.target.value }))
                    }
                    placeholder={policy.sectionNotes.rooms.placeholder}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 text-base md:text-xs text-[color:var(--wed-ink)]"
                  />
                </label>
                <button
                  type="button"
                  disabled={savingRoomNote}
                  onClick={() => void handleSaveRoomNote()}
                  className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-primary)]/40 bg-[color:var(--wed-bg)] text-xs font-semibold text-[color:var(--wed-primary)] cursor-pointer disabled:opacity-50"
                >
                  {savingRoomNote ? t('label_saving') : 'Save Room Note'}
                </button>
              </div>
            )}
          </section>
              ) : null,
            travel: () =>
              showTravelSection ? (
                <section
                  id="guest-info-section-travel"
            className="rounded-[22px] bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25 p-4 space-y-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <PlaneLanding className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0" />
                <h4 className="weds-editorial-heading text-lg font-semibold">{t('label_my_travel_pickup')}</h4>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 text-[11px] font-semibold text-[color:var(--wed-muted-ink)] weds-tabular">
                {venueCityLabel} Local Time ({venueTz})
              </span>
            </div>

            {pickupBatches.length > 0 && (
              <div className="space-y-2.5">
                {pickupBatches.map((batch: any, idx: number) => {
                  const isDep = batch.direction === 'departure';
                  return (
                    <div
                      key={String(batch._id || idx)}
                      className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 p-3.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-0.5 min-w-0">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--wed-accent)]">
                            {isDep ? 'Return Drop-Off Driver' : t('label_pickup_driver')}
                          </p>
                          <p className="text-sm font-semibold text-[color:var(--wed-ink)]">
                            {batch.driverName || batch.batchLabel || 'Chauffeur Assigned'}
                          </p>
                          <p className="text-xs text-[color:var(--wed-muted-ink)] weds-tabular">
                            {[
                              batch.vehicleLabel,
                              batch.vehiclePlate,
                              batch.pickupGate,
                              batch.windowStart ? formatShortVenueTime(batch.windowStart, venueTz) : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                        <span className="w-9 h-9 rounded-full bg-[color:var(--wed-primary)]/12 text-[color:var(--wed-primary)] inline-flex items-center justify-center shrink-0">
                          <Car className="w-4 h-4" />
                        </span>
                      </div>
                      {Array.isArray(batch.memberStops) && batch.memberStops.length > 0 && (
                        <p className="text-xs text-[color:var(--wed-muted-ink)]">
                          Passengers: {batch.memberStops.map((s: any) => s.memberName || s.householdName).filter(Boolean).join(', ')}
                        </p>
                      )}
                      {batch.driverPhoneE164 && (
                        <a
                          href={`tel:${batch.driverPhoneE164}`}
                          className="w-full min-h-[44px] rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                        >
                          <Phone className="w-3.5 h-3.5 shrink-0" />
                          <span>{t('cta_call_driver')}</span>
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <form onSubmit={handleSaveTravel} className="space-y-3">
              {members.length > 1 && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-[color:var(--wed-muted-ink)]">
                    {t('label_travel_for')}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {members.map((m) => {
                      const mId = String(m._id);
                      const active = (travelTargetMemberId || String(members[0]?._id || '')) === mId;
                      return (
                        <button
                          key={mId}
                          type="button"
                          onClick={() => handleSelectTravelMember(mId)}
                          className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                            active
                              ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-[color:var(--wed-primary)]'
                              : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/25'
                          }`}
                        >
                          {m.fullName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="inline-flex flex-wrap rounded-2xl p-0.5 bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25">
                {(['flight', 'train', 'bus', 'road'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    disabled={isReadOnlyPreview}
                    onClick={() => setArrivalMode(m)}
                    className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold capitalize cursor-pointer disabled:opacity-60 ${arrivalMode === m
                      ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                      : 'text-[color:var(--wed-muted-ink)]'
                      }`}
                  >
                    {m === 'flight'
                      ? t('label_flight')
                      : m === 'train'
                        ? t('label_train')
                        : m === 'bus'
                          ? t('label_bus')
                          : t('label_road')}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-[color:var(--wed-muted-ink)]">
                    {arrivalMode === 'train'
                      ? t('label_arrival_train_no')
                      : arrivalMode === 'bus'
                        ? t('label_arrival_bus_no')
                        : arrivalMode === 'road'
                          ? t('label_arrival_road_note')
                          : t('label_arrival_flight_no')}
                  </span>
                  <input
                    type="text"
                    disabled={isReadOnlyPreview}
                    value={arrivalCode}
                    onChange={(e) => setArrivalCode(e.target.value)}
                    placeholder={
                      arrivalMode === 'flight'
                        ? 'e.g. 6E 2142'
                        : arrivalMode === 'bus'
                          ? 'e.g. IntrCity Volvo 9400'
                          : 'Details'
                    }
                    className="w-full min-h-[44px] rounded-xl px-3 text-base bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 text-[color:var(--wed-ink)]"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-[color:var(--wed-muted-ink)]">
                    {t('label_arrival_local_time')} ({venueCityLabel})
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

              <div className="space-y-2 pt-1 border-t border-[color:var(--wed-accent)]/15">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[color:var(--wed-muted-ink)]">
                    Return / Departure
                  </span>
                  <div className="inline-flex flex-wrap rounded-xl p-0.5 bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25">
                    {(['flight', 'train', 'bus', 'road'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        disabled={isReadOnlyPreview}
                        onClick={() => setDepartureMode(m)}
                        className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold capitalize cursor-pointer disabled:opacity-60 ${
                          departureMode === m
                            ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                            : 'text-[color:var(--wed-muted-ink)]'
                        }`}
                      >
                        {m === 'flight'
                          ? t('label_flight')
                          : m === 'train'
                            ? t('label_train')
                            : m === 'bus'
                              ? t('label_bus')
                              : t('label_road')}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="space-y-1 block">
                    <span className="text-xs font-medium text-[color:var(--wed-muted-ink)]">
                      {t('label_return_flight_opt')}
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
                      {t('label_departure_local_time')} ({venueCityLabel})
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
              </div>

              {members.length > 1 && !isReadOnlyPreview && (
                <label className="flex items-center gap-2.5 text-xs text-[color:var(--wed-ink)] min-h-[44px] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={applyTravelToAll}
                    onChange={(e) => setApplyTravelToAll(e.target.checked)}
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={`w-5 h-5 rounded-md border inline-flex items-center justify-center shrink-0 transition-colors ${
                      applyTravelToAll
                        ? 'bg-[color:var(--wed-primary)] border-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                        : 'bg-[color:var(--wed-bg)] border-[color:var(--wed-accent)]/40 text-transparent'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </span>
                  <span>{t('label_apply_travel_all')}</span>
                </label>
              )}

              {policy.sectionNotes?.travel?.enabled && !isReadOnlyPreview && (
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                    {policy.sectionNotes.travel.label}
                    {policy.sectionNotes.travel.required ? ' *' : ''}
                  </span>
                  <textarea
                    rows={2}
                    maxLength={500}
                    required={Boolean(policy.sectionNotes.travel.required)}
                    value={sectionNotes.travel}
                    onChange={(e) =>
                      setSectionNotes((prev) => ({ ...prev, travel: e.target.value }))
                    }
                    placeholder={policy.sectionNotes.travel.placeholder}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 text-base md:text-xs text-[color:var(--wed-ink)]"
                  />
                </label>
              )}

              {!isReadOnlyPreview && (
                <button
                  type="submit"
                  disabled={savingTravel}
                  className="w-full min-h-[46px] rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold cursor-pointer disabled:opacity-50"
                >
                  {savingTravel ? t('label_saving') : t('cta_save_travel')}
                </button>
              )}
            </form>

            {/* Multi-Ticket Uploader UI (1 Shared Family PDF / Separate Per-Member PDFs / Multi-Leg) */}
            <div className="pt-3 border-t border-[color:var(--wed-accent)]/15 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h5 className="text-xs font-semibold text-[color:var(--wed-ink)]">
                  {t('label_travel_tickets')}
                </h5>
                <span className="text-[11px] text-[color:var(--wed-muted-ink)] weds-tabular">
                  {ticketAttachments.length} {t('label_attached')}
                </span>
              </div>

              {ocrAutoAppliedItems.length > 0 && !isReadOnlyPreview && (
                <div className="space-y-2">
                  {ocrAutoAppliedItems
                    .filter((it: any) => it.kind === 'travel_ticket')
                    .map((it: any) => (
                      <div
                        key={String(it._id)}
                        className="rounded-xl bg-[color:var(--wed-badge-ok-bg)] text-[color:var(--wed-badge-ok-ink)] p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 inline-flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          <span className="font-semibold truncate">
                            {t('label_ocr_auto_filled')}
                            {it.fileName ? ` · ${it.fileName}` : ''}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={undoingOcrId === String(it._id)}
                          onClick={() => void handleUndoAutoFilledOcr(String(it._id))}
                          className="min-h-[44px] px-3 rounded-full bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {undoingOcrId === String(it._id) ? '...' : t('cta_undo_autofill')}
                        </button>
                      </div>
                    ))}
                </div>
              )}

              {lastUploadedTicketKey && aiOcrEnabled && !isReadOnlyPreview && (
                <button
                  type="button"
                  disabled={Boolean(scanningTicketKey)}
                  onClick={() => void handleScanTicketForAutoFill(lastUploadedTicketKey)}
                  className="w-full min-h-[44px] rounded-full bg-[color:var(--wed-primary)]/12 border border-[color:var(--wed-primary)]/35 text-[color:var(--wed-primary)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <ScanText className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {scanningTicketKey === lastUploadedTicketKey.storageKey
                      ? t('label_scanning_ticket')
                      : t('cta_auto_fill_ticket')}
                  </span>
                </button>
              )}

              {ticketAttachments.length > 0 && (
                <div className="space-y-2">
                  {ticketAttachments.map((att: any) => {
                    const names = (att.appliesToMemberIds || [])
                      .map((id: any) => members.find((m) => String(m._id) === String(id))?.fullName)
                      .filter(Boolean);
                    return (
                      <div
                        key={String(att._id)}
                        className="rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/20 p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[color:var(--wed-ink)] truncate">
                            {att.fileName}
                          </p>
                          <p className="text-[11px] text-[color:var(--wed-muted-ink)] capitalize">
                            {att.direction} · {names.length > 0 ? names.join(', ') : t('label_family')}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {aiOcrEnabled && !isReadOnlyPreview && (
                            <button
                              type="button"
                              disabled={Boolean(scanningTicketKey)}
                              onClick={() =>
                                void handleScanTicketForAutoFill({
                                  ticketId: String(att._id),
                                  fileName: att.fileName,
                                  mimeType: att.mimeType,
                                })
                              }
                              className="min-h-[44px] px-3 rounded-full border border-[color:var(--wed-primary)]/40 text-xs font-semibold text-[color:var(--wed-primary)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <ScanText className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {scanningTicketKey === String(att._id)
                                  ? t('label_scanning_ticket')
                                  : t('cta_auto_fill_ticket')}
                              </span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const res = await weddingApiFetch<{ url?: string }>(
                                  `/guest/portal/${encodeURIComponent(slug)}/me/tickets/${encodeURIComponent(String(att._id))}`
                                );
                                if (res?.url) window.open(res.url, '_blank', 'noopener,noreferrer');
                              } catch (err: any) {
                                setErrorMsg(err?.message || 'Unable to open ticket.');
                              }
                            }}
                            className="min-h-[44px] px-3.5 rounded-full border border-[color:var(--wed-accent)]/35 text-xs font-semibold text-[color:var(--wed-ink)] cursor-pointer"
                          >
                            {t('cta_view')}
                          </button>
                          {!isReadOnlyPreview && (
                            <button
                              type="button"
                              disabled={deletingTicketId === String(att._id)}
                              onClick={() => void handleDeleteTicket(String(att._id))}
                              className="min-h-[44px] px-3.5 rounded-full bg-[color:var(--wed-badge-danger-bg)] text-[color:var(--wed-badge-danger-ink)] text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                              {deletingTicketId === String(att._id) ? '...' : t('cta_remove')}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {!isReadOnlyPreview && (
                <div className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/20 p-3 space-y-2.5">
                  <div className="inline-flex rounded-full p-0.5 bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25">
                    {(['arrival', 'departure', 'roundtrip'] as const).map((dir) => (
                      <button
                        key={dir}
                        type="button"
                        onClick={() => setTicketDirection(dir)}
                        className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold capitalize cursor-pointer ${
                          ticketDirection === dir
                            ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                            : 'text-[color:var(--wed-muted-ink)]'
                        }`}
                      >
                        {dir}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {members.map((m) => {
                      const id = String(m._id);
                      const checked = ticketAppliesTo.includes(id);
                      return (
                        <label
                          key={id}
                          className={`min-h-[44px] px-3.5 rounded-full border text-xs font-medium inline-flex items-center gap-2 cursor-pointer select-none transition-colors ${
                            checked
                              ? 'border-[color:var(--wed-primary)] bg-[color:var(--wed-primary)]/12 text-[color:var(--wed-ink)]'
                              : 'border-[color:var(--wed-accent)]/25 bg-[color:var(--wed-surface)] text-[color:var(--wed-muted-ink)]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setTicketAppliesTo((prev) =>
                                prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                              )
                            }
                            className="sr-only"
                          />
                          <span
                            aria-hidden="true"
                            className={`w-4 h-4 rounded border inline-flex items-center justify-center shrink-0 transition-colors ${
                              checked
                                ? 'bg-[color:var(--wed-primary)] border-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                                : 'bg-[color:var(--wed-bg)] border-[color:var(--wed-accent)]/40 text-transparent'
                            }`}
                          >
                            <Check className="w-3 h-3" />
                          </span>
                          <span>{m.fullName}</span>
                        </label>
                      );
                    })}
                  </div>
                  <label className="w-full min-h-[46px] rounded-full border border-[color:var(--wed-primary)]/45 bg-[color:var(--wed-surface)] text-[color:var(--wed-primary)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer">
                    <FileUp className="w-4 h-4" />
                    <span>{uploadingTicket ? t('label_uploading') : t('cta_upload_ticket_pdf')}</span>
                    <input
                      type="file"
                      accept="application/pdf,image/*"
                      disabled={uploadingTicket}
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) void handleUploadTicketFile(f);
                      }}
                    />
                  </label>
                </div>
              )}
            </div>
          </section>
              ) : null,
          };

          return orderedOuterKeys.map((sectionKey) => (
            <React.Fragment key={sectionKey}>{outerSections[sectionKey]()}</React.Fragment>
          ));
        })()}

        {/* Quiet Session / Role Controls */}
        <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[color:var(--wed-accent)]/20">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={buildWeddingHref(host, slug, '?view=invite&replay=1')}
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/40 bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <MailOpen className="w-3.5 h-3.5 text-[color:var(--wed-primary)] shrink-0" />
              <span>{t('cta_view_invitation_card')}</span>
            </Link>
            {role === 'PLANNER' ? (
              <a
                href={buildWeddingPlannerHref(host, slug)}
                className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-primary)]/40 text-[color:var(--wed-primary)] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Home className="w-3.5 h-3.5 shrink-0" />
                <span>{t('cta_return_planner')}</span>
              </a>
            ) : role === 'HOST' ? (
              <Link
                href={buildWeddingHref(host, slug, 'host')}
                className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-primary)]/40 text-[color:var(--wed-primary)] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Home className="w-3.5 h-3.5 shrink-0" />
                <span>{t('cta_return_host')}</span>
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
              <span>{signingOut ? t('label_signing_out') : t('label_sign_out')}</span>
            </button>
          )}
        </div>
      </GuestBottomSheet>

      {pendingMask && (
        <GuestIdMaskingModal
          file={pendingMask.file}
          memberName={pendingMask.memberName}
          documentTypeLabel={t('label_guest_id_proof')}
          onCancel={() => setPendingMask(null)}
          onConfirmMasked={handleUploadMaskedId}
        />
      )}
    </>
  );
}
