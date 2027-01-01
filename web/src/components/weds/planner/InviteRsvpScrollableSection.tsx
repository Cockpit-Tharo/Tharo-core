'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Accessibility,
  Baby,
  CalendarDays,
  Car,
  Check,
  CheckCircle2,
  Clock,
  FileUp,
  Gift,
  HeartHandshake,
  Hotel,
  Lock,
  MapPin,
  Music,
  Phone,
  ShieldCheck,
  Users,
  Utensils,
  Wine,
} from 'lucide-react';
import {
  resolveFrontendRsvpFieldPolicy,
  type FrontendGuestRsvpSectionKey,
} from '@/weds/lib/rsvpFieldPolicy';
import {
  findWeddingFunctionGroupByIdClient,
  GUEST_GEOGRAPHY_OPTIONS,
} from '@/weds/lib/functionGroups';
import { formatHour12 } from '../shared/consumerHelpers';

export interface PreviewRsvpCeremony {
  _id: string;
  title: string;
  startTime?: string;
  endTime?: string;
  venueName?: string;
  fullAddress?: string;
  dressCode?: string;
  isPrivate?: boolean;
}

export interface InviteRsvpScrollableSectionProps {
  wedding: any;
  ceremonies: PreviewRsvpCeremony[];
  activeFunctionGroupId?: string | null;
  coupleLabel: string;
  dateRangeLabel: string;
  venueCity: string;
  sacredCrest?: string;
  greetingLine?: string;
  selectedOrigin: 'local' | 'outstation' | 'nri';
  onChangeOrigin: (next: 'local' | 'outstation' | 'nri') => void;
}

type RsvpChoice = 'confirmed' | 'declined' | 'pending';

const GIFT_POLICY_LABELS: Record<string, string> = {
  blessings_only: 'Your blessings are the only gift we ask for.',
  no_boxed_gifts: 'No boxed gifts, please — your presence is cherished.',
  custom: 'Special Gift Note',
};

function formatCeremonyIst(startIso?: string, timeZone?: string): { date: string; time: string } {
  if (!startIso) return { date: 'Date TBA', time: 'Time TBA' };
  const dt = new Date(startIso);
  if (Number.isNaN(dt.getTime())) return { date: 'Date TBA', time: 'Time TBA' };
  const tz = timeZone && timeZone.trim() ? timeZone.trim() : 'Asia/Kolkata';
  try {
    return {
      date: dt.toLocaleDateString('en-IN', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        timeZone: tz,
      }),
      time: dt.toLocaleTimeString('en-IN', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
        timeZone: tz,
      }),
    };
  } catch {
    return {
      date: dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }),
      time: dt.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }),
    };
  }
}

function resolveHelpdeskContacts(wedding: any): Array<{
  id: string;
  label: string;
  contactName: string;
  phone: string;
}> {
  const rawList = Array.isArray(wedding?.helpdeskContacts) ? wedding.helpdeskContacts : [];
  const mapped = rawList
    .map((c: any, idx: number) => {
      const phone = String(c?.phoneE164 || c?.phone || '').trim();
      if (!phone) return null;
      return {
        id: String(c?.contactId || c?._id || `hc_${idx}`),
        label: String(c?.label || c?.category || 'Hospitality Desk').trim(),
        contactName: String(c?.contactName || c?.name || '').trim(),
        phone,
      };
    })
    .filter((x: any): x is NonNullable<typeof x> => Boolean(x));

  if (mapped.length > 0) return mapped;

  const dir = wedding?.hospitalityDirectory;
  if (!dir || typeof dir !== 'object') return [];

  const fallbacks: Array<{ id: string; label: string; contactName: string; phone: string }> = [];
  if (dir.hotelDeskPhone) {
    fallbacks.push({
      id: 'dir_hotel',
      label: 'Hotel Desk',
      contactName: 'Hotel Check-In Desk',
      phone: String(dir.hotelDeskPhone).trim(),
    });
  }
  if (dir.transportDeskPhone) {
    fallbacks.push({
      id: 'dir_transport',
      label: 'Transport Desk',
      contactName: 'Airport & Pickup Desk',
      phone: String(dir.transportDeskPhone).trim(),
    });
  }
  if (dir.medicalDeskPhone) {
    fallbacks.push({
      id: 'dir_medical',
      label: 'Medical Desk',
      contactName: 'On-Call Medical Support',
      phone: String(dir.medicalDeskPhone).trim(),
    });
  }
  if (dir.plannerConciergePhone) {
    fallbacks.push({
      id: 'dir_planner',
      label: 'Lead Planner',
      contactName: 'Wedding Concierge',
      phone: String(dir.plannerConciergePhone).trim(),
    });
  }
  return fallbacks;
}

/**
 * Strictly read-only client-side RSVP & Info sandbox preview rendered seamlessly beneath
 * Video Invitation and Swipeable PDF Deck heroes inside `IPhone18ProFrame`.
 * Zero database mutations; mirrors live `/g/<token>` policy filtering via `resolveFrontendRsvpFieldPolicy`.
 */
export const InviteRsvpScrollableSection: React.FC<InviteRsvpScrollableSectionProps> = ({
  wedding,
  ceremonies,
  activeFunctionGroupId,
  coupleLabel,
  dateRangeLabel,
  venueCity,
  sacredCrest,
  greetingLine,
  selectedOrigin,
  onChangeOrigin,
}) => {
  const weddingId = String(wedding?._id || '');
  const groupKey = String(activeFunctionGroupId || '');
  const venueTimezone = String(wedding?.venueTimezone || 'Asia/Kolkata');

  const activeGroup = useMemo(
    () => (groupKey ? findWeddingFunctionGroupByIdClient(wedding, groupKey) || null : null),
    [wedding, groupKey]
  );

  const policy = useMemo(
    () =>
      resolveFrontendRsvpFieldPolicy(
        wedding,
        {
          functionGroupId: groupKey || undefined,
          guestOrigin: selectedOrigin,
        },
        null
      ),
    [wedding, groupKey, selectedOrigin]
  );

  const visibleCeremonies = useMemo(() => {
    const base = Array.isArray(ceremonies) ? ceremonies : [];
    if (!activeGroup || activeGroup.ceremonyIds.length === 0) return base;
    const allowed = new Set(activeGroup.ceremonyIds.map(String));
    return base.filter((c) => allowed.has(String(c._id)));
  }, [ceremonies, activeGroup]);

  const visibleCeremonyIdSet = useMemo(
    () => new Set(visibleCeremonies.map((c) => String(c._id))),
    [visibleCeremonies]
  );

  const visibleQuestions = useMemo(() => {
    return policy.questions.filter((q) => {
      if (!q.ceremonyIds || q.ceremonyIds.length === 0) return true;
      return q.ceremonyIds.some((cid) => visibleCeremonyIdSet.has(String(cid)));
    });
  }, [policy.questions, visibleCeremonyIdSet]);

  const helpdeskContacts = useMemo(() => resolveHelpdeskContacts(wedding), [wedding]);

  const requireConfirmedForPrivate = Boolean(wedding?.rsvpConfig?.hidePrivateVenuesUntilRsvp);

  const [ceremonyRsvp, setCeremonyRsvp] = useState<Record<string, RsvpChoice>>({});
  const [selectedDiet, setSelectedDiet] = useState<string>('');
  const [selectedBeverage, setSelectedBeverage] = useState<string>('');
  const [sectionNotes, setSectionNotes] = useState<Record<string, string>>({
    meals: '',
    drinks: '',
    rooms: '',
    travel: '',
    general: '',
  });
  const [companionName, setCompanionName] = useState<string>('');
  const [answers, setAnswers] = useState<Record<string, string | boolean | string[]>>({});
  const [needStay, setNeedStay] = useState(false);
  const [arrivalNote, setArrivalNote] = useState('');
  const [wheelchairNeeded, setWheelchairNeeded] = useState(false);
  const [cribNeeded, setCribNeeded] = useState(false);
  const [plusOneCount, setPlusOneCount] = useState(0);
  const [songRequest, setSongRequest] = useState('');
  const [danceOptIn, setDanceOptIn] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [summaryVisible, setSummaryVisible] = useState(false);

  // Reset sandbox selections cleanly when switching weddings or active Function Group.
  useEffect(() => {
    setCeremonyRsvp({});
    setSelectedDiet('');
    setSelectedBeverage('');
    setSectionNotes({ meals: '', drinks: '', rooms: '', travel: '', general: '' });
    setAnswers({});
    setNeedStay(false);
    setArrivalNote('');
    setWheelchairNeeded(false);
    setCribNeeded(false);
    setPlusOneCount(0);
    setSongRequest('');
    setDanceOptIn(false);
    setValidationError(null);
    setSummaryVisible(false);
  }, [weddingId, groupKey]);

  const confirmedCount = visibleCeremonies.filter(
    (c) => (ceremonyRsvp[String(c._id)] || 'pending') === 'confirmed'
  ).length;
  const declinedCount = visibleCeremonies.filter(
    (c) => ceremonyRsvp[String(c._id)] === 'declined'
  ).length;

  const formattedDeadline = useMemo(() => {
    if (!policy.rsvpDeadline) return null;
    const dt = new Date(policy.rsvpDeadline);
    if (Number.isNaN(dt.getTime())) return null;
    return dt.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: venueTimezone,
    });
  }, [policy.rsvpDeadline, venueTimezone]);

  const checkInLabel = formatHour12(
    wedding?.rsvpConfig?.hotelCheckInHour ?? 14,
    wedding?.rsvpConfig?.hotelCheckInMinute ?? 0
  );
  const checkOutLabel = formatHour12(
    wedding?.rsvpConfig?.hotelCheckOutHour ?? 11,
    wedding?.rsvpConfig?.hotelCheckOutMinute ?? 0
  );

  const giftHeadline =
    policy.giftPolicy === 'none'
      ? ''
      : policy.giftPolicy === 'custom'
      ? policy.giftPolicyNote || 'Gift note configured in RSVP & Rules.'
      : GIFT_POLICY_LABELS[policy.giftPolicy] || '';

  const toggleMultiChoice = (qKey: string, opt: string) => {
    setSummaryVisible(false);
    setAnswers((prev) => {
      const current = Array.isArray(prev[qKey]) ? (prev[qKey] as string[]) : [];
      const exists = current.includes(opt);
      return {
        ...prev,
        [qKey]: exists ? current.filter((v) => v !== opt) : [...current, opt],
      };
    });
  };

  const handlePreviewSummary = () => {
    const missingRequired = visibleQuestions.find((q) => {
      if (!q.required) return false;
      const val = answers[q.key];
      if (q.type === 'boolean') return typeof val !== 'boolean';
      if (q.type === 'multi_choice') return !Array.isArray(val) || val.length === 0;
      return !String(val || '').trim();
    });
    if (missingRequired) {
      setSummaryVisible(false);
      setValidationError(`Required question missing: "${missingRequired.label}"`);
      return;
    }
    const noteKeys: Array<'meals' | 'drinks' | 'rooms' | 'travel' | 'general'> = [
      'meals',
      'drinks',
      'rooms',
      'travel',
      'general',
    ];
    for (const nk of noteKeys) {
      const cfg = policy.sectionNotes?.[nk];
      if (cfg?.enabled && cfg.required && !String(sectionNotes[nk] || '').trim()) {
        setSummaryVisible(false);
        setValidationError(`Required note missing: "${cfg.label}"`);
        return;
      }
    }
    setValidationError(null);
    setSummaryVisible(true);
  };

  const sectionBlocks: Record<FrontendGuestRsvpSectionKey, () => React.ReactNode> = {
    ceremonies: () => (
      <section
        data-rsvp-preview-section="ceremonies"
        className="rounded-2xl bg-white/95 border border-slate-200/80 p-2.5 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-[11px] font-semibold text-slate-900 inline-flex items-center gap-1.5">
            <CalendarDays className="w-3.5 h-3.5 text-teal-600 shrink-0" />
            <span>Ceremonies Attendance</span>
          </h4>
          <span className="text-[9.5px] font-semibold tabular-nums text-slate-500">
            {confirmedCount}/{visibleCeremonies.length}
          </span>
        </div>

        {visibleCeremonies.length === 0 ? (
          <p className="rounded-xl bg-slate-50 border border-dashed border-slate-200 px-2.5 py-3 text-[10px] text-center text-slate-500">
            {activeGroup
              ? `No ceremonies assigned to "${activeGroup.label}" yet.`
              : 'Add ceremonies to preview event attendance toggles here.'}
          </p>
        ) : (
          <div className="space-y-1.5">
            {visibleCeremonies.map((cer) => {
              const cid = String(cer._id);
              const state: RsvpChoice = ceremonyRsvp[cid] || 'pending';
              const { date, time } = formatCeremonyIst(cer.startTime, venueTimezone);
              const venueLocked =
                Boolean(cer.isPrivate) && requireConfirmedForPrivate && state !== 'confirmed';

              return (
                <div
                  key={cid}
                  className="rounded-xl bg-[#FAF6EE]/80 border border-[#C69749]/25 p-2 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-slate-900 leading-tight truncate">
                        {cer.title}
                      </p>
                      <p className="text-[9.5px] text-slate-500 mt-0.5">
                        {date} · {time}
                      </p>
                    </div>
                    {cer.isPrivate && (
                      <span className="shrink-0 px-1.5 py-0.5 rounded-md bg-amber-500/12 text-amber-800 text-[8.5px] font-semibold">
                        Private
                      </span>
                    )}
                  </div>

                  {venueLocked ? (
                    <div className="rounded-lg bg-slate-100/90 border border-slate-200/80 px-2 py-1 text-[9.5px] text-slate-600 inline-flex items-center gap-1 w-full">
                      <Lock className="w-3 h-3 text-amber-600 shrink-0" />
                      <span className="leading-snug">Venue unlocked once you RSVP Attending</span>
                    </div>
                  ) : (
                    (cer.venueName || venueCity) && (
                      <p className="text-[9.5px] text-slate-600 inline-flex items-start gap-1">
                        <MapPin className="w-3 h-3 text-teal-600 shrink-0 mt-0.5" />
                        <span className="leading-snug">
                          {cer.venueName || venueCity}
                          {cer.fullAddress ? ` — ${cer.fullAddress}` : ''}
                        </span>
                      </p>
                    )
                  )}

                  {cer.dressCode && (
                    <p className="text-[9px] text-slate-500 truncate">
                      Attire: {cer.dressCode}
                    </p>
                  )}

                  <div className="grid grid-cols-3 gap-1 pt-0.5">
                    {(
                      [
                        { id: 'confirmed', label: 'Attending' },
                        { id: 'pending', label: 'Pending' },
                        { id: 'declined', label: 'Declined' },
                      ] as Array<{ id: RsvpChoice; label: string }>
                    ).map((opt) => {
                      const active = state === opt.id;
                      const activeClass =
                        opt.id === 'confirmed'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : opt.id === 'declined'
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-slate-800 text-white border-slate-800';
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setSummaryVisible(false);
                            setCeremonyRsvp((prev) => ({ ...prev, [cid]: opt.id }));
                          }}
                          className={`min-h-[30px] rounded-lg border text-[9.5px] font-semibold transition cursor-pointer ${
                            active
                              ? activeClass
                              : 'bg-white border-slate-200/90 text-slate-600 hover:border-teal-500/45'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    ),

    meals: () =>
      (policy.askMeals && policy.dietaryOptions.length > 0) ||
      policy.askFoodAllergies ||
      (policy.beverageConfig.enabled && policy.beverageConfig.options.length > 0) ? (
        <section
          data-rsvp-preview-section="meals"
          className="rounded-2xl bg-white/95 border border-slate-200/80 p-2.5 space-y-2.5"
        >
          {policy.askMeals && policy.dietaryOptions.length > 0 && (
            <div className="space-y-1.5">
              <h4 className="text-[11px] font-semibold text-slate-900 inline-flex items-center gap-1.5">
                <Utensils className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                <span>{policy.mealQuestionLabel || 'Meals & Dietary'}</span>
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {policy.dietaryOptions.map((opt) => {
                  const active = selectedDiet === opt.label;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => {
                        setSummaryVisible(false);
                        setSelectedDiet(active ? '' : opt.label);
                      }}
                      className={`min-h-[30px] px-2.5 py-1 rounded-full border text-[9.5px] font-semibold transition cursor-pointer inline-flex items-center gap-1 ${
                        active
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'bg-[#FAF6EE] border-slate-200/90 text-slate-700 hover:border-teal-500/45'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {opt.isChauviharEarlyMeal && (
                        <span className="text-[8.5px] opacity-80">· Early</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {policy.sectionNotes?.meals?.enabled && (
            <div className="space-y-1 pt-1 border-t border-slate-100">
              <label className="text-[10px] font-semibold text-slate-700 block">
                {policy.sectionNotes.meals.label}
                {policy.sectionNotes.meals.required && (
                  <span className="text-rose-500 ml-0.5">*</span>
                )}
              </label>
              <textarea
                rows={2}
                maxLength={500}
                value={sectionNotes.meals || ''}
                onChange={(e) => {
                  setSummaryVisible(false);
                  setSectionNotes((prev) => ({ ...prev, meals: e.target.value }));
                }}
                placeholder={policy.sectionNotes.meals.placeholder}
                className="w-full rounded-lg bg-[#FAF6EE] border border-slate-200 px-2 py-1.5 text-[10px] text-slate-900 resize-none"
              />
            </div>
          )}

          {policy.beverageConfig.enabled && policy.beverageConfig.options.length > 0 && (
            <div className="space-y-1.5 pt-1 border-t border-slate-100">
              <h4 className="text-[10.5px] font-semibold text-slate-900 inline-flex items-center gap-1.5">
                <Wine className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                <span>{policy.beverageConfig.label}</span>
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {policy.beverageConfig.options.map((opt) => {
                  const active = selectedBeverage === opt.label;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => {
                        setSummaryVisible(false);
                        setSelectedBeverage(active ? '' : opt.label);
                      }}
                      className={`min-h-[28px] px-2.5 py-1 rounded-full border text-[9.5px] font-semibold transition cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-[#FAF6EE] border-slate-200/90 text-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              {policy.sectionNotes?.drinks?.enabled && (
                <div className="space-y-1 pt-1">
                  <label className="text-[10px] font-semibold text-slate-700 block">
                    {policy.sectionNotes.drinks.label}
                    {policy.sectionNotes.drinks.required && (
                      <span className="text-rose-500 ml-0.5">*</span>
                    )}
                  </label>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={sectionNotes.drinks || ''}
                    onChange={(e) => {
                      setSummaryVisible(false);
                      setSectionNotes((prev) => ({ ...prev, drinks: e.target.value }));
                    }}
                    placeholder={policy.sectionNotes.drinks.placeholder}
                    className="w-full rounded-lg bg-[#FAF6EE] border border-slate-200 px-2 py-1.5 text-[10px] text-slate-900 resize-none"
                  />
                </div>
              )}
            </div>
          )}
        </section>
      ) : null,

    questions: () =>
      visibleQuestions.length > 0 ? (
        <section
          data-rsvp-preview-section="questions"
          className="rounded-2xl bg-white/95 border border-slate-200/80 p-2.5 space-y-2.5"
        >
          <h4 className="text-[11px] font-semibold text-slate-900 inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
            <span>Guest Questions</span>
          </h4>
          {visibleQuestions.map((q) => {
            const val = answers[q.key];
            return (
              <div key={q.key} className="space-y-1">
                <label className="block text-[10px] font-semibold text-slate-800 leading-snug">
                  {q.label}
                  {q.required && <span className="text-rose-500 ml-0.5">*</span>}
                </label>
                {q.helperText && (
                  <p className="text-[9px] text-slate-500 leading-snug">
                    {q.helperText}
                  </p>
                )}

                {q.type === 'boolean' ? (
                  <div className="grid grid-cols-2 gap-1">
                    {[
                      { label: 'Yes', value: true },
                      { label: 'No', value: false },
                    ].map((opt) => {
                      const active = val === opt.value;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => {
                            setSummaryVisible(false);
                            setAnswers((prev) => ({ ...prev, [q.key]: opt.value }));
                          }}
                          className={`min-h-[28px] rounded-lg border text-[9.5px] font-semibold transition cursor-pointer ${
                            active
                              ? 'bg-teal-700 text-white border-teal-700'
                              : 'bg-[#FAF6EE] border-slate-200 text-slate-700'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                ) : q.type === 'single_choice' ? (
                  <div className="flex flex-wrap gap-1">
                    {(q.options || []).map((opt) => {
                      const active = val === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            setSummaryVisible(false);
                            setAnswers((prev) => ({ ...prev, [q.key]: active ? '' : opt }));
                          }}
                          className={`min-h-[28px] px-2 py-0.5 rounded-full border text-[9.5px] font-medium transition cursor-pointer ${
                            active
                              ? 'bg-teal-700 text-white border-teal-700'
                              : 'bg-[#FAF6EE] border-slate-200 text-slate-700'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                ) : q.type === 'multi_choice' ? (
                  <div className="flex flex-wrap gap-1">
                    {(q.options || []).map((opt) => {
                      const active = Array.isArray(val) && val.includes(opt);
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => toggleMultiChoice(q.key, opt)}
                          className={`min-h-[28px] px-2 py-0.5 rounded-full border text-[9.5px] font-medium transition cursor-pointer inline-flex items-center gap-1 ${
                            active
                              ? 'bg-teal-700 text-white border-teal-700'
                              : 'bg-[#FAF6EE] border-slate-200 text-slate-700'
                          }`}
                        >
                          {active && <Check className="w-2.5 h-2.5 shrink-0" />}
                          <span>{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <input
                    type="text"
                    value={typeof val === 'string' ? val : ''}
                    onChange={(e) => {
                      setSummaryVisible(false);
                      setAnswers((prev) => ({ ...prev, [q.key]: e.target.value }));
                    }}
                    placeholder="Type sample answer..."
                    className="w-full h-8 rounded-lg bg-[#FAF6EE] border border-slate-200 px-2.5 text-[10.5px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500/60"
                  />
                )}
              </div>
            );
          })}
        </section>
      ) : null,

    stay_travel: () => (
      <section
        data-rsvp-preview-section="stay_travel"
        className="rounded-2xl bg-white/95 border border-slate-200/80 p-2.5 space-y-2"
      >
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <h4 className="text-[11px] font-semibold text-slate-900 inline-flex items-center gap-1.5">
            <Hotel className="w-3.5 h-3.5 text-teal-600 shrink-0" />
            <span>Stay, Travel &amp; ID</span>
          </h4>
        </div>

        {/* Compact Geography Selector matching Native · Domestic · NRI */}
        <div
          role="group"
          aria-label="Preview guest geography"
          className="grid grid-cols-3 gap-0.5 rounded-xl bg-slate-100 p-0.5 border border-slate-200/80"
        >
          {GUEST_GEOGRAPHY_OPTIONS.map((opt) => {
            const active = selectedOrigin === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setSummaryVisible(false);
                  onChangeOrigin(opt.value);
                }}
                className={`min-h-[26px] rounded-[9px] text-[9.5px] font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {!policy.showStayNeeded && !policy.showPickupNeed && !policy.showTravelArrival ? (
          <p className="rounded-xl bg-slate-50 border border-dashed border-slate-200 px-2.5 py-2 text-[9.5px] text-slate-500 leading-snug">
            {wedding?.rsvpConfig?.askHotelStay === false &&
            wedding?.rsvpConfig?.askPickupNeed === false
              ? 'Stay & pickup prompts are turned off wedding-wide under Travel, Support & Privacy.'
              : (
                <>
                  Stay &amp; pickup fields are hidden for{' '}
                  <strong className="text-slate-700">
                    {GUEST_GEOGRAPHY_OPTIONS.find((g) => g.value === selectedOrigin)?.label || 'Native'}
                  </strong>{' '}
                  guests
                  {activeGroup ? ` in ${activeGroup.label}` : ''} under the active rule.
                </>
              )}
            {selectedOrigin === 'local' ? ' ID proof is also skipped.' : ''}
          </p>
        ) : (
          <div className="space-y-1.5">
            {policy.showStayNeeded && (
              <div className="rounded-xl bg-[#FAF6EE]/85 border border-[#C69749]/25 p-2 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold text-slate-800">
                    Need Hotel Stay?
                  </span>
                  <button
                    type="button"
                    onClick={() => setNeedStay((v) => !v)}
                    className={`min-h-[24px] px-2.5 rounded-full text-[9px] font-semibold border cursor-pointer transition ${
                      needStay
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    {needStay ? 'Yes, Stay Needed' : 'Not Needed'}
                  </button>
                </div>
                <p className="text-[9px] text-slate-500">
                  Check-in {checkInLabel} · Check-out {checkOutLabel}
                </p>
                {policy.sectionNotes?.rooms?.enabled && (
                  <div className="space-y-1 pt-1 border-t border-[#C69749]/20">
                    <label className="text-[9.5px] font-semibold text-slate-700 block">
                      {policy.sectionNotes.rooms.label}
                      {policy.sectionNotes.rooms.required && (
                        <span className="text-rose-500 ml-0.5">*</span>
                      )}
                    </label>
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={sectionNotes.rooms || ''}
                      onChange={(e) => {
                        setSummaryVisible(false);
                        setSectionNotes((prev) => ({ ...prev, rooms: e.target.value }));
                      }}
                      placeholder={policy.sectionNotes.rooms.placeholder}
                      className="w-full rounded-lg bg-white border border-slate-200 px-2 py-1 text-[10px] text-slate-900 resize-none"
                    />
                  </div>
                )}
              </div>
            )}

            {(policy.showPickupNeed || policy.showTravelArrival) && (
              <div className="rounded-xl bg-[#FAF6EE]/85 border border-[#C69749]/25 p-2 space-y-1.5">
                <label className="text-[10px] font-semibold text-slate-800 inline-flex items-center gap-1">
                  <Car className="w-3 h-3 text-teal-600 shrink-0" strokeWidth={1.75} />
                  <span>Arrival Flight / Train</span>
                </label>
                <input
                  type="text"
                  value={arrivalNote}
                  onChange={(e) => setArrivalNote(e.target.value)}
                  placeholder="e.g. AI-471 arriving 11:30 AM"
                  className="w-full h-7 rounded-lg bg-white border border-slate-200 px-2 text-[10px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500/60"
                />
                {policy.allowTicketUploadInRsvp && policy.showPickupNeed && (
                  <div
                    data-testid="preview-ticket-upload-card"
                    className="rounded-lg bg-white/90 border border-dashed border-slate-300 px-2.5 py-2 flex items-center gap-2"
                  >
                    <FileUp
                      className="w-3.5 h-3.5 text-teal-700 shrink-0"
                      strokeWidth={1.75}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[9.5px] font-semibold text-slate-900 leading-tight truncate">
                        Upload Flight / Train Ticket (Image / PDF)
                      </p>
                      <p className="text-[8.5px] text-slate-500 leading-tight truncate">
                        Read-only preview — guests can attach tickets in RSVP
                      </p>
                    </div>
                  </div>
                )}
                {policy.sectionNotes?.travel?.enabled && (
                  <div className="space-y-1 pt-1 border-t border-[#C69749]/20">
                    <label className="text-[9.5px] font-semibold text-slate-700 block">
                      {policy.sectionNotes.travel.label}
                      {policy.sectionNotes.travel.required && (
                        <span className="text-rose-500 ml-0.5">*</span>
                      )}
                    </label>
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={sectionNotes.travel || ''}
                      onChange={(e) => {
                        setSummaryVisible(false);
                        setSectionNotes((prev) => ({ ...prev, travel: e.target.value }));
                      }}
                      placeholder={policy.sectionNotes.travel.placeholder}
                      className="w-full rounded-lg bg-white border border-slate-200 px-2 py-1 text-[10px] text-slate-900 resize-none"
                    />
                  </div>
                )}
              </div>
            )}

            {policy.requireIdProofForOutstation && (
              <div className="rounded-xl bg-amber-50/90 border border-amber-200/80 px-2.5 py-2 flex items-start gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-[9.5px] text-amber-900 leading-snug">
                  <span className="font-semibold block">
                    {selectedOrigin === 'nri' ? 'Passport / OCI Required' : 'Govt. ID Proof Required'}
                  </span>
                  <span className="opacity-85">
                    {policy.maskSensitiveIds
                      ? 'Collected securely after OTP — masked preview only.'
                      : 'Collected securely after OTP for hotel check-in desk.'}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {(policy.wheelchairToggleEnabled || policy.cribToggleEnabled) && (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {policy.wheelchairToggleEnabled && (
              <button
                type="button"
                onClick={() => setWheelchairNeeded((v) => !v)}
                className={`min-h-[26px] px-2 rounded-full border text-[9px] font-semibold inline-flex items-center gap-1 cursor-pointer transition ${
                  wheelchairNeeded
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-[#FAF6EE] border-slate-200 text-slate-600'
                }`}
              >
                <Accessibility className="w-2.5 h-2.5 shrink-0" />
                <span>Wheelchair</span>
              </button>
            )}
            {policy.cribToggleEnabled && (
              <button
                type="button"
                onClick={() => setCribNeeded((v) => !v)}
                className={`min-h-[26px] px-2 rounded-full border text-[9px] font-semibold inline-flex items-center gap-1 cursor-pointer transition ${
                  cribNeeded
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-[#FAF6EE] border-slate-200 text-slate-600'
                }`}
              >
                <Baby className="w-2.5 h-2.5 shrink-0" />
                <span>Baby Crib</span>
              </button>
            )}
          </div>
        )}
      </section>
    ),

    extras: () =>
      policy.allowPlusOneRequests || policy.songRequestEnabled || policy.allowDanceOptIn ? (
        <section
          data-rsvp-preview-section="extras"
          className="rounded-2xl bg-white/95 border border-slate-200/80 p-2.5 space-y-2"
        >
          <h4 className="text-[11px] font-semibold text-slate-900 inline-flex items-center gap-1.5">
            <Music className="w-3.5 h-3.5 text-teal-600 shrink-0" />
            <span>Extras</span>
          </h4>
          {policy.allowPlusOneRequests && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                  <Users className="w-3 h-3 shrink-0" />
                  <span>Request +1 Guest</span>
                </span>
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Decrease extra guests"
                    onClick={() => setPlusOneCount((n) => Math.max(0, n - 1))}
                    className="w-6 h-6 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold cursor-pointer"
                  >
                    -
                  </button>
                  <span className="w-4 text-center tabular-nums font-semibold">{plusOneCount}</span>
                  <button
                    type="button"
                    aria-label="Increase extra guests"
                    onClick={() => setPlusOneCount((n) => Math.min(2, n + 1))}
                    className="w-6 h-6 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
              {plusOneCount > 0 && (
                <input
                  type="text"
                  value={companionName}
                  onChange={(e) => setCompanionName(e.target.value)}
                  placeholder="Companion name (optional)"
                  className="w-full h-7 rounded-lg bg-[#FAF6EE] border border-slate-200 px-2 text-[10px]"
                />
              )}
            </div>
          )}
          {policy.songRequestEnabled && (
            <input
              type="text"
              value={songRequest}
              onChange={(e) => setSongRequest(e.target.value)}
              placeholder="Suggest a Sangeet / DJ track..."
              className="w-full h-8 rounded-lg bg-[#FAF6EE] border border-slate-200 px-2.5 text-[10px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500/60"
            />
          )}
          {policy.allowDanceOptIn && (
            <button
              type="button"
              onClick={() => setDanceOptIn((v) => !v)}
              className={`w-full min-h-[28px] px-2.5 rounded-lg border text-[9.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                danceOptIn
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-[#FAF6EE] border-slate-200 text-slate-700'
              }`}
            >
              {danceOptIn && <Check className="w-3 h-3 shrink-0" />}
              <span>We&apos;d love to perform at Sangeet</span>
            </button>
          )}
        </section>
      ) : null,

    gift_helpdesk: () =>
      giftHeadline || helpdeskContacts.length > 0 ? (
        <section
          data-rsvp-preview-section="gift_helpdesk"
          className="rounded-2xl bg-white/95 border border-slate-200/80 p-2.5 space-y-2"
        >
          {giftHeadline && (
            <div className="flex items-start gap-1.5">
              <Gift className="w-3.5 h-3.5 text-[#8B1E24] shrink-0 mt-0.5" />
              <div className="text-[9.5px] text-slate-700 leading-snug">
                <span className="font-semibold block">Gift Policy</span>
                <span>{giftHeadline}</span>
                {policy.giftPolicy !== 'custom' && policy.giftPolicyNote && (
                  <span className="block text-slate-500 mt-0.5">
                    {policy.giftPolicyNote}
                  </span>
                )}
                {policy.giftPolicy === 'registry' && policy.giftRegistryUrl && (
                  <a
                    href={policy.giftRegistryUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block mt-1 font-semibold text-teal-700 underline"
                  >
                    Open Gift Registry
                  </a>
                )}
              </div>
            </div>
          )}
          {policy.lockRsvpAfterDeadline && formattedDeadline && (
            <div className="rounded-lg bg-slate-100 border border-slate-200/80 px-2 py-1 text-[9px] text-slate-600">
              Edits lock automatically after {formattedDeadline}.
            </div>
          )}
          {policy.hotelCheckoutNote && (
            <div className="text-[9px] text-slate-500">
              Check-out note: {policy.hotelCheckoutNote}
            </div>
          )}
          {policy.livestreamUrl && (
            <a
              href={policy.livestreamUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="block text-[9.5px] font-semibold text-teal-700 underline"
            >
              Join Livestream (for guests unable to attend)
            </a>
          )}

          {helpdeskContacts.length > 0 && (
            <div
              className={`space-y-1.5 ${
                giftHeadline ? 'pt-2 border-t border-slate-100' : ''
              }`}
            >
              <h4 className="text-[10.5px] font-semibold text-slate-900 inline-flex items-center gap-1.5">
                <HeartHandshake className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                <span>Hospitality Helpdesk</span>
              </h4>
              <div className="space-y-1">
                {helpdeskContacts.slice(0, 6).map((c) => (
                  <div
                    key={c.id}
                    className="rounded-lg bg-[#FAF6EE]/80 border border-slate-200/75 px-2 py-1.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[9.5px] font-semibold text-slate-900 truncate">
                        {c.label}
                      </p>
                      {c.contactName && (
                        <p className="text-[8.5px] text-slate-500 truncate">
                          {c.contactName}
                        </p>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1 text-[9px] font-medium text-teal-700 tabular-nums shrink-0">
                      <Phone className="w-2.5 h-2.5 shrink-0" />
                      <span>{c.phone}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      ) : null,

    general: () =>
      policy.sectionNotes?.general?.enabled ? (
        <section
          data-rsvp-preview-section="general"
          className="rounded-2xl bg-white/95 border border-slate-200/80 p-2.5 space-y-1.5"
        >
          <label className="text-[10.5px] font-semibold text-slate-900 block">
            {policy.sectionNotes.general.label}
            {policy.sectionNotes.general.required && (
              <span className="text-rose-500 ml-0.5">*</span>
            )}
          </label>
          <textarea
            rows={2}
            maxLength={500}
            value={sectionNotes.general || ''}
            onChange={(e) => {
              setSummaryVisible(false);
              setSectionNotes((prev) => ({ ...prev, general: e.target.value }));
            }}
            placeholder={policy.sectionNotes.general.placeholder}
            className="w-full rounded-lg bg-[#FAF6EE] border border-slate-200 px-2 py-1.5 text-[10px] text-slate-900 resize-none"
          />
        </section>
      ) : null,
  };

  return (
    <div
      data-testid="invite-rsvp-scrollable-preview"
      className="px-2.5 pt-3 pb-5 space-y-2.5 text-[#2E1402]"
    >
      {/* Branded Transition Header (Hero -> RSVP & Info) */}
      <div className="rounded-2xl bg-white/95 border border-[#C69749]/35 p-3 text-center space-y-1 shadow-2xs">
        <div className="flex items-center justify-center gap-2 text-[#8B1E24]">
          <span className="h-px w-10 bg-current opacity-30" />
        </div>
        {sacredCrest && (
          <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-[#8B1E24]">
            {sacredCrest}
          </p>
        )}
        <h3
          className="text-[17px] font-semibold leading-tight text-[#2E1402]"
          style={{ fontFamily: 'var(--font-serif), Georgia, serif' }}
        >
          {coupleLabel}
        </h3>
        <p className="text-[10.5px] font-medium text-[#6C4B2C]">
          {[dateRangeLabel, venueCity].filter(Boolean).join(' · ')}
        </p>
        {greetingLine && (
          <p className="text-[10px] text-[#5E4229] leading-snug pt-0.5">
            {greetingLine}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-center gap-1 pt-1">
          {activeGroup && (
            <span className="px-2 py-0.5 rounded-full bg-teal-500/12 border border-teal-500/25 text-[9.5px] font-semibold text-teal-800">
              {activeGroup.label}
            </span>
          )}
          {formattedDeadline && (
            <span className="px-2 py-0.5 rounded-full bg-[#FAF3E6] border border-[#C69749]/35 text-[9.5px] font-medium text-[#6C4B2C] inline-flex items-center gap-1">
              <Clock className="w-2.5 h-2.5 shrink-0" />
              <span>RSVP by {formattedDeadline}</span>
            </span>
          )}
        </div>
      </div>

      {policy.guestSectionOrder.map((sectionKey) => (
        <React.Fragment key={sectionKey}>{sectionBlocks[sectionKey]()}</React.Fragment>
      ))}

      {/* 7. Read-Only Sandbox Validation & Summary */}
      <div className="space-y-1.5 pt-0.5">
        {validationError && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-2.5 py-2 text-[9.5px] text-rose-700 font-medium">
            {validationError}
          </div>
        )}

        <button
          type="button"
          onClick={handlePreviewSummary}
          className="w-full min-h-[38px] rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold shadow-sm transition cursor-pointer inline-flex items-center justify-center gap-1.5"
        >
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>Preview RSVP Summary</span>
        </button>

        {summaryVisible && (
          <div className="rounded-xl bg-emerald-50/90 border border-emerald-200/85 p-2.5 text-[9.5px] text-emerald-900 space-y-1">
            <p className="font-semibold">All required rules validated</p>
            <p className="tabular-nums">
              {confirmedCount} attending · {declinedCount} declined ·{' '}
              {GUEST_GEOGRAPHY_OPTIONS.find((g) => g.value === selectedOrigin)?.label || 'Domestic'}
            </p>
            {(selectedDiet || selectedBeverage) && (
              <p>
                {selectedDiet &&
                  `Meal: ${policy.dietaryOptions.find((d) => d.key === selectedDiet)?.label || selectedDiet}`}
                {selectedDiet && selectedBeverage ? ' · ' : ''}
                {selectedBeverage &&
                  `Bar: ${policy.beverageConfig.options.find((b) => b.key === selectedBeverage)?.label || selectedBeverage}`}
              </p>
            )}
            <p className="opacity-80 pt-0.5 italic">
              Sandbox preview only — nothing saved to database.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
