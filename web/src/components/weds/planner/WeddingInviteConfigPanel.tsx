'use client';

import React, { useEffect, useState } from 'react';
import {
  Camera,
  Check,
  Clock,
  Globe,
  HeartPulse,
  Phone,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  Utensils,
  Wine,
  X,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import {
  WEDDING_COUNTRY_TIMEZONES,
  WEDDING_DIETARY_PRESETS,
  WeddingDietaryPresetKey,
  detectCountryFromTimezone,
  getTimezoneForCountry,
} from '@/weds/lib/weddingSetupConstants';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { WEDDING_SLATE_INPUT_CLASS, WeddingTahoeToggle } from './WeddingFormControls';
import { WeddingSenderSetupPanel } from './WeddingSenderSetupPanel';

interface WeddingInviteConfigPanelProps {
  wedding: any;
  ceremonies: any[];
  themes?: any[];
  isReadOnly?: boolean;
  onNavigateSubTab?: (subTab: string) => void;
  onSaved: () => Promise<void> | void;
}

type SetupSubTab = 'core' | 'tiers' | 'helpdesk' | 'privacy' | 'sender';

const DEFAULT_MEAL_TAGS: Array<{
  key: string;
  label: string;
  enabled: boolean;
  isChauviharEarlyMeal?: boolean;
}> = [
    { key: 'veg', label: 'Veg', enabled: true },
    { key: 'non_veg', label: 'Non-Veg', enabled: true },
    { key: 'jain', label: 'Jain', enabled: true, isChauviharEarlyMeal: true },
    { key: 'kids_meal', label: 'Kids Meal', enabled: true },
  ];

function stripAllergyQuestions(questions: any[]): any[] {
  return (Array.isArray(questions) ? questions : []).filter((q) => {
    const k = String(q?.key || '').toLowerCase();
    const l = String(q?.label || '').toLowerCase();
    return !k.includes('allergy') && !l.includes('allergy') && !l.includes('allergies');
  });
}

function hydrateDietaryOptions(existing: any[] | undefined): any[] {
  const list = Array.isArray(existing) && existing.length > 0 ? existing : DEFAULT_MEAL_TAGS;
  return list.map((opt, idx) => ({
    key: opt.key || `meal_${idx + 1}`,
    label: opt.label || `Meal ${idx + 1}`,
    enabled: opt.enabled !== false,
    isChauviharEarlyMeal: Boolean(opt.isChauviharEarlyMeal),
    sortOrder: opt.sortOrder ?? idx + 1,
  }));
}

export function WeddingInviteConfigPanel({
  wedding,
  ceremonies,
  isReadOnly = false,
  onSaved,
}: WeddingInviteConfigPanelProps) {
  const [activeTab, setActiveTab] = useState<SetupSubTab>('core');
  const [presets, setPresets] = useState<any[]>([]);
  const [tiers, setTiers] = useState<any[]>(() => wedding?.inviteTiers || []);
  const [rsvpConfig, setRsvpConfig] = useState<any>(() => ({
    ...(wedding?.rsvpConfig || {}),
    dietaryOptions: hydrateDietaryOptions(wedding?.rsvpConfig?.dietaryOptions),
    questions: stripAllergyQuestions(wedding?.rsvpConfig?.questions),
  }));

  // Global Country -> Auto-Timezone + Dietary Preset
  const [venueCountry, setVenueCountry] = useState<string>(() =>
    detectCountryFromTimezone(wedding?.venueTimezone, wedding?.venueCountry)
  );
  const [venueTimezone, setVenueTimezone] = useState<string>(
    () => wedding?.venueTimezone || 'Asia/Kolkata'
  );
  const [dietaryPreset, setDietaryPreset] = useState<WeddingDietaryPresetKey>(
    () => (wedding?.dietaryPreset as WeddingDietaryPresetKey) || 'custom'
  );

  // Structured 4-desk Hospitality & Helpdesk Directory
  const [hotelDeskPhone, setHotelDeskPhone] = useState<string>(
    () => wedding?.hospitalityDirectory?.hotelDeskPhone || ''
  );
  const [transportDeskPhone, setTransportDeskPhone] = useState<string>(
    () => wedding?.hospitalityDirectory?.transportDeskPhone || ''
  );
  const [medicalDeskPhone, setMedicalDeskPhone] = useState<string>(
    () => wedding?.hospitalityDirectory?.medicalDeskPhone || ''
  );
  const [plannerConciergePhone, setPlannerConciergePhone] = useState<string>(
    () => wedding?.hospitalityDirectory?.plannerConciergePhone || ''
  );
  const [helpdeskContacts, setHelpdeskContacts] = useState<any[]>(() => wedding?.helpdeskContacts || []);

  // Guest ID Privacy & Auto-Delete settings
  const [allowCrewWatermarkedIdView, setAllowCrewWatermarkedIdView] = useState<boolean>(
    () => Boolean(wedding?.allowCrewWatermarkedIdView)
  );
  const [aiOcrEnabled, setAiOcrEnabled] = useState<boolean>(
    () => wedding?.aiOcrEnabled !== false
  );
  const [maskSensitiveIds, setMaskSensitiveIds] = useState<boolean>(
    () => wedding?.maskSensitiveIds !== false
  );
  const [privacyContactEmail, setPrivacyContactEmail] = useState<string>(
    () => wedding?.privacyContactEmail || ''
  );
  const [privacyContactPhoneE164, setPrivacyContactPhoneE164] = useState<string>(
    () => wedding?.privacyContactPhoneE164 || ''
  );

  const [newDietLabel, setNewDietLabel] = useState('');
  const [newDietEarly, setNewDietEarly] = useState(false);
  const [newBeverageLabel, setNewBeverageLabel] = useState('');
  const [newQuestionLabel, setNewQuestionLabel] = useState('');
  const [newQuestionType, setNewQuestionType] = useState<'boolean' | 'text'>('boolean');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: 'info' | 'success' | 'error' } | null>(null);

  useEffect(() => {
    setTiers(wedding?.inviteTiers || []);
    setRsvpConfig({
      ...(wedding?.rsvpConfig || {}),
      dietaryOptions: hydrateDietaryOptions(wedding?.rsvpConfig?.dietaryOptions),
      questions: stripAllergyQuestions(wedding?.rsvpConfig?.questions),
    });
    setVenueCountry(detectCountryFromTimezone(wedding?.venueTimezone, wedding?.venueCountry));
    setVenueTimezone(wedding?.venueTimezone || 'Asia/Kolkata');
    setDietaryPreset((wedding?.dietaryPreset as WeddingDietaryPresetKey) || 'custom');
    setHotelDeskPhone(wedding?.hospitalityDirectory?.hotelDeskPhone || '');
    setTransportDeskPhone(wedding?.hospitalityDirectory?.transportDeskPhone || '');
    setMedicalDeskPhone(wedding?.hospitalityDirectory?.medicalDeskPhone || '');
    setPlannerConciergePhone(wedding?.hospitalityDirectory?.plannerConciergePhone || '');
    setHelpdeskContacts(wedding?.helpdeskContacts || []);
    setAllowCrewWatermarkedIdView(Boolean(wedding?.allowCrewWatermarkedIdView));
    setAiOcrEnabled(wedding?.aiOcrEnabled !== false);
    setMaskSensitiveIds(wedding?.maskSensitiveIds !== false);
    setPrivacyContactEmail(wedding?.privacyContactEmail || '');
    setPrivacyContactPhoneE164(wedding?.privacyContactPhoneE164 || '');
  }, [wedding?._id, wedding?.updatedAt]);

  useEffect(() => {
    weddingApiFetch('/planner/rsvp-suggestions')
      .then((res) => {
        if (Array.isArray(res?.presets)) setPresets(res.presets);
      })
      .catch(() => { });
  }, []);

  const applyFamilyDietaryPreset = (presetKey: Exclude<WeddingDietaryPresetKey, 'custom'>) => {
    const preset = WEDDING_DIETARY_PRESETS.find((p) => p.key === presetKey);
    if (!preset) return;
    setDietaryPreset(presetKey);
    setRsvpConfig((prev: any) => ({
      ...prev,
      dietaryOptions: preset.dietaryOptions.map((o) => ({ ...o })),
      beverageConfig: {
        enabled: preset.beverageEnabled,
        label: prev?.beverageConfig?.label || 'Bar / Drinks Preference',
        options:
          prev?.beverageConfig?.options?.length > 0
            ? prev.beverageConfig.options
            : [
              { key: 'mocktails', label: 'Mocktails / Non-Alcoholic', enabled: true },
              { key: 'wine_beer', label: 'Beer & Wine', enabled: true },
              { key: 'spirits', label: 'Cocktails & Spirits', enabled: true },
            ],
      },
    }));
    setNotice({ text: `Applied "${preset.label}" dietary profile — review tags below and click Save Setup.`, tone: 'info' });
  };

  const applyPresetSuggestion = (preset: any) => {
    setDietaryPreset('custom');
    setRsvpConfig((prev: any) => ({
      ...preset.rsvpConfig,
      dietaryOptions: hydrateDietaryOptions(preset.rsvpConfig?.dietaryOptions),
      questions: stripAllergyQuestions(preset.rsvpConfig?.questions),
      allowMomentsViewerSharing: Boolean(prev?.allowMomentsViewerSharing),
      momentsViewerCapPerHousehold: prev?.momentsViewerCapPerHousehold || 10,
      allowDeclinedGuestMomentsAccess:
        prev?.allowDeclinedGuestMomentsAccess !== undefined ? prev.allowDeclinedGuestMomentsAccess : true,
    }));
    setNotice({ text: `Applied "${preset.label}" starter suggestions — customize freely and click Save Setup.`, tone: 'info' });
  };

  const applySuggestedTiers = () => {
    const allIds = ceremonies.map((c) => String(c._id));
    const mainIds = ceremonies
      .filter((c) => ['mehendi', 'sangeet', 'pheras', 'reception'].includes(c.phaseKey))
      .map((c) => String(c._id));
    const wedRecIds = ceremonies
      .filter((c) => ['pheras', 'reception'].includes(c.phaseKey))
      .map((c) => String(c._id));
    const recIds = ceremonies.filter((c) => c.phaseKey === 'reception').map((c) => String(c._id));

    setTiers([
      {
        tierId: 'tier_close_family',
        label: 'Close Family & VIP — All Ceremonies',
        ceremonyIds: allIds,
        defaultInviteScope: 'sahparivar',
        defaultSeatCap: 5,
        vipTier: 'vip',
        questionVisibility: { showStayNeeded: true, showTravelArrival: true, showAccessibility: true },
        sortOrder: 1,
      },
      {
        tierId: 'tier_main_celebrations',
        label: 'Main Celebrations — Sangeet + Wedding + Reception',
        ceremonyIds: mainIds.length > 0 ? mainIds : allIds,
        defaultInviteScope: 'sahparivar',
        defaultSeatCap: 4,
        vipTier: 'standard',
        questionVisibility: { showStayNeeded: true, showTravelArrival: true, showAccessibility: true },
        sortOrder: 2,
      },
      {
        tierId: 'tier_wedding_reception',
        label: 'Wedding & Reception Only',
        ceremonyIds: wedRecIds.length > 0 ? wedRecIds : allIds,
        defaultInviteScope: 'couple',
        defaultSeatCap: 2,
        vipTier: 'standard',
        questionVisibility: { showStayNeeded: false, showTravelArrival: false, showAccessibility: true },
        sortOrder: 3,
      },
      {
        tierId: 'tier_reception_only',
        label: 'Local Reception Only',
        ceremonyIds: recIds.length > 0 ? recIds : allIds.slice(-1),
        defaultInviteScope: 'individual',
        defaultSeatCap: 1,
        vipTier: 'standard',
        questionVisibility: { showStayNeeded: false, showTravelArrival: false, showAccessibility: false },
        sortOrder: 4,
      },
    ]);
    setNotice({ text: 'Loaded 4 suggested Invite Tiers — edit labels, ceremonies, or caps as needed.', tone: 'info' });
  };

  const addTier = () => {
    setTiers((prev) => [
      ...prev,
      {
        tierId: `tier_${Date.now()}`,
        label: `Custom Tier ${prev.length + 1}`,
        ceremonyIds: ceremonies.map((c) => String(c._id)),
        defaultInviteScope: 'sahparivar',
        defaultSeatCap: 4,
        vipTier: 'standard',
        questionVisibility: { showStayNeeded: true, showTravelArrival: true, showAccessibility: true },
        sortOrder: prev.length + 1,
      },
    ]);
  };

  const addCustomDietaryOption = () => {
    const clean = newDietLabel.trim();
    if (!clean) return;
    const key = clean.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const current = rsvpConfig.dietaryOptions || [];
    if (current.some((d: any) => d.key === key)) return;
    setDietaryPreset('custom');
    setRsvpConfig({
      ...rsvpConfig,
      dietaryOptions: [
        ...current,
        {
          key,
          label: clean,
          enabled: true,
          isChauviharEarlyMeal: newDietEarly,
          sortOrder: current.length + 1,
        },
      ],
    });
    setNewDietLabel('');
    setNewDietEarly(false);
  };

  const ensureStandardQuestion = (
    key: string,
    label: string,
    type: 'boolean' | 'text',
    enabled: boolean
  ) => {
    const current = stripAllergyQuestions(rsvpConfig.questions || []);
    const exists = current.find((q) => q.key === key);
    if (exists) {
      setRsvpConfig({
        ...rsvpConfig,
        questions: current.map((q) => (q.key === key ? { ...q, enabled } : q)),
      });
    } else {
      setRsvpConfig({
        ...rsvpConfig,
        questions: [
          ...current,
          { key, label, type, enabled, pageGroup: 'travel_stay', sortOrder: current.length + 1 },
        ],
      });
    }
  };

  const addCustomQuestion = () => {
    const clean = newQuestionLabel.trim();
    if (!clean) return;
    const key = clean.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const current = stripAllergyQuestions(rsvpConfig.questions || []);
    setRsvpConfig({
      ...rsvpConfig,
      questions: [
        ...current,
        {
          key,
          label: clean,
          type: newQuestionType,
          enabled: true,
          pageGroup: 'travel_stay',
          sortOrder: current.length + 1,
        },
      ],
    });
    setNewQuestionLabel('');
  };

  const handleSaveAll = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const resolvedTimezone = venueTimezone.trim() || 'Asia/Kolkata';
      const cleanedRsvpConfig = {
        ...rsvpConfig,
        momentsViewerCapPerHousehold: Math.min(50, Math.max(1, Number(rsvpConfig?.momentsViewerCapPerHousehold) || 10)),
        prepReminderLeadMinutes: Math.min(360, Math.max(15, Number(rsvpConfig?.prepReminderLeadMinutes) || 120)),
        transitBufferMinutes: Math.min(360, Math.max(0, Number(rsvpConfig?.transitBufferMinutes ?? 45) || 0)),
        minAttendanceWindowMinutes: Math.min(180, Math.max(0, Number(rsvpConfig?.minAttendanceWindowMinutes ?? 60) || 0)),
        questions: stripAllergyQuestions(rsvpConfig?.questions || []),
      };
      const clampedTiers = tiers.map((t) => ({
        ...t,
        defaultSeatCap:
          t.defaultInviteScope === 'individual'
            ? 1
            : t.defaultInviteScope === 'couple'
            ? 2
            : Math.min(30, Math.max(1, Number(t.defaultSeatCap) || 4)),
      }));
      const hospitalityDirectory = {
        hotelDeskPhone: hotelDeskPhone.trim() || null,
        transportDeskPhone: transportDeskPhone.trim() || null,
        medicalDeskPhone: medicalDeskPhone.trim() || null,
        plannerConciergePhone: plannerConciergePhone.trim() || null,
      };
      const invitePayload: Record<string, any> = {
        inviteTiers: clampedTiers,
        rsvpConfig: cleanedRsvpConfig,
        hospitalityDirectory,
        helpdeskContacts,
        allowCrewWatermarkedIdView,
        aiOcrEnabled,
        maskSensitiveIds,
        privacyContactEmail: privacyContactEmail.trim(),
        privacyContactPhoneE164: privacyContactPhoneE164.trim(),
        venueTimezone: resolvedTimezone,
      };

      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/invite-config`, {
        method: 'PATCH',
        body: JSON.stringify(invitePayload),
      });

      try {
        await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}`, {
          method: 'PATCH',
          body: JSON.stringify({
            venueCountry: venueCountry === 'CUSTOM' ? 'CUSTOM' : venueCountry,
            venueTimezone: resolvedTimezone,
            dietaryPreset,
          }),
        });
      } catch (secondErr: any) {
        setNotice({
          text: `Guest setup & helpdesk saved, but country/timezone update failed: ${
            secondErr?.message || 'Unknown error'
          }. Please retry Save Setup.`,
          tone: 'error',
        });
        await onSaved();
        return;
      }

      setNotice({ text: 'Saved wedding setup, dietary tags, helpdesk contacts, and guest privacy settings.', tone: 'success' });
      await onSaved();
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to save wedding setup configuration', tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const dietaryList: any[] = hydrateDietaryOptions(rsvpConfig?.dietaryOptions);
  const questionsList: any[] = stripAllergyQuestions(rsvpConfig?.questions || []);
  const beverageEnabled = Boolean(rsvpConfig?.beverageConfig?.enabled);

  const isQuestionOn = (key: string, defaultOn: boolean) => {
    const hit = questionsList.find((q) => q.key === key);
    return hit ? Boolean(hit.enabled) : defaultOn;
  };
  const customQuestions = questionsList.filter(
    (q) => !['song_request', 'wheelchair_need', 'crib_need'].includes(String(q.key))
  );

  return (
    <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none pb-28 lg:pb-6 space-y-3">
      {notice && (
        <div
          className={`rounded-xl px-3.5 py-2 text-xs font-medium flex items-center justify-between gap-2 border ${
            notice.tone === 'error'
              ? 'bg-rose-50/90 dark:bg-rose-950/35 border-rose-200/80 dark:border-rose-500/30 text-rose-900 dark:text-rose-200'
              : notice.tone === 'success'
              ? 'bg-emerald-50/90 dark:bg-emerald-950/35 border-emerald-200/80 dark:border-emerald-500/30 text-emerald-950 dark:text-emerald-200'
              : 'bg-amber-500/[0.08] dark:bg-amber-500/[0.11] border-amber-500/25 text-amber-950 dark:text-amber-200'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notice"
            className="tahoe-touch-target relative w-6 h-6 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Calm Segmented Sub-Tab Bar + Primary Save CTA */}
      <div className="salon-tahoe-grid-card rounded-2xl p-2 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 overflow-x-auto scrollbar-none">
          <SalonSegmentedControl
            layoutId="wedding-setup-details-tabs"
            ariaLabel="Wedding Setup Sections"
            value={activeTab}
            onChange={(val) => setActiveTab(val as SetupSubTab)}
            options={[
              { value: 'core', label: 'Core & Dietary' },
              { value: 'tiers', label: `Invite Tiers (${tiers.length})` },
              { value: 'helpdesk', label: 'Helpdesk & Buffers' },
              { value: 'privacy', label: 'Guest ID Privacy' },
              { value: 'sender', label: 'WhatsApp Sender' },
            ]}
          />
        </div>
        <button
          type="button"
          data-wedding-mutating="true"
          disabled={saving}
          onClick={handleSaveAll}
          className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? 'Saving' : 'Save Setup'}</span>
        </button>
      </div>

      {/* TAB 1..4 inside fieldset guard for view-only setup enforcement */}
      <fieldset disabled={isReadOnly} className="min-w-0 space-y-3 border-0 p-0 m-0">
      {/* TAB 1: CORE & DIETARY */}
      {activeTab === 'core' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 items-start">
          <div className="space-y-3">
            {/* Global Destination Country -> Auto-Timezone */}
            <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
              <div className="space-y-0.5">
                <h4 className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  Destination Country &amp; Local Timezone
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  All ceremony schedules, WhatsApp reminders, and check-in cutoffs sync to this local venue clock.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Wedding Country
                  </span>
                  <SalonSelect
                    aria-label="Wedding Country"
                    value={venueCountry}
                    onChange={(e) => {
                      const nextCode = e.target.value;
                      setVenueCountry(nextCode);
                      if (nextCode !== 'CUSTOM') {
                        setVenueTimezone(getTimezoneForCountry(nextCode, venueTimezone));
                      }
                    }}
                    className="w-full h-9 rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                  >
                    {WEDDING_COUNTRY_TIMEZONES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </SalonSelect>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    {venueCountry === 'CUSTOM' ? 'Custom IANA Timezone' : 'Auto-Selected Timezone'}
                  </span>
                  <input
                    type="text"
                    value={venueTimezone}
                    readOnly={venueCountry !== 'CUSTOM'}
                    onChange={(e) => setVenueTimezone(e.target.value)}
                    placeholder="e.g. Asia/Kolkata or Europe/Zurich"
                    className={`${WEDDING_SLATE_INPUT_CLASS} font-mono text-[11.5px] ${venueCountry !== 'CUSTOM' ? 'opacity-80' : ''
                      }`}
                  />
                </label>
              </div>
            </section>

            {/* Family Dietary Presets + Meal Tags */}
            <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                    <Utensils className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    Family Dietary Profile &amp; RSVP Meal Tags
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Pick a 1-click family catering preset or customize individual meal options.
                  </p>
                </div>
                <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                  {dietaryList.filter((d) => d.enabled).length} active
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {WEDDING_DIETARY_PRESETS.map((preset) => {
                  const selected = dietaryPreset === preset.key;
                  return (
                    <button
                      key={preset.key}
                      type="button"
                      data-wedding-mutating="true"
                      onClick={() => applyFamilyDietaryPreset(preset.key)}
                      className={`text-left rounded-xl p-2.5 border transition cursor-pointer ${selected
                        ? 'bg-teal-50/90 dark:bg-teal-950/40 border-teal-600/70 dark:border-teal-400/50'
                        : 'bg-white/85 dark:bg-[#17181b] border-slate-200/80 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                        }`}
                    >
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        {preset.label}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 leading-snug mt-0.5">
                        {preset.subtitle}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1.5">
                {dietaryList.map((opt, idx) => (
                  <div
                    key={`${opt.key}-${idx}`}
                    className="salon-tahoe-inset-well rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(opt.enabled)}
                      aria-label={`Toggle ${opt.label}`}
                      onClick={() => {
                        setDietaryPreset('custom');
                        const next = [...dietaryList];
                        next[idx] = { ...opt, enabled: !opt.enabled };
                        setRsvpConfig({ ...rsvpConfig, dietaryOptions: next });
                      }}
                      className={`w-8 h-4.5 rounded-full inline-flex items-center transition-colors shrink-0 cursor-pointer ${opt.enabled ? 'bg-teal-600' : 'bg-slate-300 dark:bg-white/20'
                        }`}
                    >
                      <span
                        className={`w-3.5 h-3.5 rounded-full bg-white shadow-sm transition-transform ${opt.enabled ? 'translate-x-[16px]' : 'translate-x-[2px]'
                          }`}
                      />
                    </button>
                    <input
                      type="text"
                      value={opt.label}
                      onChange={(e) => {
                        setDietaryPreset('custom');
                        const next = [...dietaryList];
                        next[idx] = { ...opt, label: e.target.value };
                        setRsvpConfig({ ...rsvpConfig, dietaryOptions: next });
                      }}
                      className="flex-1 min-w-0 bg-transparent text-xs font-medium text-slate-900 dark:text-white focus:outline-none"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      {opt.isChauviharEarlyMeal && (
                        <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                          Early Sunset
                        </span>
                      )}
                      <button
                        type="button"
                        data-wedding-mutating="true"
                        aria-label={`Remove ${opt.label}`}
                        data-tahoe-tooltip="Remove meal tag"
                        onClick={() => {
                          setDietaryPreset('custom');
                          setRsvpConfig({
                            ...rsvpConfig,
                            dietaryOptions: dietaryList.filter((_, i) => i !== idx),
                          });
                        }}
                        className="text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="text"
                  value={newDietLabel}
                  onChange={(e) => setNewDietLabel(e.target.value)}
                  placeholder="Add tag (e.g. Satvik, Halal, Vegan, Chauvihar)"
                  className="flex-1 min-w-[160px] h-8 rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/10 px-2.5 text-base md:text-xs"
                />
                <button
                  type="button"
                  data-wedding-mutating="true"
                  onClick={() => setNewDietEarly((v) => !v)}
                  className={`h-8 px-2.5 rounded-xl text-[11px] font-semibold cursor-pointer border transition ${newDietEarly
                    ? 'bg-amber-100/90 dark:bg-amber-950/40 border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-200'
                    : 'bg-white/80 dark:bg-[#17181b] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300'
                    }`}
                >
                  {newDietEarly ? 'Early Sunset: On' : 'Early Sunset'}
                </button>
                <button
                  type="button"
                  data-wedding-mutating="true"
                  onClick={addCustomDietaryOption}
                  className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add</span>
                </button>
              </div>

              <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] space-y-2.5">
                <WeddingTahoeToggle
                  compact
                  checked={beverageEnabled}
                  onChange={(checked) => {
                    setDietaryPreset('custom');
                    setRsvpConfig({
                      ...rsvpConfig,
                      beverageConfig: {
                        enabled: checked,
                        label: rsvpConfig?.beverageConfig?.label || 'Bar / Drinks Preference',
                        options:
                          rsvpConfig?.beverageConfig?.options?.length > 0
                            ? rsvpConfig.beverageConfig.options
                            : [
                              { key: 'mocktails', label: 'Mocktails / Non-Alcoholic', enabled: true },
                              { key: 'wine_beer', label: 'Beer & Wine', enabled: true },
                              { key: 'spirits', label: 'Cocktails & Spirits', enabled: true },
                            ],
                      },
                    });
                  }}
                  label="Bar / Drinks Option on RSVP"
                  description="Keep off for dry celebrations; individual dry ceremonies can also override this"
                />

                {beverageEnabled && (
                  <div className="salon-tahoe-inset-well rounded-xl p-3 space-y-2">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                        Beverage Section Label on Guest RSVP
                      </span>
                      <input
                        type="text"
                        value={rsvpConfig?.beverageConfig?.label || 'Bar / Drinks Preference'}
                        onChange={(e) =>
                          setRsvpConfig({
                            ...rsvpConfig,
                            beverageConfig: {
                              ...rsvpConfig?.beverageConfig,
                              enabled: true,
                              label: e.target.value,
                            },
                          })
                        }
                        className="w-full h-8 rounded-lg bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
                      />
                    </label>
                    <div className="space-y-1.5">
                      {(rsvpConfig?.beverageConfig?.options || []).map((bOpt: any, bIdx: number) => (
                        <div
                          key={bOpt.key || bIdx}
                          className="rounded-lg bg-white/85 dark:bg-[#14151a] border border-slate-200/75 dark:border-white/10 px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <button
                            type="button"
                            role="switch"
                            aria-checked={bOpt.enabled !== false}
                            onClick={() => {
                              const nextOpts = [...(rsvpConfig?.beverageConfig?.options || [])];
                              nextOpts[bIdx] = { ...bOpt, enabled: !(bOpt.enabled !== false) };
                              setRsvpConfig({
                                ...rsvpConfig,
                                beverageConfig: { ...rsvpConfig.beverageConfig, options: nextOpts },
                              });
                            }}
                            className={`w-7 h-4 rounded-full inline-flex items-center transition-colors shrink-0 cursor-pointer ${
                              bOpt.enabled !== false ? 'bg-teal-600' : 'bg-slate-300 dark:bg-white/20'
                            }`}
                          >
                            <span
                              className={`w-3 h-3 rounded-full bg-white shadow-sm transition-transform ${
                                bOpt.enabled !== false ? 'translate-x-[13px]' : 'translate-x-[2px]'
                              }`}
                            />
                          </button>
                          <input
                            type="text"
                            value={bOpt.label || ''}
                            onChange={(e) => {
                              const nextOpts = [...(rsvpConfig?.beverageConfig?.options || [])];
                              nextOpts[bIdx] = { ...bOpt, label: e.target.value };
                              setRsvpConfig({
                                ...rsvpConfig,
                                beverageConfig: { ...rsvpConfig.beverageConfig, options: nextOpts },
                              });
                            }}
                            className="flex-1 min-w-0 bg-transparent text-xs font-medium text-slate-900 dark:text-white focus:outline-none"
                          />
                          <button
                            type="button"
                            data-wedding-mutating="true"
                            aria-label={`Remove beverage option ${bOpt.label}`}
                            onClick={() => {
                              const nextOpts = (rsvpConfig?.beverageConfig?.options || []).filter(
                                (_: any, i: number) => i !== bIdx
                              );
                              setRsvpConfig({
                                ...rsvpConfig,
                                beverageConfig: { ...rsvpConfig.beverageConfig, options: nextOpts },
                              });
                            }}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newBeverageLabel}
                        onChange={(e) => setNewBeverageLabel(e.target.value)}
                        placeholder="Add beverage option (e.g. Zero-Proof Mocktails)"
                        className="flex-1 h-8 rounded-lg bg-white/82 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/10 px-2.5 text-base md:text-xs"
                      />
                      <button
                        type="button"
                        data-wedding-mutating="true"
                        onClick={() => {
                          const label = newBeverageLabel.trim();
                          if (!label) return;
                          const key = label.toLowerCase().replace(/[^a-z0-9]+/g, '_') || `bev_${Date.now()}`;
                          const existingOpts = rsvpConfig?.beverageConfig?.options || [];
                          setRsvpConfig({
                            ...rsvpConfig,
                            beverageConfig: {
                              ...rsvpConfig?.beverageConfig,
                              enabled: true,
                              options: [...existingOpts, { key, label, enabled: true }],
                            },
                          });
                          setNewBeverageLabel('');
                        }}
                        className="h-8 px-3 rounded-lg salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>

          <div className="space-y-3">
            {/* Guest RSVP Prompts */}
            <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
              <h4 className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <Wine className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                Guest RSVP Prompts &amp; Remote Viewer Pass
              </h4>

              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pb-1">
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                      RSVP Deadline (Optional)
                    </span>
                    <SalonDatePicker
                      value={
                        rsvpConfig?.rsvpDeadline
                          ? new Date(rsvpConfig.rsvpDeadline).toISOString().slice(0, 10)
                          : ''
                      }
                      onChange={(e) =>
                        setRsvpConfig({
                          ...rsvpConfig,
                          rsvpDeadline: e.target.value ? new Date(e.target.value).toISOString() : null,
                        })
                      }
                      className="h-9 w-full rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-3 text-base md:text-xs text-slate-900 dark:text-white"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                      Gift / Shagun Policy
                    </span>
                    <SalonSelect
                      aria-label="Gift or Shagun Policy"
                      value={rsvpConfig?.giftPolicy || 'none'}
                      onChange={(e) =>
                        setRsvpConfig({
                          ...rsvpConfig,
                          giftPolicy: e.target.value,
                        })
                      }
                      className="h-9 w-full rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                    >
                      <option value="none">No Note Shown</option>
                      <option value="blessings_only">Your Blessings Only</option>
                      <option value="no_boxed_gifts">No Boxed Gifts Please</option>
                      <option value="custom">Custom Family Note</option>
                    </SalonSelect>
                  </label>
                </div>

                {rsvpConfig?.giftPolicy === 'custom' && (
                  <input
                    type="text"
                    value={rsvpConfig?.giftPolicyNote || ''}
                    onChange={(e) =>
                      setRsvpConfig({ ...rsvpConfig, giftPolicyNote: e.target.value })
                    }
                    placeholder="e.g. Your presence and blessings are the greatest gift."
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                )}

                <WeddingTahoeToggle
                  compact
                  checked={rsvpConfig?.allowMaybeRsvp !== false}
                  onChange={(v) => setRsvpConfig({ ...rsvpConfig, allowMaybeRsvp: v })}
                  label='Allow "Maybe / Decide Later" RSVP'
                  description="Lets uncertain guests hold their spot without declining prematurely"
                />
                <WeddingTahoeToggle
                  compact
                  checked={rsvpConfig?.allowDanceOptIn !== false}
                  onChange={(v) => setRsvpConfig({ ...rsvpConfig, allowDanceOptIn: v })}
                  label="Sangeet Performance / Dance Opt-In"
                  description="Collects family dance sign-ups & group notes during RSVP"
                />
                <WeddingTahoeToggle
                  compact
                  checked={rsvpConfig?.allowPlusOneRequests !== false}
                  onChange={(v) => setRsvpConfig({ ...rsvpConfig, allowPlusOneRequests: v })}
                  label="Allow Guests to Request +1 Seat"
                  description="Shows a Request +1 option on Individual, Couple, and Named Only invites when seat limit is reached (Sahparivar stays open)"
                />
                <WeddingTahoeToggle
                  compact
                  checked={
                    rsvpConfig?.requireIdProofForOutstation !== undefined
                      ? Boolean(rsvpConfig.requireIdProofForOutstation)
                      : wedding?.weddingMode !== 'local'
                  }
                  onChange={(v) => setRsvpConfig({ ...rsvpConfig, requireIdProofForOutstation: v })}
                  label="Prompt Check-In ID Proof for Outstation / NRI Guests"
                  description="Auto-hidden for Local guests and 1-day city weddings to keep RSVP fast"
                />
                <WeddingTahoeToggle
                  compact
                  checked={isQuestionOn('song_request', true)}
                  onChange={(v) =>
                    ensureStandardQuestion('song_request', 'Sangeet Song Request', 'text', v)
                  }
                  label="Song Request Prompt"
                  description="Lets guests suggest their favourite track for Sangeet / DJ"
                />
                <WeddingTahoeToggle
                  compact
                  checked={isQuestionOn('wheelchair_need', true)}
                  onChange={(v) =>
                    ensureStandardQuestion('wheelchair_need', 'Senior / Wheelchair Assistance', 'boolean', v)
                  }
                  label="Senior / Wheelchair Assistance Toggle"
                  description="Flags mobility support for lift-adjacent rooms and golf carts"
                />
                <WeddingTahoeToggle
                  compact
                  checked={isQuestionOn('crib_need', true)}
                  onChange={(v) =>
                    ensureStandardQuestion('crib_need', 'Baby Crib / Extra Bed Needed', 'boolean', v)
                  }
                  label="Baby / Crib Request Toggle"
                  description="Helps hotel desk pre-stage cribs before family arrival"
                />
              </div>

              {customQuestions.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {customQuestions.map((q) => (
                    <div
                      key={q.key}
                      className="salon-tahoe-inset-well rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        role="switch"
                        aria-checked={Boolean(q.enabled)}
                        aria-label={`Toggle ${q.label}`}
                        onClick={() =>
                          setRsvpConfig({
                            ...rsvpConfig,
                            questions: questionsList.map((item) =>
                              item.key === q.key ? { ...item, enabled: !item.enabled } : item
                            ),
                          })
                        }
                        className={`w-8 h-4.5 rounded-full inline-flex items-center transition-colors shrink-0 cursor-pointer ${q.enabled ? 'bg-teal-600' : 'bg-slate-300 dark:bg-white/20'
                          }`}
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded-full bg-white shadow-sm transition-transform ${q.enabled ? 'translate-x-[16px]' : 'translate-x-[2px]'
                            }`}
                        />
                      </button>
                      <span className="flex-1 text-xs font-medium text-slate-900 dark:text-white whitespace-normal break-words">
                        {q.label}
                      </span>
                      <span className="text-[10px] font-semibold uppercase text-slate-400 shrink-0">
                        {q.type}
                      </span>
                      <button
                        type="button"
                        data-wedding-mutating="true"
                        aria-label={`Remove question ${q.label}`}
                        data-tahoe-tooltip="Remove question"
                        onClick={() =>
                          setRsvpConfig({
                            ...rsvpConfig,
                            questions: questionsList.filter((item) => item.key !== q.key),
                          })
                        }
                        className="tahoe-touch-target relative w-6 h-6 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newQuestionLabel}
                  onChange={(e) => setNewQuestionLabel(e.target.value)}
                  placeholder="Add custom prompt (e.g. Need Mehendi Artist Slot?)"
                  className="flex-1 h-8 rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/10 px-2.5 text-base md:text-xs"
                />
                <SalonSelect
                  value={newQuestionType}
                  onChange={(e) => setNewQuestionType(e.target.value as 'boolean' | 'text')}
                  className="h-8 rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/10 px-2 text-base md:text-xs"
                >
                  <option value="boolean">Yes / No</option>
                  <option value="text">Text</option>
                </SalonSelect>
                <button
                  type="button"
                  data-wedding-mutating="true"
                  onClick={addCustomQuestion}
                  className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 cursor-pointer"
                >
                  Add
                </button>
              </div>

              <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] space-y-2">
                <WeddingTahoeToggle
                  compact
                  checked={Boolean(rsvpConfig?.allowMomentsViewerSharing)}
                  onChange={(v) => setRsvpConfig({ ...rsvpConfig, allowMomentsViewerSharing: v })}
                  label="Read-Only Moments Viewer Pass (0 Physical Seats)"
                  description="Lets confirmed families share a BTS highlights & blessings pass with distant relatives"
                />
                <WeddingTahoeToggle
                  compact
                  checked={rsvpConfig?.allowDeclinedGuestMomentsAccess !== false}
                  onChange={(v) => setRsvpConfig({ ...rsvpConfig, allowDeclinedGuestMomentsAccess: v })}
                  label="Allow Declined Guests to View Moments"
                  description="Let invited families who cannot attend in person still browse approved wedding photos & blessings."
                />
                {rsvpConfig?.allowMomentsViewerSharing && (
                  <div className="salon-tahoe-inset-well rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-600 dark:text-zinc-300 inline-flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      Max remote viewer passes per household
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={rsvpConfig?.momentsViewerCapPerHousehold ?? 10}
                      onChange={(e) =>
                        setRsvpConfig({
                          ...rsvpConfig,
                          momentsViewerCapPerHousehold: e.target.value === '' ? '' : Number(e.target.value),
                        })
                      }
                      onBlur={() =>
                        setRsvpConfig({
                          ...rsvpConfig,
                          momentsViewerCapPerHousehold: Math.min(50, Math.max(1, Number(rsvpConfig?.momentsViewerCapPerHousehold) || 10)),
                        })
                      }
                      className="w-16 h-8 rounded-lg bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs tabular-nums"
                    />
                  </div>
                )}
              </div>
            </section>

            {/* Optional 1-Click Culture & Family Profile Smart Suggestions */}
            {presets.length > 0 && (
              <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-2.5">
                <p className="text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  Optional Culture Smart Suggestions
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {presets.map((p) => (
                    <button
                      key={p.presetKey}
                      type="button"
                      data-wedding-mutating="true"
                      onClick={() => applyPresetSuggestion(p)}
                      className={`h-8 px-3 rounded-xl text-xs font-semibold transition cursor-pointer ${rsvpConfig?.presetSource === p.presetKey
                        ? 'bg-teal-700 text-white'
                        : 'salon-tahoe-control-pill text-slate-700 dark:text-zinc-200'
                        }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: INVITE TIERS */}
      {activeTab === 'tiers' && (
        <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                Reusable Event Invite Tiers ({tiers.length})
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                Assign a tier in 1 click to auto-set ceremonies, Sahparivar scope, seat cap &amp; stay visibility
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-wedding-mutating="true"
                onClick={applySuggestedTiers}
                className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
              >
                Suggested 4 Tiers
              </button>
              <button
                type="button"
                data-wedding-mutating="true"
                onClick={addTier}
                className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Tier</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
            {tiers.map((tier, tIdx) => {
              const tierCids = new Set((tier.ceremonyIds || []).map(String));
              return (
                <div
                  key={`${tier.tierId}-${tIdx}`}
                  className="salon-tahoe-inset-well rounded-xl p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={tier.label}
                      onChange={(e) => {
                        const next = [...tiers];
                        next[tIdx] = { ...tier, label: e.target.value };
                        setTiers(next);
                      }}
                      className="flex-1 h-8 rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs font-semibold text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      aria-label={`Remove tier ${tier.label}`}
                      data-tahoe-tooltip="Remove invite tier"
                      onClick={() => setTiers(tiers.filter((_, i) => i !== tIdx))}
                      className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-500/10 text-slate-400 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-1">
                      <span className="text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
                        Default Scope
                      </span>
                      <SalonSelect
                        value={tier.defaultInviteScope || 'sahparivar'}
                        onChange={(e) => {
                          const nextScope = e.target.value;
                          const nextCap =
                            nextScope === 'individual' ? 1 : nextScope === 'couple' ? 2 : tier.defaultSeatCap || 4;
                          const next = [...tiers];
                          next[tIdx] = { ...tier, defaultInviteScope: nextScope, defaultSeatCap: nextCap };
                          setTiers(next);
                        }}
                        className="w-full h-8 rounded-lg bg-white/82 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs"
                      >
                        <option value="sahparivar">Sahparivar (Family)</option>
                        <option value="couple">Couple (2)</option>
                        <option value="individual">Individual (1)</option>
                        <option value="named_only">Named Only</option>
                      </SalonSelect>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
                        Seat Cap
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={30}
                        disabled={tier.defaultInviteScope === 'individual' || tier.defaultInviteScope === 'couple'}
                        value={
                          tier.defaultInviteScope === 'individual'
                            ? 1
                            : tier.defaultInviteScope === 'couple'
                              ? 2
                              : tier.defaultSeatCap ?? 4
                        }
                        onChange={(e) => {
                          const next = [...tiers];
                          next[tIdx] = {
                            ...tier,
                            defaultSeatCap: e.target.value === '' ? '' : Number(e.target.value),
                          };
                          setTiers(next);
                        }}
                        onBlur={() => {
                          const next = [...tiers];
                          next[tIdx] = {
                            ...tier,
                            defaultSeatCap: Math.min(30, Math.max(1, Number(tier.defaultSeatCap) || 4)),
                          };
                          setTiers(next);
                        }}
                        className="w-full h-8 rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs tabular-nums disabled:opacity-60"
                      />
                    </label>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400 tabular-nums">
                      Unlocked Ceremonies ({tierCids.size}/{ceremonies.length})
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {ceremonies.map((c) => {
                        const cid = String(c._id);
                        const on = tierCids.has(cid);
                        return (
                          <button
                            key={cid}
                            type="button"
                            onClick={() => {
                              const nextIds = on
                                ? Array.from(tierCids).filter((x) => x !== cid)
                                : [...Array.from(tierCids), cid];
                              const next = [...tiers];
                              next[tIdx] = { ...tier, ceremonyIds: nextIds };
                              setTiers(next);
                            }}
                            className={`px-2 py-1 rounded-lg text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition ${on
                              ? 'bg-teal-700 text-white'
                              : 'bg-white/80 dark:bg-[#17181b] border border-slate-200/75 dark:border-white/10 text-slate-600 dark:text-zinc-300'
                              }`}
                          >
                            {on && <Check className="w-2.5 h-2.5" />}
                            <span>{c.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-0.5">
                    <WeddingTahoeToggle
                      compact
                      checked={tier.questionVisibility?.showStayNeeded !== false}
                      onChange={(checked) => {
                        const next = [...tiers];
                        next[tIdx] = {
                          ...tier,
                          questionVisibility: {
                            ...(tier.questionVisibility || {}),
                            showStayNeeded: checked,
                          },
                        };
                        setTiers(next);
                      }}
                      label="Ask Hotel Stay"
                    />
                    <WeddingTahoeToggle
                      compact
                      checked={tier.questionVisibility?.showTravelArrival !== false}
                      onChange={(checked) => {
                        const next = [...tiers];
                        next[tIdx] = {
                          ...tier,
                          questionVisibility: {
                            ...(tier.questionVisibility || {}),
                            showTravelArrival: checked,
                          },
                        };
                        setTiers(next);
                      }}
                      label="Ask Arrival Travel"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 3: HELPDESK & BUFFERS */}
      {activeTab === 'helpdesk' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 items-start">
          {/* Structured 4-Desk Hospitality Directory */}
          <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <HeartPulse className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  Hospitality &amp; Helpdesk Directory
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Surfaced as 1-tap call cards inside Guest Helpdesk &amp; Host Lounge
                </p>
              </div>
              <button
                type="button"
                data-wedding-mutating="true"
                onClick={() =>
                  setHelpdeskContacts((prev) => [
                    ...prev,
                    {
                      contactId: `hd_${Date.now()}`,
                      category: 'hotel_desk',
                      label: 'Additional Desk',
                      contactName: '',
                      phoneE164: '+91',
                      deskLocation: '',
                    },
                  ])
                }
                className="tahoe-touch-target relative h-7 px-2.5 rounded-lg bg-teal-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3 h-3" />
                <span>Extra Contact</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300 inline-flex items-center gap-1">
                  <Phone className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                  Hotel Front Desk
                </span>
                <input
                  type="tel"
                  value={hotelDeskPhone}
                  onChange={(e) => setHotelDeskPhone(e.target.value)}
                  placeholder="+91 98201 10001"
                  className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300 inline-flex items-center gap-1">
                  <Phone className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                  Transport &amp; Logistics Desk
                </span>
                <input
                  type="tel"
                  value={transportDeskPhone}
                  onChange={(e) => setTransportDeskPhone(e.target.value)}
                  placeholder="+91 98201 10002"
                  className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300 inline-flex items-center gap-1">
                  <Phone className="w-3 h-3 text-rose-600 dark:text-rose-400" />
                  Medical / Wheelchair Desk
                </span>
                <input
                  type="tel"
                  value={medicalDeskPhone}
                  onChange={(e) => setMedicalDeskPhone(e.target.value)}
                  placeholder="+91 98201 10003"
                  className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300 inline-flex items-center gap-1">
                  <Phone className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                  Planner Concierge
                </span>
                <input
                  type="tel"
                  value={plannerConciergePhone}
                  onChange={(e) => setPlannerConciergePhone(e.target.value)}
                  placeholder="+91 98201 10004"
                  className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                />
              </label>
            </div>

            {helpdeskContacts.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.08]">
                <p className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                  Additional Named Desk Contacts ({helpdeskContacts.length})
                </p>
                {helpdeskContacts.map((c, idx) => (
                  <div
                    key={c.contactId || idx}
                    className="salon-tahoe-inset-well rounded-xl p-2.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <SalonSelect
                        value={c.category || 'hotel_desk'}
                        onChange={(e) => {
                          const next = [...helpdeskContacts];
                          next[idx] = { ...c, category: e.target.value };
                          setHelpdeskContacts(next);
                        }}
                        className="flex-1 h-8 rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs font-semibold"
                      >
                        <option value="hotel_desk">Hotel Check-In Desk</option>
                        <option value="transport">Transport &amp; Pickups</option>
                        <option value="medical_wheelchair">Medical &amp; Wheelchair</option>
                        <option value="planner_desk">Planner Concierge</option>
                        <option value="emergency">Emergency Support</option>
                      </SalonSelect>
                      <button
                        type="button"
                        data-wedding-mutating="true"
                        aria-label="Remove helpdesk contact"
                        data-tahoe-tooltip="Remove contact"
                        onClick={() =>
                          setHelpdeskContacts(helpdeskContacts.filter((_, i) => i !== idx))
                        }
                        className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-500/10 text-slate-400 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={c.label || ''}
                        onChange={(e) => {
                          const next = [...helpdeskContacts];
                          next[idx] = { ...c, label: e.target.value };
                          setHelpdeskContacts(next);
                        }}
                        placeholder="Desk Label (e.g. Doctor On-Call)"
                        className="h-8 rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                      />
                      <input
                        type="tel"
                        value={c.phoneE164 || ''}
                        onChange={(e) => {
                          const next = [...helpdeskContacts];
                          next[idx] = { ...c, phoneE164: e.target.value };
                          setHelpdeskContacts(next);
                        }}
                        placeholder="+91 98201 10001"
                        className="h-8 rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs tabular-nums"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Reminder Buffers + Standard Hotel Check-In/Out Policy */}
          <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
            <h4 className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              Reminder Buffers &amp; Hotel Check-In Policy
            </h4>

            <div className="space-y-2.5">
              <WeddingTahoeToggle
                compact
                checked={rsvpConfig?.prepReminderEnabled !== false}
                onChange={(v) => setRsvpConfig({ ...rsvpConfig, prepReminderEnabled: v })}
                label="Automated Ceremony Reminders"
                description="Send WhatsApp prep nudges before each invited ceremony starts"
              />
              {rsvpConfig?.prepReminderEnabled !== false && (
                <div className="salon-tahoe-inset-well rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-600 dark:text-zinc-300">
                    Ceremony Reminder Lead Time (default 120 min)
                  </span>
                  <div className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-zinc-200">
                    <input
                      type="number"
                      min={15}
                      max={360}
                      value={rsvpConfig?.prepReminderLeadMinutes ?? 120}
                      onChange={(e) =>
                        setRsvpConfig({
                          ...rsvpConfig,
                          prepReminderLeadMinutes: e.target.value === '' ? '' : Number(e.target.value),
                        })
                      }
                      onBlur={() =>
                        setRsvpConfig({
                          ...rsvpConfig,
                          prepReminderLeadMinutes: Math.max(
                            15,
                            Math.min(360, Number(rsvpConfig?.prepReminderLeadMinutes) || 120)
                          ),
                        })
                      }
                      className="w-16 h-8 rounded-lg bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs tabular-nums"
                    />
                    <span>min</span>
                  </div>
                </div>
              )}

              <WeddingTahoeToggle
                compact
                checked={rsvpConfig?.gate3TravelFilterEnabled !== false}
                onChange={(v) => setRsvpConfig({ ...rsvpConfig, gate3TravelFilterEnabled: v })}
                label="Arrival-Aware Reminder Filter"
                description="Automatically skips reminders for flights landing after a ceremony ends"
              />
              {rsvpConfig?.gate3TravelFilterEnabled !== false && (
                <div className="salon-tahoe-inset-well rounded-xl p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-slate-700 dark:text-zinc-300">
                      Transit Buffer (default 45 min)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={360}
                        value={rsvpConfig?.transitBufferMinutes ?? 45}
                        onChange={(e) =>
                          setRsvpConfig({
                            ...rsvpConfig,
                            transitBufferMinutes: e.target.value === '' ? '' : Number(e.target.value),
                          })
                        }
                        onBlur={() =>
                          setRsvpConfig({
                            ...rsvpConfig,
                            transitBufferMinutes: Math.max(
                              0,
                              Math.min(360, Number(rsvpConfig?.transitBufferMinutes || 0))
                            ),
                          })
                        }
                        className="w-16 h-8 rounded-lg bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs tabular-nums"
                      />
                      <span className="text-slate-500 dark:text-zinc-400">min</span>
                    </div>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-slate-700 dark:text-zinc-300">
                      Min Attendance Window
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={180}
                        value={rsvpConfig?.minAttendanceWindowMinutes ?? 60}
                        onChange={(e) =>
                          setRsvpConfig({
                            ...rsvpConfig,
                            minAttendanceWindowMinutes: e.target.value === '' ? '' : Number(e.target.value),
                          })
                        }
                        onBlur={() =>
                          setRsvpConfig({
                            ...rsvpConfig,
                            minAttendanceWindowMinutes: Math.max(
                              0,
                              Math.min(180, Number(rsvpConfig?.minAttendanceWindowMinutes || 0))
                            ),
                          })
                        }
                        className="w-16 h-8 rounded-lg bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs tabular-nums"
                      />
                      <span className="text-slate-500 dark:text-zinc-400">min</span>
                    </div>
                  </label>
                </div>
              )}
            </div>

            <div className="pt-2.5 border-t border-slate-200/70 dark:border-white/[0.08] space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <span className="text-[10.5px] font-semibold text-slate-600 dark:text-zinc-300 inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    Standard Hotel Check-In
                  </span>
                  <SalonSelect
                    aria-label="Standard Hotel Check-In Time"
                    value={`${rsvpConfig?.hotelCheckInHour ?? 14}:${String(rsvpConfig?.hotelCheckInMinute ?? 0).padStart(2, '0')}`}
                    onChange={(e) => {
                      const [h, m] = e.target.value.split(':').map(Number);
                      setRsvpConfig({
                        ...rsvpConfig,
                        hotelCheckInHour: Number.isFinite(h) ? h : 14,
                        hotelCheckInMinute: Number.isFinite(m) ? m : 0,
                      });
                    }}
                    className="w-full h-8 rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs tabular-nums"
                  >
                    {Array.from({ length: 48 }, (_, i) => {
                      const h = Math.floor(i / 2);
                      const m = (i % 2) * 30;
                      const val = `${h}:${String(m).padStart(2, '0')}`;
                      const h12 = h % 12 === 0 ? 12 : h % 12;
                      const ampm = h < 12 ? 'AM' : 'PM';
                      return (
                        <option key={val} value={val}>
                          {h12}:{String(m).padStart(2, '0')} {ampm}
                        </option>
                      );
                    })}
                  </SalonSelect>
                </div>

                <div className="space-y-1">
                  <span className="text-[10.5px] font-semibold text-slate-600 dark:text-zinc-300 inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    Standard Hotel Check-Out
                  </span>
                  <SalonSelect
                    aria-label="Standard Hotel Check-Out Time"
                    value={`${rsvpConfig?.hotelCheckOutHour ?? 11}:${String(rsvpConfig?.hotelCheckOutMinute ?? 0).padStart(2, '0')}`}
                    onChange={(e) => {
                      const [h, m] = e.target.value.split(':').map(Number);
                      setRsvpConfig({
                        ...rsvpConfig,
                        hotelCheckOutHour: Number.isFinite(h) ? h : 11,
                        hotelCheckOutMinute: Number.isFinite(m) ? m : 0,
                      });
                    }}
                    className="w-full h-8 rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs tabular-nums"
                  >
                    {Array.from({ length: 48 }, (_, i) => {
                      const h = Math.floor(i / 2);
                      const m = (i % 2) * 30;
                      const val = `${h}:${String(m).padStart(2, '0')}`;
                      const h12 = h % 12 === 0 ? 12 : h % 12;
                      const ampm = h < 12 ? 'AM' : 'PM';
                      return (
                        <option key={val} value={val}>
                          {h12}:{String(m).padStart(2, '0')} {ampm}
                        </option>
                      );
                    })}
                  </SalonSelect>
                </div>
              </div>

              <label className="block space-y-1">
                <span className="text-[10.5px] font-semibold text-slate-600 dark:text-zinc-300">
                  Hotel Check-Out Note
                </span>
                <input
                  type="text"
                  value={rsvpConfig?.hotelCheckoutNote ?? ''}
                  onChange={(e) =>
                    setRsvpConfig({ ...rsvpConfig, hotelCheckoutNote: e.target.value })
                  }
                  placeholder="e.g. Express bag drop at lobby from 9:30 AM"
                  className="w-full h-8 rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs text-slate-900 dark:text-white"
                />
              </label>
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: GUEST ID PRIVACY & AUTO-DELETE */}
      {activeTab === 'privacy' && (
        <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-4 max-w-3xl">
          <div className="space-y-0.5">
            <h4 className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              Guest ID Privacy &amp; Auto-Delete Rules
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              Uploaded Aadhaar, Passport, and Hotel ID proofs are encrypted in a private vault, watermarked for check-in only, and permanently auto-deleted after the wedding concludes.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                Guest Privacy Contact Email
              </span>
              <input
                type="email"
                value={privacyContactEmail}
                onChange={(e) => setPrivacyContactEmail(e.target.value)}
                placeholder="privacy@agency.com"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                Guest Privacy Contact Phone
              </span>
              <input
                type="tel"
                value={privacyContactPhoneE164}
                onChange={(e) => setPrivacyContactPhoneE164(e.target.value)}
                placeholder="+91 98201 11222"
                className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
              />
            </label>
          </div>

          <WeddingTahoeToggle
            checked={allowCrewWatermarkedIdView}
            onChange={setAllowCrewWatermarkedIdView}
            label="Allow Hotel Desk Staff to View Watermarked Guest IDs"
            description="Off by default (strictest privacy). When off, hotel desk staff see Uploaded / Missing status only, never the ID document image."
          />

          <WeddingTahoeToggle
            checked={aiOcrEnabled}
            onChange={setAiOcrEnabled}
            label="Smart Ticket & Guest ID Auto-Scan"
            description="Automatically reads WhatsApp & portal travel tickets and Guest ID Proofs (Aadhaar, PAN, Passport, DL). Audio notes are never downloaded."
          />

          <WeddingTahoeToggle
            checked={maskSensitiveIds}
            onChange={setMaskSensitiveIds}
            label="Mask Aadhaar Numbers & Photos"
            description="On by default. Turn off if hotels need the full extracted ID number and unmasked Guest ID image alongside Name, DOB, Age & Gender."
          />
        </section>
      )}
      </fieldset>

      {/* TAB 5: 3-TIER WHATSAPP SENDER, COEX RESILIENCE & ROLE DISPATCH */}
      {activeTab === 'sender' && (
        <WeddingSenderSetupPanel
          wedding={wedding}
          isReadOnly={isReadOnly}
          onSaved={onSaved}
        />
      )}
    </div>
  );
}
