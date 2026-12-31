'use client';

import React, { useMemo, useState } from 'react';
import {
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Heart,
  HelpCircle,
  Plane,
  Send,
  ShieldCheck,
  Sparkles,
  Upload,
  Utensils,
  XCircle,
} from 'lucide-react';
import { WeddingApiError } from '@/weds/lib/apiClient';
import { GuestIdMaskingModal } from '../GuestIdMaskingModal';
import {
  uploadAndScanRoyalHaveliTicket,
  uploadRoyalHaveliGuestIdDoc,
  type RoyalHaveliRsvpQuestion,
  type RoyalHaveliStoryModel,
} from './RoyalHaveliAdapter';

function formatIsoToDatetimeLocalInTz(iso: string | null | undefined, tz = 'Asia/Kolkata'): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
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
    return String(iso).slice(0, 16);
  }
}

interface RoyalHaveliRsvpWizardProps {
  model: RoyalHaveliStoryModel;
  mode?: 'verified' | 'pending_zero_otp';
  onSubmitRsvp: (payload: {
    mode: 'attending' | 'maybe' | 'declined' | 'preserve';
    submittedByMemberId?: string;
    declineBlessingNote?: string;
    songRequest?: string;
    sangeetPerformanceOptIn?: boolean;
    sangeetPerformanceNote?: string;
    guestOrigin?: 'local' | 'outstation' | 'nri';
    needsRoom?: 'unknown' | 'yes' | 'own_stay' | 'not_needed';
    needsPickup?: 'unknown' | 'yes' | 'self_arranged' | 'not_needed';
    earlyArrivalRequested?: boolean;
    lateCheckoutRequested?: boolean;
    applyFirstTravelToAllMembers?: boolean;
    pendingTickets?: Array<{
      storageKey: string;
      fileName?: string;
      mimeType?: string;
      direction?: 'arrival' | 'departure' | 'roundtrip';
    }>;
    memberUpdates: Array<{
      memberId: string;
      ceremonyRsvps: Array<{ ceremonyId: string; status: 'attending' | 'maybe' | 'declined' }>;
      dietaryTags: string[];
      accessibilityTags: string[];
      beverageChoice?: string;
      rsvpAnswers: Record<string, string | boolean | string[]>;
      travelLegs?: Array<{
        direction: 'arrival' | 'departure';
        mode: 'flight' | 'train' | 'bus' | 'road';
        carrierCode?: string;
        arrivalTime?: string;
        departureTime?: string;
        originCity?: string;
      }>;
    }>;
  }) => Promise<void>;
  onSavedSuccess?: () => void;
  onAlreadySubmittedConflict?: () => void;
}

type WizardStepDef =
  | { id: 'intent'; title: string; subtitle: string; questions: RoyalHaveliRsvpQuestion[] }
  | { id: 'attendance'; title: string; subtitle: string; questions: RoyalHaveliRsvpQuestion[] }
  | { id: 'dietary'; title: string; subtitle: string; questions: RoyalHaveliRsvpQuestion[] }
  | { id: 'travel_stay'; title: string; subtitle: string; questions: RoyalHaveliRsvpQuestion[] }
  | { id: 'id_checkin'; title: string; subtitle: string; questions: RoyalHaveliRsvpQuestion[] }
  | { id: `extra_${number}`; title: string; subtitle: string; questions: RoyalHaveliRsvpQuestion[] }
  | { id: 'confirm'; title: string; subtitle: string; questions: RoyalHaveliRsvpQuestion[] };

function isQuestionScopedToAttended(
  q: RoyalHaveliRsvpQuestion,
  attendedIds: Set<string>
): boolean {
  if (!q.enabled) return false;
  if (!Array.isArray(q.ceremonyIds) || q.ceremonyIds.length === 0) return true;
  if (attendedIds.size === 0) return false;
  return q.ceremonyIds.some((cid) => attendedIds.has(String(cid)));
}

function chunkArray<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

export function RoyalHaveliRsvpWizard({
  model,
  mode = 'verified',
  onSubmitRsvp,
  onSavedSuccess,
  onAlreadySubmittedConflict,
}: RoyalHaveliRsvpWizardProps) {
  const rsvpableCeremonies = useMemo(
    () => model.allVisibleCeremonies.filter((c) => !c.skipRsvp),
    [model.allVisibleCeremonies]
  );

  const primaryMember = model.members[0];
  const wasInitiallyCompleted = useMemo(() => {
    const st = String(model.householdRsvpStatus || 'pending');
    return (
      mode === 'verified' &&
      (st === 'confirmed' ||
        st === 'partial' ||
        st === 'attending' ||
        st === 'declined' ||
        st === 'maybe')
    );
  }, [model.householdRsvpStatus, mode]);

  const [overallDecision, setOverallDecision] = useState<
    'attending' | 'maybe' | 'declined' | null
  >(() => {
    const st = String(model.householdRsvpStatus || 'pending');
    if (st === 'confirmed' || st === 'partial' || st === 'attending') return 'attending';
    if (st === 'maybe') return 'maybe';
    if (st === 'declined') return 'declined';
    return null;
  });

  const [memberDrafts, setMemberDrafts] = useState<
    Record<
      string,
      {
        status: 'attending' | 'maybe' | 'declined';
        ceremonies: Record<string, 'attending' | 'maybe' | 'declined'>;
        meal: string;
        beverage: string;
        wheelchair: boolean;
        crib: boolean;
      }
    >
  >(() => {
    const out: Record<
      string,
      {
        status: 'attending' | 'maybe' | 'declined';
        ceremonies: Record<string, 'attending' | 'maybe' | 'declined'>;
        meal: string;
        beverage: string;
        wheelchair: boolean;
        crib: boolean;
      }
    > = {};
    for (const m of model.members) {
      const hasAnyAttend = Object.values(m.ceremonyRsvps).some((st) => st === 'attending');
      const hasAnyMaybe = Object.values(m.ceremonyRsvps).some((st) => st === 'maybe');
      const hasAnyRsvp = Object.values(m.ceremonyRsvps).some((st) => st !== 'pending');
      const initCer: Record<string, 'attending' | 'maybe' | 'declined'> = {};
      for (const c of rsvpableCeremonies) {
        const cur = m.ceremonyRsvps[c.id];
        initCer[c.id] =
          cur === 'declined' ? 'declined' : cur === 'maybe' ? 'maybe' : 'attending';
      }
      out[m.memberId] = {
        status: hasAnyAttend
          ? 'attending'
          : hasAnyMaybe
            ? 'maybe'
            : hasAnyRsvp
              ? 'declined'
              : 'attending',
        ceremonies: initCer,
        meal: m.dietaryTags[0] || model.mealTagOptions[0] || 'Veg',
        beverage: m.beverageChoice || '',
        wheelchair: m.accessibilityTags.some((t) => /wheelchair|mobility|senior/i.test(t)),
        crib: m.accessibilityTags.some((t) => /crib|baby/i.test(t)),
      };
    }
    return out;
  });

  const [answers, setAnswers] = useState<Record<string, string | boolean | string[]>>(
    () => ({ ...(primaryMember?.rsvpAnswers || {}) })
  );
  const [needsRoom, setNeedsRoom] = useState(model.needsRoom);
  const [needsPickup, setNeedsPickup] = useState(model.needsPickup);
  const [earlyArrival, setEarlyArrival] = useState(model.earlyArrivalRequested);
  const [lateCheckout, setLateCheckout] = useState(model.lateCheckoutRequested);
  const [travelMode, setTravelMode] = useState<'flight' | 'train' | 'road'>(() => {
    const leg = primaryMember?.travelLegs?.find((l) => l.direction === 'arrival');
    if (leg?.mode === 'train') return 'train';
    if (leg?.mode === 'road' || leg?.mode === 'bus') return 'road';
    return 'flight';
  });
  const [carrierCode, setCarrierCode] = useState(
    () => primaryMember?.travelLegs?.find((l) => l.direction === 'arrival')?.carrierCode || ''
  );
  const [originCity, setOriginCity] = useState(
    () => primaryMember?.travelLegs?.find((l) => l.direction === 'arrival')?.originCity || ''
  );
  const [arrivalTimeInput, setArrivalTimeInput] = useState(() => {
    const raw = primaryMember?.travelLegs?.find((l) => l.direction === 'arrival')?.arrivalTime;
    return raw ? formatIsoToDatetimeLocalInTz(raw, model.venueTimezone) : '';
  });
  const [departureMode, setDepartureMode] = useState<'flight' | 'train' | 'bus' | 'road'>(() => {
    const leg = primaryMember?.travelLegs?.find((l) => l.direction === 'departure');
    return (leg?.mode as 'flight' | 'train' | 'bus' | 'road') || 'flight';
  });
  const [departureCarrierCode, setDepartureCarrierCode] = useState(
    () => primaryMember?.travelLegs?.find((l) => l.direction === 'departure')?.carrierCode || ''
  );
  const [departureTimeInput, setDepartureTimeInput] = useState(() => {
    const raw = primaryMember?.travelLegs?.find((l) => l.direction === 'departure')?.departureTime;
    return raw ? formatIsoToDatetimeLocalInTz(raw, model.venueTimezone) : '';
  });
  const [pendingTicketUploads, setPendingTicketUploads] = useState<
    Array<{ storageKey: string; fileName: string; mimeType: string; direction: 'arrival' | 'departure' | 'roundtrip' }>
  >([]);
  const [uploadingTicket, setUploadingTicket] = useState(false);
  const [ticketScanNotice, setTicketScanNotice] = useState<string | null>(null);
  const [songRequest, setSongRequest] = useState(model.songRequest);
  const [danceOptIn, setDanceOptIn] = useState(model.sangeetPerformanceOptIn);
  const [danceNote, setDanceNote] = useState(model.sangeetPerformanceNote);
  const [blessingNote, setBlessingNote] = useState(model.declineBlessingNote);

  const [stepIndex, setStepIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(() => {
    const st = String(model.householdRsvpStatus || 'pending');
    return (
      mode === 'verified' &&
      (st === 'confirmed' ||
        st === 'partial' ||
        st === 'attending' ||
        st === 'declined' ||
        st === 'maybe')
    );
  });
  const [editing, setEditing] = useState(!completed);

  // Optional Check-In ID state (Option 1 write-only upload + DPDP consent + Skip / Send Later)
  const [idDocType, setIdDocType] = useState<
    'aadhaar_masked' | 'passport' | 'driving_license' | 'voter_id'
  >('aadhaar_masked');
  const [idConsentAccepted, setIdConsentAccepted] = useState(false);
  const [idMaskTarget, setIdMaskTarget] = useState<{
    memberId: string;
    memberName: string;
    file: File;
  } | null>(null);
  const [idUploadingMemberId, setIdUploadingMemberId] = useState<string | null>(null);
  const [idUploadedMembers, setIdUploadedMembers] = useState<Record<string, boolean>>({});
  const [idStepError, setIdStepError] = useState<string | null>(null);

  const attendedCeremonyIds = useMemo(() => {
    const ids = new Set<string>();
    if (overallDecision !== 'attending') return ids;
    for (const m of model.members) {
      const d = memberDrafts[m.memberId];
      if (!d || d.status === 'declined') continue;
      for (const c of rsvpableCeremonies) {
        if ((d.ceremonies[c.id] || 'attending') !== 'declined') {
          ids.add(c.id);
        }
      }
    }
    return ids;
  }, [memberDrafts, model.members, rsvpableCeremonies, overallDecision]);

  const anyMemberAttending = overallDecision === 'attending' && attendedCeremonyIds.size > 0;
  const attendingSangeet = rsvpableCeremonies.some(
    (c) =>
      attendedCeremonyIds.has(c.id) &&
      (c.phaseKey === 'sangeet' || /sangeet|cocktail|dance/i.test(c.title))
  );

  const enabledQuestions = useMemo(() => {
    const standardHidden = new Set(['song_request', 'wheelchair_need', 'crib_need']);
    return [...(model.rsvpConfig.questions || [])]
      .filter((q) => !standardHidden.has(q.key) && isQuestionScopedToAttended(q, attendedCeremonyIds))
      .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0));
  }, [model.rsvpConfig.questions, attendedCeremonyIds]);

  const steps: WizardStepDef[] = useMemo(() => {
    const out: WizardStepDef[] = [
      {
        id: 'intent',
        title: 'Will You Attend the Wedding?',
        subtitle:
          model.members.length > 1
            ? `Responding for ${model.members.map((m) => m.fullName.split(' ')[0]).join(', ')}`
            : `We would be honoured by your presence`,
        questions: [],
      },
    ];

    if (overallDecision === 'attending') {
      const attQuestions = enabledQuestions.filter((q) => (q.pageGroup || 'attendance') === 'attendance');
      const dietQuestions = enabledQuestions.filter((q) => q.pageGroup === 'dietary');
      const travelQuestions = enabledQuestions.filter((q) => q.pageGroup === 'travel_stay');

      const attChunks = chunkArray(attQuestions, 2);
      out.push({
        id: 'attendance',
        title: 'Family Members & Celebrations',
        subtitle: 'Select who from the family is joining and confirm each ceremony.',
        questions: attChunks[0] || [],
      });

      attChunks.slice(1).forEach((chunk, idx) => {
        out.push({
          id: `extra_${idx}`,
          title: 'Additional Ceremony Details',
          subtitle: 'A few quick preferences for the celebrations.',
          questions: chunk,
        });
      });

      if (anyMemberAttending) {
        const dietChunks = chunkArray(dietQuestions, 2);
        out.push({
          id: 'dietary',
          title: 'Dining, Beverages & Comfort',
          subtitle: 'Choose Veg / Non-Veg / Jain meal preferences and comfort support.',
          questions: dietChunks[0] || [],
        });
        dietChunks.slice(1).forEach((chunk, idx) => {
          out.push({
            id: `extra_${100 + idx}`,
            title: 'Hospitality Preferences',
            subtitle: 'Additional preferences for your hosts & catering team.',
            questions: chunk,
          });
        });

        const showStaySection =
          model.rsvpFieldPolicy.showStayNeeded ||
          model.rsvpFieldPolicy.showTravelArrival ||
          travelQuestions.length > 0 ||
          attendingSangeet ||
          model.rsvpConfig.songRequestEnabled ||
          model.rsvpConfig.allowDanceOptIn;
        if (showStaySection) {
          const travelChunks = chunkArray(travelQuestions, 2);
          out.push({
            id: 'travel_stay',
            title: 'Travel, Stay & Sangeet Notes',
            subtitle: 'Help our concierge arrange seamless transfers, rooms & music.',
            questions: travelChunks[0] || [],
          });
          travelChunks.slice(1).forEach((chunk, idx) => {
            out.push({
              id: `extra_${200 + idx}`,
              title: 'Concierge Requests',
              subtitle: 'Just a couple more details for our hospitality desk.',
              questions: chunk,
            });
          });
        }

        out.push({
          id: 'id_checkin',
          title: 'Express Hotel Check-In ID (Optional)',
          subtitle:
            'Optionally attach masked photo IDs for faster venue check-in, or simply skip and share later.',
          questions: [],
        });
      }
    }

    out.push({
      id: 'confirm',
      title:
        overallDecision === 'declined'
          ? 'Warm Blessings & Wishes'
          : overallDecision === 'maybe'
            ? 'Tentative Note & Submit'
            : 'Blessings & Final Seal',
      subtitle:
        overallDecision === 'declined'
          ? 'Share heartfelt blessings for the couple before sending your response.'
          : overallDecision === 'maybe'
            ? 'Leave an optional note for our family — you can update anytime via mobile verification.'
            : 'Leave a heartfelt note for the couple and seal your family response.',
      questions: [],
    });
    return out;
  }, [
    overallDecision,
    enabledQuestions,
    anyMemberAttending,
    attendingSangeet,
    model.guestOrigin,
    model.rsvpConfig.songRequestEnabled,
    model.rsvpConfig.allowDanceOptIn,
    model.members,
  ]);

  const safeStepIdx = Math.min(stepIndex, Math.max(0, steps.length - 1));
  const currentStep = steps[safeStepIdx];

  const giftPolicyBannerText = useMemo(() => {
    const p = model.rsvpConfig.giftPolicy;
    if (p === 'blessings_only') return 'Your presence & blessings are the only gift we seek.';
    if (p === 'no_boxed_gifts') return 'Kindly no boxed gifts — your warm blessings mean the world.';
    if (p === 'custom' && model.rsvpConfig.giftPolicyNote) return model.rsvpConfig.giftPolicyNote;
    return '';
  }, [model.rsvpConfig.giftPolicy, model.rsvpConfig.giftPolicyNote]);

  const renderDynamicQuestion = (q: RoyalHaveliRsvpQuestion) => {
    const val = answers[q.key];
    return (
      <div
        key={q.key}
        className="rounded-2xl p-4 bg-[#FAF5EB] border border-[#C69749]/35 space-y-2.5"
      >
        <div>
          <p className="text-sm font-semibold text-[#2E1402]">
            {q.label}
            {q.required && <span className="text-[#8B1E24] ml-1">*</span>}
          </p>
          {q.helperText && <p className="text-[11px] text-[#6B4E4F] mt-0.5">{q.helperText}</p>}
        </div>

        {q.type === 'boolean' && (
          <div className="flex gap-2">
            {[
              { label: 'Yes', v: true },
              { label: 'No', v: false },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => setAnswers((prev) => ({ ...prev, [q.key]: opt.v }))}
                className={`min-h-[38px] px-5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                  val === opt.v
                    ? 'bg-[#8B1E24] text-[#FFFDF7]'
                    : 'bg-[#FFFDF9] border border-[#C69749]/45 text-[#3C2F2F]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {q.type === 'text' && (
          <input
            type="text"
            value={typeof val === 'string' ? val : ''}
            onChange={(e) => setAnswers((prev) => ({ ...prev, [q.key]: e.target.value }))}
            placeholder="Write your response..."
            className="w-full min-h-[42px] rounded-xl px-3.5 text-sm bg-[#FFFDF9] border border-[#C69749]/45 text-[#2E1402] focus:outline-none focus:border-[#8B1E24]"
          />
        )}

        {q.type === 'single_choice' && (
          <div className="flex flex-wrap gap-2">
            {(q.options || []).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setAnswers((prev) => ({ ...prev, [q.key]: opt }))}
                className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                  val === opt
                    ? 'bg-[#8B1E24] text-[#FFFDF7]'
                    : 'bg-[#FFFDF9] border border-[#C69749]/45 text-[#3C2F2F]'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        )}

        {q.type === 'multi_choice' && (
          <div className="flex flex-wrap gap-2">
            {(q.options || []).map((opt) => {
              const arr = Array.isArray(val) ? val : [];
              const active = arr.includes(opt);
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    const nextArr = active ? arr.filter((x) => x !== opt) : [...arr, opt];
                    setAnswers((prev) => ({ ...prev, [q.key]: nextArr }));
                  }}
                  className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#8B1E24] text-[#FFFDF7]'
                      : 'bg-[#FFFDF9] border border-[#C69749]/45 text-[#3C2F2F]'
                  }`}
                >
                  {active && <Check className="w-3 h-3" />}
                  <span>{opt}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const validateCurrentStep = (): boolean => {
    if (currentStep.id === 'intent' && !overallDecision) {
      setError('Please select Yes, Not Sure, or No before continuing.');
      return false;
    }
    for (const q of currentStep.questions) {
      if (!q.required) continue;
      const v = answers[q.key];
      const empty =
        v === undefined ||
        v === '' ||
        (Array.isArray(v) && v.length === 0);
      if (empty) {
        setError(`Please answer "${q.label}" before continuing.`);
        return false;
      }
    }
    setError(null);
    return true;
  };

  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateCurrentStep()) return;
    setSaving(true);
    setError(null);
    try {
      const submitMode: 'attending' | 'maybe' | 'declined' =
        overallDecision === 'declined'
          ? 'declined'
          : overallDecision === 'maybe'
            ? 'maybe'
            : anyMemberAttending
              ? 'attending'
              : 'declined';

      const hasArrivalTravel = Boolean(carrierCode.trim() || originCity.trim() || arrivalTimeInput);
      const hasDepartureTravel = Boolean(departureCarrierCode.trim() || departureTimeInput);
      const collectedLegs: Array<{
        direction: 'arrival' | 'departure';
        mode: 'flight' | 'train' | 'bus' | 'road';
        carrierCode?: string;
        arrivalTime?: string;
        departureTime?: string;
        originCity?: string;
      }> = [];
      if (hasArrivalTravel) {
        collectedLegs.push({
          direction: 'arrival',
          mode: travelMode,
          ...(carrierCode.trim() ? { carrierCode: carrierCode.trim() } : {}),
          ...(originCity.trim() ? { originCity: originCity.trim() } : {}),
          ...(arrivalTimeInput ? { arrivalTime: new Date(arrivalTimeInput).toISOString() } : {}),
        });
      }
      if (hasDepartureTravel) {
        collectedLegs.push({
          direction: 'departure',
          mode: departureMode,
          ...(departureCarrierCode.trim() ? { carrierCode: departureCarrierCode.trim() } : {}),
          ...(departureTimeInput ? { departureTime: new Date(departureTimeInput).toISOString() } : {}),
        });
      }
      const travelLegsToSave = collectedLegs.length > 0 ? collectedLegs : undefined;

      const memberUpdates = model.members.map((m, idx) => {
        const d = memberDrafts[m.memberId];
        const overall =
          submitMode === 'declined'
            ? 'declined'
            : submitMode === 'maybe'
              ? 'maybe'
              : d?.status || 'attending';
        const ceremonyRsvps = rsvpableCeremonies.map((c) => {
          const per = d?.ceremonies?.[c.id] || 'attending';
          const status: 'attending' | 'maybe' | 'declined' =
            overall === 'declined'
              ? 'declined'
              : overall === 'maybe'
                ? 'maybe'
                : per;
          return { ceremonyId: c.id, status };
        });
        const accTags: string[] = [];
        if (d?.wheelchair) accTags.push('Wheelchair / Senior Support');
        if (d?.crib) accTags.push('Baby Crib');
        return {
          memberId: m.memberId,
          ceremonyRsvps,
          dietaryTags: d?.meal ? [d.meal] : m.dietaryTags,
          accessibilityTags: accTags,
          ...(d?.beverage ? { beverageChoice: d.beverage } : {}),
          rsvpAnswers: idx === 0 ? answers : m.rsvpAnswers,
          ...(idx === 0 && travelLegsToSave ? { travelLegs: travelLegsToSave } : {}),
        };
      });

      const anyMaybe = memberUpdates.some((mu) =>
        mu.ceremonyRsvps.some((cr) => cr.status === 'maybe')
      );

      await onSubmitRsvp({
        mode:
          submitMode === 'declined'
            ? 'declined'
            : submitMode === 'maybe'
              ? 'maybe'
              : anyMemberAttending
                ? 'attending'
                : anyMaybe
                  ? 'maybe'
                  : 'declined',
        submittedByMemberId: model.recipientMemberId,
        declineBlessingNote: blessingNote.trim() || undefined,
        ...(submitMode === 'attending' && model.rsvpConfig.songRequestEnabled
          ? { songRequest: songRequest.trim() }
          : {}),
        ...(submitMode === 'attending' && model.rsvpConfig.allowDanceOptIn
          ? {
              sangeetPerformanceOptIn: danceOptIn,
              sangeetPerformanceNote: danceNote.trim(),
            }
          : {}),
        ...(submitMode === 'attending'
          ? {
              needsRoom,
              needsPickup,
              earlyArrivalRequested: earlyArrival,
              lateCheckoutRequested: lateCheckout,
              applyFirstTravelToAllMembers: Boolean(travelLegsToSave),
              ...(pendingTicketUploads.length > 0 ? { pendingTickets: pendingTicketUploads } : {}),
            }
          : {}),
        memberUpdates,
      });
      setCompleted(true);
      setEditing(false);
      onSavedSuccess?.();
    } catch (err: unknown) {
      if (
        err instanceof WeddingApiError &&
        (err.code === 'RSVP_ALREADY_SUBMITTED_OTP_REQUIRED' || err.status === 409)
      ) {
        onAlreadySubmittedConflict?.();
        return;
      }
      setError(err instanceof Error ? err.message : 'Unable to seal your RSVP right now.');
    } finally {
      setSaving(false);
    }
  };

  if (completed && !editing) {
    const confirmedCeremonies = rsvpableCeremonies.filter((c) => attendedCeremonyIds.has(c.id));
    return (
      <div className="relative rounded-[28px] bg-[#FFFDF9] border border-[#C69749]/55 ring-1 ring-inset ring-[#C69749]/25 p-6 sm:p-8 shadow-[0_24px_60px_-24px_rgba(46,20,2,0.3)] space-y-5 text-center">
        {model.isVerified && (
          <div className="rounded-xl px-4 py-2 bg-[#FAF5EB] border border-[#C69749]/40 text-xs font-medium text-[#5E4229]">
            Your family&apos;s RSVP was already submitted by{' '}
            <strong className="text-[#2E1402]">{model.rsvpSubmittedByName || 'your family'}</strong> —
            Review or Update below.
          </div>
        )}
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#8B1E24] text-[#FFFDF7] shadow-md mx-auto">
          <Check className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <p className="rh-font-display text-[11px] tracking-[0.22em] uppercase text-[#8B1E24] font-semibold">
            Royal Folio Sealed
          </p>
          <h3 className="rh-font-serif text-3xl font-semibold text-[#2E1402]">
            {model.householdGreetingName || 'Your Family RSVP is Confirmed'}
          </h3>
          <p className="text-sm text-[#6B4E4F]">
            {confirmedCeremonies.length > 0
              ? `Joyfully celebrating ${confirmedCeremonies.map((c) => c.title).join(', ')}.`
              : 'Your warm blessings and response have been recorded.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <a
            href={model.whatsappShareSummaryUrl}
            target="_blank"
            rel="noreferrer"
            className="min-h-[44px] px-5 rounded-full bg-[#065F46] text-white text-xs font-semibold inline-flex items-center gap-2 shadow-sm"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Share on WhatsApp</span>
          </a>
          {model.icsDownloadUrl && (
            <a
              href={model.icsDownloadUrl}
              target="_blank"
              rel="noreferrer"
              className="min-h-[44px] px-5 rounded-full bg-[#FAF5EB] border border-[#C69749]/50 text-[#2E1402] text-xs font-semibold inline-flex items-center gap-2"
            >
              <CalendarPlus className="w-4 h-4 text-[#8B1E24]" />
              <span>Save Itinerary (.ics)</span>
            </a>
          )}
          <button
            type="button"
            onClick={() => {
              setEditing(true);
              setStepIndex(0);
            }}
            className="min-h-[44px] px-5 rounded-full border border-[#8B1E24]/35 text-[#8B1E24] text-xs font-semibold hover:bg-[#8B1E24]/5 cursor-pointer"
          >
            Edit Responses
          </button>
        </div>
      </div>
    );
  }

  const pct = Math.round(((safeStepIdx + 1) / steps.length) * 100);
  const beverageOptions = (model.rsvpConfig.beverageConfig?.options || []).filter((o) => o.enabled);

  return (
    <form
      onSubmit={handleFinalSubmit}
      className="relative rounded-[28px] bg-[#FFFDF9] border border-[#C69749]/55 ring-1 ring-inset ring-[#C69749]/25 p-5 sm:p-8 shadow-[0_24px_60px_-24px_rgba(46,20,2,0.3)] space-y-6"
    >
      {/* Corner filigree accents */}
      <span aria-hidden="true" className="pointer-events-none absolute top-3 left-3 w-4 h-4 border-t border-l border-[#C69749]/70 rounded-tl-md" />
      <span aria-hidden="true" className="pointer-events-none absolute top-3 right-3 w-4 h-4 border-t border-r border-[#C69749]/70 rounded-tr-md" />
      <span aria-hidden="true" className="pointer-events-none absolute bottom-3 left-3 w-4 h-4 border-b border-l border-[#C69749]/70 rounded-bl-md" />
      <span aria-hidden="true" className="pointer-events-none absolute bottom-3 right-3 w-4 h-4 border-b border-r border-[#C69749]/70 rounded-br-md" />

      {/* Verified Already-Submitted Banner (Addition 2) */}
      {wasInitiallyCompleted && (
        <div className="rounded-xl px-4 py-2.5 bg-[#FAF5EB] border border-[#C69749]/45 text-xs font-medium text-[#5E4229] text-center">
          Your family&apos;s RSVP was already submitted by{' '}
          <strong className="text-[#2E1402]">{model.rsvpSubmittedByName || 'your family'}</strong> —
          Review or Update below.
        </div>
      )}

      {/* Progress & Folio Header */}
      <div className="space-y-3 border-b border-[#C69749]/25 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rh-font-display text-[11px] tracking-[0.22em] uppercase text-[#8B1E24] font-semibold weds-tabular">
            Step {String(safeStepIdx + 1).padStart(2, '0')} of {String(steps.length).padStart(2, '0')}
            {model.recipientDisplayName || model.householdGreetingName
              ? ` · ${model.recipientDisplayName || model.householdGreetingName}`
              : ''}
          </span>
          <span className="px-3 py-1 rounded-full bg-[#FAF5EB] border border-[#C69749]/45 text-[11px] font-semibold text-[#5E4229] weds-tabular">
            Seat Cap: {model.invitedSeatCap}
          </span>
        </div>

        <div className="w-full h-1 rounded-full bg-[#EBDDC0]/60 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#8B1E24] to-[#C69749] transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        <div>
          <h2 className="rh-font-serif text-2xl sm:text-3xl font-semibold text-[#2E1402]">
            {currentStep.title}
          </h2>
          <p className="text-xs sm:text-sm text-[#6B4E4F] mt-0.5">{currentStep.subtitle}</p>
        </div>
      </div>

      {/* STEP 1 — OVERALL ATTENDANCE INTENT (`Yes` / `Not Sure` / `No`) */}
      {currentStep.id === 'intent' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            {
              key: 'attending' as const,
              title: 'Yes, Attending',
              desc: 'Select family members, meals, travel & ceremonies',
              Icon: CheckCircle2,
            },
            {
              key: 'maybe' as const,
              title: 'Not Sure Yet',
              desc: 'Still confirming plans — leave a quick note for us',
              Icon: HelpCircle,
            },
            {
              key: 'declined' as const,
              title: 'No, Unable to Attend',
              desc: 'Send warm blessings to the couple from afar',
              Icon: XCircle,
            },
          ].map(({ key, title, desc, Icon }) => {
            const active = overallDecision === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setOverallDecision(key);
                  setError(null);
                }}
                className={`text-left rounded-2xl p-4 border transition-all cursor-pointer space-y-2 ${
                  active
                    ? key === 'declined'
                      ? 'bg-[#3C2F2F] text-[#FFFDF7] border-[#3C2F2F] shadow-md'
                      : 'bg-[#8B1E24] text-[#FFFDF7] border-[#8B1E24] shadow-md'
                    : 'bg-[#FAF5EB] border-[#C69749]/40 text-[#2E1402] hover:border-[#C69749]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <Icon
                    strokeWidth={1.6}
                    className={`w-5 h-5 ${
                      active ? 'text-[#E5C787]' : key === 'declined' ? 'text-[#6B4E4F]' : 'text-[#8B1E24]'
                    }`}
                  />
                  {active && (
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/15">
                      Selected
                    </span>
                  )}
                </div>
                <p className="rh-font-serif text-lg font-semibold leading-snug">{title}</p>
                <p className={`text-xs leading-relaxed ${active ? 'text-[#FAF5EB]/85' : 'text-[#6B4E4F]'}`}>
                  {desc}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {/* STEP 2 — FAMILY MEMBERS & CEREMONIES */}
      {currentStep.id === 'attendance' && (
        <div className="space-y-4">
          {model.hasPrivateCeremoniesHidden && (
            <div className="rounded-xl px-3.5 py-2 bg-[#FAF5EB] border border-[#C69749]/40 text-[11.5px] text-[#5E4229]">
              Any private family ceremonies will unlock automatically after mobile number verification.
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {model.members.map((m) => {
              const d = memberDrafts[m.memberId];
              if (!d) return null;
              return (
                <div
                  key={m.memberId}
                  className="rounded-2xl p-4 bg-[#FAF5EB] border border-[#C69749]/35 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-base text-[#2E1402]">{m.fullName}</span>
                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          { val: 'attending', label: 'Joyfully Attending' },
                          ...(model.rsvpConfig.allowMaybeRsvp !== false
                            ? [{ val: 'maybe', label: 'Maybe' }]
                            : []),
                          { val: 'declined', label: 'Regret' },
                        ] as Array<{ val: 'attending' | 'maybe' | 'declined'; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() =>
                            setMemberDrafts((prev) => ({
                              ...prev,
                              [m.memberId]: { ...d, status: opt.val },
                            }))
                          }
                          className={`min-h-[34px] px-3 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                            d.status === opt.val
                              ? opt.val === 'declined'
                                ? 'bg-[#3C2F2F] text-[#FFFDF7]'
                                : 'bg-[#8B1E24] text-[#FFFDF7]'
                              : 'bg-[#FFFDF9] border border-[#C69749]/35 text-[#3C2F2F]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {d.status !== 'declined' && rsvpableCeremonies.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {rsvpableCeremonies.map((cer) => {
                        const cState = d.ceremonies[cer.id] || 'attending';
                        const isIn = cState !== 'declined';
                        return (
                          <button
                            key={cer.id}
                            type="button"
                            onClick={() =>
                              setMemberDrafts((prev) => ({
                                ...prev,
                                [m.memberId]: {
                                  ...d,
                                  ceremonies: {
                                    ...d.ceremonies,
                                    [cer.id]: isIn ? 'declined' : 'attending',
                                  },
                                },
                              }))
                            }
                            className={`min-h-[32px] px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
                              isIn
                                ? 'bg-[#8B1E24]/12 border border-[#8B1E24]/45 text-[#8B1E24] font-semibold'
                                : 'bg-black/5 border border-black/10 text-[#6B4E4F] line-through'
                            }`}
                          >
                            {isIn && <Check className="w-3 h-3" />}
                            <span>{cer.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {currentStep.questions.map(renderDynamicQuestion)}
        </div>
      )}

      {/* STEP 2 — DINING, BEVERAGES & ACCESSIBILITY */}
      {currentStep.id === 'dietary' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {model.members
              .filter((m) => memberDrafts[m.memberId]?.status !== 'declined')
              .map((m) => {
                const d = memberDrafts[m.memberId];
                if (!d) return null;
                return (
                  <div
                    key={m.memberId}
                    className="rounded-2xl p-4 bg-[#FAF5EB] border border-[#C69749]/35 space-y-3"
                  >
                    <p className="font-semibold text-sm text-[#2E1402] inline-flex items-center gap-1.5">
                      <Utensils className="w-3.5 h-3.5 text-[#8B1E24]" />
                      <span>{m.fullName}</span>
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {model.mealTagOptions.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            setMemberDrafts((prev) => ({
                              ...prev,
                              [m.memberId]: { ...d, meal: opt },
                            }))
                          }
                          className={`min-h-[32px] px-3 rounded-full text-[11px] font-semibold cursor-pointer ${
                            d.meal === opt
                              ? 'bg-[#C69749] text-[#24130B]'
                              : 'bg-[#FFFDF9] border border-[#C69749]/35 text-[#5E4229]'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>

                    {model.rsvpConfig.beverageConfig?.enabled && beverageOptions.length > 0 && (
                      <div className="pt-1.5 border-t border-[#C69749]/20 space-y-1.5">
                        <span className="text-[11px] font-medium text-[#6B4E4F] block">
                          {model.rsvpConfig.beverageConfig.label || 'Beverage Preference'}
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {beverageOptions.map((b) => (
                            <button
                              key={b.key}
                              type="button"
                              onClick={() =>
                                setMemberDrafts((prev) => ({
                                  ...prev,
                                  [m.memberId]: { ...d, beverage: b.label },
                                }))
                              }
                              className={`min-h-[30px] px-2.5 rounded-full text-[11px] cursor-pointer ${
                                d.beverage === b.label
                                  ? 'bg-[#8B1E24] text-[#FFFDF7] font-semibold'
                                  : 'bg-[#FFFDF9] border border-[#C69749]/30 text-[#5E4229]'
                              }`}
                            >
                              {b.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {(model.rsvpConfig.wheelchairToggleEnabled ||
                      model.rsvpConfig.cribToggleEnabled) && (
                      <div className="pt-1.5 border-t border-[#C69749]/20 flex flex-wrap gap-2">
                        {model.rsvpConfig.wheelchairToggleEnabled && (
                          <button
                            type="button"
                            onClick={() =>
                              setMemberDrafts((prev) => ({
                                ...prev,
                                [m.memberId]: { ...d, wheelchair: !d.wheelchair },
                              }))
                            }
                            className={`px-2.5 py-1 rounded-full text-[10.5px] font-medium border cursor-pointer ${
                              d.wheelchair
                                ? 'bg-[#8B1E24] text-[#FFFDF7] border-[#8B1E24]'
                                : 'bg-[#FFFDF9] border-[#C69749]/35 text-[#5E4229]'
                            }`}
                          >
                            Wheelchair / Senior Assist
                          </button>
                        )}
                        {model.rsvpConfig.cribToggleEnabled && (
                          <button
                            type="button"
                            onClick={() =>
                              setMemberDrafts((prev) => ({
                                ...prev,
                                [m.memberId]: { ...d, crib: !d.crib },
                              }))
                            }
                            className={`px-2.5 py-1 rounded-full text-[10.5px] font-medium border cursor-pointer ${
                              d.crib
                                ? 'bg-[#8B1E24] text-[#FFFDF7] border-[#8B1E24]'
                                : 'bg-[#FFFDF9] border-[#C69749]/35 text-[#5E4229]'
                            }`}
                          >
                            Baby Crib Needed
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
          {currentStep.questions.map(renderDynamicQuestion)}
        </div>
      )}

      {/* STEP 3 — TRAVEL, STAY & SANGEET */}
      {currentStep.id === 'travel_stay' && (
        <div className="space-y-4">
          {(model.rsvpFieldPolicy.showStayNeeded || model.rsvpFieldPolicy.showTravelArrival) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {model.rsvpFieldPolicy.showStayNeeded && (
              <div className="rounded-2xl p-4 bg-[#FAF5EB] border border-[#C69749]/35 space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#8B1E24]">
                  Hospitality Accommodation
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { k: 'yes', l: 'Need Room' },
                      { k: 'own_stay', l: 'Own Stay' },
                      { k: 'not_needed', l: 'Not Needed' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.k}
                      type="button"
                      onClick={() => setNeedsRoom(opt.k)}
                      className={`min-h-[34px] px-3 rounded-full text-[11px] font-semibold cursor-pointer ${
                        needsRoom === opt.k
                          ? 'bg-[#8B1E24] text-[#FFFDF7]'
                          : 'bg-[#FFFDF9] border border-[#C69749]/40 text-[#3C2F2F]'
                      }`}
                    >
                      {opt.l}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEarlyArrival((v) => !v)}
                    className={`px-2.5 py-1 rounded-full text-[10.5px] font-medium border cursor-pointer ${
                      earlyArrival
                        ? 'bg-[#C69749] text-[#24130B] border-[#C69749] font-semibold'
                        : 'bg-[#FFFDF9] border-[#C69749]/35 text-[#5E4229]'
                    }`}
                  >
                    Early Check-In
                  </button>
                  <button
                    type="button"
                    onClick={() => setLateCheckout((v) => !v)}
                    className={`px-2.5 py-1 rounded-full text-[10.5px] font-medium border cursor-pointer ${
                      lateCheckout
                        ? 'bg-[#C69749] text-[#24130B] border-[#C69749] font-semibold'
                        : 'bg-[#FFFDF9] border-[#C69749]/35 text-[#5E4229]'
                    }`}
                  >
                    Late Check-Out
                  </button>
                </div>
              </div>
              )}

              {model.rsvpFieldPolicy.showTravelArrival && (
              <div className="rounded-2xl p-4 bg-[#FAF5EB] border border-[#C69749]/35 space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#8B1E24] inline-flex items-center gap-1.5">
                  <Plane className="w-3.5 h-3.5" />
                  <span>Airport / Station Pickup</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { k: 'yes', l: 'Request Pickup' },
                      { k: 'self_arranged', l: 'Self-Arranged' },
                      { k: 'not_needed', l: 'Not Needed' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.k}
                      type="button"
                      onClick={() => setNeedsPickup(opt.k)}
                      className={`min-h-[34px] px-3 rounded-full text-[11px] font-semibold cursor-pointer ${
                        needsPickup === opt.k
                          ? 'bg-[#8B1E24] text-[#FFFDF7]'
                          : 'bg-[#FFFDF9] border border-[#C69749]/40 text-[#3C2F2F]'
                      }`}
                    >
                      {opt.l}
                    </button>
                  ))}
                </div>
                {needsPickup === 'yes' && (
                  <div className="space-y-2.5 pt-1">
                    {model.rsvpFieldPolicy.allowTicketUploadInRsvp && (
                      <div className="rounded-xl bg-[#FFFDF9] border border-dashed border-[#C69749]/60 p-2.5 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-[#2E1402]">
                            Upload Ticket Photo or PDF
                          </span>
                          <label className="min-h-[34px] px-3 rounded-full bg-[#8B1E24] text-[#FFFDF7] text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#70161B]">
                            <Upload className="w-3 h-3" />
                            <span>{uploadingTicket ? 'Scanning…' : 'Upload & Auto-Fill'}</span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp,application/pdf"
                              disabled={uploadingTicket}
                              className="sr-only"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                if (!file) return;
                                setUploadingTicket(true);
                                setTicketScanNotice(null);
                                try {
                                  const res = await uploadAndScanRoyalHaveliTicket({
                                    slug: model.slug,
                                    accessToken: model.accessToken,
                                    isVerified: model.isVerified,
                                    aiOcrEnabled: model.aiOcrEnabled,
                                    file,
                                  });
                                  const dir: 'arrival' | 'departure' | 'roundtrip' =
                                    res.tickets.length > 1
                                      ? 'roundtrip'
                                      : res.tickets[0]?.direction === 'departure'
                                      ? 'departure'
                                      : 'arrival';
                                  setPendingTicketUploads((prev) => [
                                    ...prev.slice(-3),
                                    {
                                      storageKey: res.storageKey,
                                      fileName: res.fileName,
                                      mimeType: res.mimeType,
                                      direction: dir,
                                    },
                                  ]);
                                  const arr = res.tickets.find((tk) => tk.direction !== 'departure');
                                  const dep = res.tickets.find((tk) => tk.direction === 'departure');
                                  if (arr) {
                                    if (arr.mode === 'train') setTravelMode('train');
                                    else if (arr.mode === 'bus' || arr.mode === 'road') setTravelMode('road');
                                    else setTravelMode('flight');
                                    if (arr.carrierCode) setCarrierCode(arr.carrierCode);
                                    if (arr.originCity) setOriginCity(arr.originCity);
                                    if (arr.arrivalAtUtc) {
                                      setArrivalTimeInput(
                                        formatIsoToDatetimeLocalInTz(arr.arrivalAtUtc, model.venueTimezone)
                                      );
                                    }
                                  }
                                  if (dep) {
                                    if (dep.mode) setDepartureMode(dep.mode);
                                    if (dep.carrierCode) setDepartureCarrierCode(dep.carrierCode);
                                    if (dep.departureAtUtc) {
                                      setDepartureTimeInput(
                                        formatIsoToDatetimeLocalInTz(dep.departureAtUtc, model.venueTimezone)
                                      );
                                    }
                                  }
                                  setTicketScanNotice(
                                    res.detected
                                      ? `Auto-filled from "${res.fileName}". Review or edit below.`
                                      : `Attached "${res.fileName}". Enter flight timing below if needed.`
                                  );
                                } catch (uploadErr: any) {
                                  setTicketScanNotice(
                                    uploadErr?.message || 'Ticket uploaded failed; please type timing below.'
                                  );
                                } finally {
                                  setUploadingTicket(false);
                                }
                              }}
                            />
                          </label>
                        </div>
                        {ticketScanNotice && (
                          <p className="text-[11px] font-medium text-[#065F46]">{ticketScanNotice}</p>
                        )}
                        <p className="text-[10.5px] text-[#6B4E4F]">
                          Or share your ticket photo/PDF directly on our wedding WhatsApp anytime.
                        </p>
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-1.5">
                      <select
                        value={travelMode}
                        onChange={(e) =>
                          setTravelMode(e.target.value as 'flight' | 'train' | 'road')
                        }
                        className="h-9 rounded-xl bg-[#FFFDF9] border border-[#C69749]/40 px-2 text-xs"
                      >
                        <option value="flight">Flight</option>
                        <option value="train">Train</option>
                        <option value="road">Bus / Road</option>
                      </select>
                      <input
                        type="text"
                        value={carrierCode}
                        onChange={(e) => setCarrierCode(e.target.value)}
                        placeholder="6E-512"
                        className="h-9 rounded-xl bg-[#FFFDF9] border border-[#C69749]/40 px-2.5 text-xs"
                      />
                      <input
                        type="text"
                        value={originCity}
                        onChange={(e) => setOriginCity(e.target.value)}
                        placeholder="Origin City"
                        className="h-9 rounded-xl bg-[#FFFDF9] border border-[#C69749]/40 px-2.5 text-xs"
                      />
                      <input
                        type="datetime-local"
                        value={arrivalTimeInput}
                        onChange={(e) => setArrivalTimeInput(e.target.value)}
                        className="col-span-3 h-9 rounded-xl bg-[#FFFDF9] border border-[#C69749]/40 px-2.5 text-xs"
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-[#C69749]/25">
                      <span className="col-span-3 text-[10.5px] font-semibold text-[#5E4229]">
                        Return / Departure (Optional)
                      </span>
                      <select
                        value={departureMode}
                        onChange={(e) =>
                          setDepartureMode(e.target.value as 'flight' | 'train' | 'bus' | 'road')
                        }
                        className="h-9 rounded-xl bg-[#FFFDF9] border border-[#C69749]/40 px-2 text-xs"
                      >
                        <option value="flight">Flight</option>
                        <option value="train">Train</option>
                        <option value="bus">Bus</option>
                        <option value="road">Road</option>
                      </select>
                      <input
                        type="text"
                        value={departureCarrierCode}
                        onChange={(e) => setDepartureCarrierCode(e.target.value)}
                        placeholder="Return e.g. AI-472"
                        className="col-span-2 h-9 rounded-xl bg-[#FFFDF9] border border-[#C69749]/40 px-2.5 text-xs"
                      />
                      <input
                        type="datetime-local"
                        value={departureTimeInput}
                        onChange={(e) => setDepartureTimeInput(e.target.value)}
                        className="col-span-3 h-9 rounded-xl bg-[#FFFDF9] border border-[#C69749]/40 px-2.5 text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>
              )}
            </div>
          )}

          {(attendingSangeet || model.rsvpConfig.songRequestEnabled || model.rsvpConfig.allowDanceOptIn) && (
            <div className="rounded-2xl p-4 bg-[#FAF5EB] border border-[#C69749]/35 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#8B1E24] inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Sangeet &amp; Music Moments</span>
              </p>
              {model.rsvpConfig.songRequestEnabled && (
                <input
                  type="text"
                  value={songRequest}
                  onChange={(e) => setSongRequest(e.target.value)}
                  placeholder="Request your favourite track for Sangeet / DJ..."
                  className="w-full min-h-[42px] rounded-xl px-3.5 text-sm bg-[#FFFDF9] border border-[#C69749]/45 text-[#2E1402] focus:outline-none focus:border-[#8B1E24]"
                />
              )}
              {model.rsvpConfig.allowDanceOptIn && (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setDanceOptIn((v) => !v)}
                    className={`min-h-[36px] px-4 rounded-full text-xs font-semibold border cursor-pointer ${
                      danceOptIn
                        ? 'bg-[#8B1E24] text-[#FFFDF7] border-[#8B1E24]'
                        : 'bg-[#FFFDF9] border-[#C69749]/40 text-[#3C2F2F]'
                    }`}
                  >
                    {danceOptIn ? 'Performing on Sangeet Night' : '+ Count us in for a Sangeet Dance'}
                  </button>
                  {danceOptIn && (
                    <input
                      type="text"
                      value={danceNote}
                      onChange={(e) => setDanceNote(e.target.value)}
                      placeholder="Track / performer names for the choreographer..."
                      className="w-full min-h-[40px] rounded-xl px-3 text-xs bg-[#FFFDF9] border border-[#C69749]/40"
                    />
                  )}
                </div>
              )}
            </div>
          )}

          {currentStep.questions.map(renderDynamicQuestion)}
        </div>
      )}

      {/* OVERFLOW CUSTOM QUESTIONS PAGE */}
      {currentStep.id.startsWith('extra_') && (
        <div className="space-y-3">{currentStep.questions.map(renderDynamicQuestion)}</div>
      )}

      {/* STEP 5 — OPTIONAL CHECK-IN ID / AADHAAR (Write-Only + Prominent Skip / Send Later) */}
      {currentStep.id === 'id_checkin' && (
        <div className="space-y-4">
          <div className="rounded-2xl p-4 bg-[#FAF5EB] border border-[#C69749]/40 space-y-3">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-5 h-5 text-[#065F46] shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs text-[#3C2F2F]">
                <p className="font-semibold text-[#2E1402]">
                  Hotel Check-In ID (Completely Optional)
                </p>
                <p className="text-[#6B4E4F] leading-relaxed">
                  You can black out sensitive digits right on this screen before uploading, or simply click{' '}
                  <strong>Skip / Send Later</strong> if you do not have an ID photo handy right now.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[11px] font-semibold text-[#5E4229]">Document Type:</span>
              {(
                [
                  { k: 'aadhaar_masked', l: 'Aadhaar (Masked)' },
                  { k: 'passport', l: 'Passport' },
                  { k: 'driving_license', l: 'Driving License' },
                  { k: 'voter_id', l: 'Voter ID' },
                ] as const
              ).map((doc) => (
                <button
                  key={doc.k}
                  type="button"
                  onClick={() => setIdDocType(doc.k)}
                  className={`min-h-[32px] px-3 rounded-full text-[11px] font-semibold cursor-pointer ${
                    idDocType === doc.k
                      ? 'bg-[#8B1E24] text-[#FFFDF7]'
                      : 'bg-[#FFFDF9] border border-[#C69749]/40 text-[#3C2F2F]'
                  }`}
                >
                  {doc.l}
                </button>
              ))}
            </div>

            <label className="flex items-start gap-2.5 pt-1 text-xs text-[#3C2F2F] cursor-pointer">
              <input
                type="checkbox"
                checked={idConsentAccepted}
                onChange={(e) => {
                  setIdConsentAccepted(e.target.checked);
                  setIdStepError(null);
                }}
                className="mt-0.5 w-4 h-4 rounded accent-[#8B1E24]"
              />
              <span className="leading-snug text-[#5E4229]">
                I consent to sharing masked photo ID solely for hotel room check-in (DPDP 2025 encrypted storage).
              </span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {model.members
              .filter((m) => memberDrafts[m.memberId]?.status !== 'declined')
              .map((m) => {
                const uploaded = Boolean(idUploadedMembers[m.memberId]);
                const uploading = idUploadingMemberId === m.memberId;
                return (
                  <div
                    key={m.memberId}
                    className="rounded-2xl p-3.5 bg-[#FAF5EB] border border-[#C69749]/35 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#2E1402] truncate">{m.fullName}</p>
                      <p className="text-[11px] text-[#6B4E4F]">
                        {uploaded ? 'ID uploaded securely' : 'Optional for check-in'}
                      </p>
                    </div>
                    {uploaded ? (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#065F46]/12 text-[#065F46] text-[11px] font-semibold shrink-0">
                        <Check className="w-3.5 h-3.5" />
                        <span>Uploaded</span>
                      </span>
                    ) : (
                      <label className="min-h-[36px] px-3.5 rounded-full bg-[#FFFDF9] border border-[#C69749]/55 text-[#2E1402] text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#FAF5EB] shrink-0">
                        <Upload className="w-3.5 h-3.5 text-[#8B1E24]" />
                        <span>{uploading ? 'Saving…' : 'Attach & Mask'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf"
                          className="hidden"
                          disabled={uploading}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.currentTarget.value = '';
                            if (!f) return;
                            if (!idConsentAccepted) {
                              setIdStepError(
                                'Please tick the DPDP consent box above first, or click Skip / Send Later.'
                              );
                              return;
                            }
                            setIdStepError(null);
                            setIdMaskTarget({
                              memberId: m.memberId,
                              memberName: m.fullName,
                              file: f,
                            });
                          }}
                        />
                      </label>
                    )}
                  </div>
                );
              })}
          </div>

          {idStepError && <p className="text-xs font-semibold text-[#8B1E24]">{idStepError}</p>}
        </div>
      )}

      {/* FINAL CONFIRMATION & BLESSINGS STEP */}
      {currentStep.id === 'confirm' && (
        <div className="space-y-4">
          {giftPolicyBannerText && (
            <div className="rounded-2xl p-3.5 bg-[#FAF5EB] border border-[#C69749]/45 flex items-center gap-2.5 text-xs font-medium text-[#5E4229]">
              <Heart className="w-4 h-4 text-[#8B1E24] shrink-0" />
              <span>{giftPolicyBannerText}</span>
            </div>
          )}
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#5E4229]">
              Warm Wishes or Special Hospitality Note (Optional)
            </span>
            <textarea
              rows={3}
              value={blessingNote}
              onChange={(e) => setBlessingNote(e.target.value)}
              placeholder={`Share blessings for ${model.partner1} & ${model.partner2} or note any food allergies...`}
              className="w-full rounded-2xl p-3.5 text-sm bg-[#FAF5EB] border border-[#C69749]/45 text-[#2E1402] focus:outline-none focus:border-[#8B1E24]"
            />
          </label>
        </div>
      )}

      {error && <p className="text-xs font-semibold text-[#8B1E24]">{error}</p>}

      {/* Navigation Footer */}
      <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#C69749]/25">
        {safeStepIdx > 0 ? (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setStepIndex((i) => Math.max(0, i - 1));
            }}
            className="min-h-[44px] px-4 rounded-full bg-[#FAF5EB] border border-[#C69749]/50 text-[#2E1402] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
        ) : (
          <span />
        )}

        {safeStepIdx < steps.length - 1 ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {currentStep.id === 'id_checkin' && (
              <button
                type="button"
                onClick={() => {
                  setIdStepError(null);
                  setStepIndex((i) => Math.min(steps.length - 1, i + 1));
                }}
                className="min-h-[46px] px-5 rounded-full bg-[#FAF5EB] border border-[#C69749]/60 text-[#2E1402] text-xs font-semibold hover:bg-[#F2E9D6] transition-colors cursor-pointer"
              >
                Skip / Send Later
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (!validateCurrentStep()) return;
                setStepIndex((i) => Math.min(steps.length - 1, i + 1));
              }}
              className="min-h-[46px] px-7 rounded-full bg-[#8B1E24] text-[#FFFDF7] text-xs font-semibold tracking-wider uppercase shadow-md hover:bg-[#70161B] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Continue</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="submit"
            disabled={saving}
            className="min-h-[48px] px-8 rounded-full bg-[#8B1E24] text-[#FFFDF7] text-xs font-bold tracking-wider uppercase shadow-md hover:bg-[#70161B] transition-colors inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Check className="w-4 h-4" />
            <span>{saving ? 'Sealing Folio…' : 'Seal & Confirm RSVP'}</span>
          </button>
        )}
      </div>

      {idMaskTarget && (
        <GuestIdMaskingModal
          file={idMaskTarget.file}
          memberName={idMaskTarget.memberName}
          documentTypeLabel={
            idDocType === 'aadhaar_masked'
              ? 'Aadhaar Card'
              : idDocType === 'passport'
                ? 'Passport'
                : idDocType === 'driving_license'
                  ? 'Driving License'
                  : 'Voter ID'
          }
          onCancel={() => setIdMaskTarget(null)}
          onConfirmMasked={async (maskedFile) => {
            const target = idMaskTarget;
            setIdMaskTarget(null);
            if (!target) return;
            setIdUploadingMemberId(target.memberId);
            setIdStepError(null);
            try {
              await uploadRoyalHaveliGuestIdDoc({
                slug: model.slug,
                accessToken: model.accessToken,
                isVerified: model.isVerified,
                memberId: target.memberId,
                idDocumentType: idDocType,
                file: maskedFile,
                consentAccepted: idConsentAccepted,
              });
              setIdUploadedMembers((prev) => ({ ...prev, [target.memberId]: true }));
            } catch (uploadErr: unknown) {
              setIdStepError(
                uploadErr instanceof Error
                  ? uploadErr.message
                  : 'Could not upload ID right now. You can safely click Skip / Send Later.'
              );
            } finally {
              setIdUploadingMemberId(null);
            }
          }}
        />
      )}
    </form>
  );
}
