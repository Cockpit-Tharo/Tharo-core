'use client';

import React, { useEffect, useState } from 'react';
import {
  Camera,
  Check,
  Clock,
  ExternalLink,
  HeartPulse,
  Palette,
  Phone,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  Utensils,
  Wine,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { WEDDING_THEME_CATALOG } from '@/weds/lib/themeEngine';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { WEDDING_SLATE_INPUT_CLASS, WeddingTahoeToggle } from './WeddingFormControls';

interface WeddingInviteConfigPanelProps {
  wedding: any;
  ceremonies: any[];
  themes?: any[];
  onNavigateSubTab?: (subTab: string) => void;
  onSaved: () => Promise<void> | void;
}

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
  themes = [],
  onNavigateSubTab,
  onSaved,
}: WeddingInviteConfigPanelProps) {
  const [presets, setPresets] = useState<any[]>([]);
  const [tiers, setTiers] = useState<any[]>(() => wedding?.inviteTiers || []);
  const [rsvpConfig, setRsvpConfig] = useState<any>(() => ({
    ...(wedding?.rsvpConfig || {}),
    dietaryOptions: hydrateDietaryOptions(wedding?.rsvpConfig?.dietaryOptions),
    questions: stripAllergyQuestions(wedding?.rsvpConfig?.questions),
  }));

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

  const [allowCrewWatermarkedIdView, setAllowCrewWatermarkedIdView] = useState<boolean>(
    () => Boolean(wedding?.allowCrewWatermarkedIdView)
  );
  const [privacyContactEmail, setPrivacyContactEmail] = useState<string>(
    () => wedding?.privacyContactEmail || ''
  );
  const [privacyContactPhoneE164, setPrivacyContactPhoneE164] = useState<string>(
    () => wedding?.privacyContactPhoneE164 || ''
  );
  const [venueTimezone, setVenueTimezone] = useState<string>(
    () => wedding?.venueTimezone || 'Asia/Kolkata'
  );

  // Post-Setup Theme Selection state
  const [selectedThemeKey, setSelectedThemeKey] = useState<string>(
    () => wedding?.themePresetKey || 'royal_rajasthani'
  );
  const [applyingTheme, setApplyingTheme] = useState(false);

  const [newDietLabel, setNewDietLabel] = useState('');
  const [newDietEarly, setNewDietEarly] = useState(false);
  const [newQuestionLabel, setNewQuestionLabel] = useState('');
  const [newQuestionType, setNewQuestionType] = useState<'boolean' | 'text'>('boolean');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setTiers(wedding?.inviteTiers || []);
    setRsvpConfig({
      ...(wedding?.rsvpConfig || {}),
      dietaryOptions: hydrateDietaryOptions(wedding?.rsvpConfig?.dietaryOptions),
      questions: stripAllergyQuestions(wedding?.rsvpConfig?.questions),
    });
    setHotelDeskPhone(wedding?.hospitalityDirectory?.hotelDeskPhone || '');
    setTransportDeskPhone(wedding?.hospitalityDirectory?.transportDeskPhone || '');
    setMedicalDeskPhone(wedding?.hospitalityDirectory?.medicalDeskPhone || '');
    setPlannerConciergePhone(wedding?.hospitalityDirectory?.plannerConciergePhone || '');
    setHelpdeskContacts(wedding?.helpdeskContacts || []);
    setAllowCrewWatermarkedIdView(Boolean(wedding?.allowCrewWatermarkedIdView));
    setPrivacyContactEmail(wedding?.privacyContactEmail || '');
    setPrivacyContactPhoneE164(wedding?.privacyContactPhoneE164 || '');
    setVenueTimezone(wedding?.venueTimezone || 'Asia/Kolkata');
    setSelectedThemeKey(wedding?.themePresetKey || 'royal_rajasthani');
  }, [wedding?._id, wedding?.updatedAt]);

  useEffect(() => {
    weddingApiFetch('/planner/rsvp-suggestions')
      .then((res) => {
        if (Array.isArray(res?.presets)) setPresets(res.presets);
      })
      .catch(() => {});
  }, []);

  const applyPresetSuggestion = (preset: any) => {
    setRsvpConfig((prev: any) => ({
      ...preset.rsvpConfig,
      dietaryOptions: hydrateDietaryOptions(preset.rsvpConfig?.dietaryOptions),
      questions: stripAllergyQuestions(preset.rsvpConfig?.questions),
      allowMomentsViewerSharing: Boolean(prev?.allowMomentsViewerSharing),
      momentsViewerCapPerHousehold: prev?.momentsViewerCapPerHousehold || 10,
      allowDeclinedGuestMomentsAccess:
        prev?.allowDeclinedGuestMomentsAccess !== undefined ? prev.allowDeclinedGuestMomentsAccess : true,
    }));
    setNotice(`Applied "${preset.label}" starter suggestions — customize freely below and click Save.`);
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
    setNotice('Loaded 4 suggested Invite Tiers — edit labels, ceremonies, or caps as needed.');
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

  const handleApplyThemePreset = async (presetKey: string) => {
    setSelectedThemeKey(presetKey);
    setApplyingTheme(true);
    setNotice(null);
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/theme-design`, {
        method: 'PATCH',
        body: JSON.stringify({ themePresetKey: presetKey }),
      });
      setNotice('Theme preset updated and prepared for Host confirmation in Host Lounge.');
      await onSaved();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to update theme preset');
    } finally {
      setApplyingTheme(false);
    }
  };

  const handleSaveAll = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const cleanedRsvpConfig = {
        ...rsvpConfig,
        questions: stripAllergyQuestions(rsvpConfig?.questions || []),
      };
      const hospitalityDirectory = {
        hotelDeskPhone: hotelDeskPhone.trim() || undefined,
        transportDeskPhone: transportDeskPhone.trim() || undefined,
        medicalDeskPhone: medicalDeskPhone.trim() || undefined,
        plannerConciergePhone: plannerConciergePhone.trim() || undefined,
      };
      const payload: Record<string, any> = {
        inviteTiers: tiers,
        rsvpConfig: cleanedRsvpConfig,
        hospitalityDirectory,
        allowCrewWatermarkedIdView,
        privacyContactEmail: privacyContactEmail.trim(),
        privacyContactPhoneE164: privacyContactPhoneE164.trim(),
        venueTimezone: venueTimezone.trim() || 'Asia/Kolkata',
      };
      if (helpdeskContacts.length > 0) {
        payload.helpdeskContacts = helpdeskContacts;
      }

      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/invite-config`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setNotice('Saved Hospitality Directory, Meal Tags, Reminder Buffers & Invite Tiers live!');
      await onSaved();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to save wedding setup configuration');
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

  const themeChoices =
    themes.length > 0
      ? themes.map((t: any) => ({
          key: t.presetKey,
          name: t.name,
          tradition: t.tradition || 'Wedding Theme',
          primary: t.ceremonySkins?.pre_wedding?.primary || '#0f766e',
          accent: t.ceremonySkins?.pre_wedding?.accent || '#d97706',
          background: t.ceremonySkins?.pre_wedding?.background || '#faf7f2',
        }))
      : WEDDING_THEME_CATALOG.map((t) => ({
          key: t.key,
          name: t.name,
          tradition: t.tradition,
          primary: t.ceremonySkins.pre_wedding.primary,
          accent: t.ceremonySkins.pre_wedding.accent,
          background: t.ceremonySkins.pre_wedding.background,
        }));

  return (
    <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none pb-6 space-y-3">
      {notice && (
        <div className="rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-500/25 px-3.5 py-2 text-xs font-medium text-amber-950 dark:text-amber-200">
          {notice}
        </div>
      )}

      {/* Save Header */}
      <div className="salon-tahoe-grid-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Wedding Setup · Helpdesk Directory, Meal Tags, Reminders &amp; Theme
          </h3>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Configure guest hospitality contacts, RSVP meal choices, reminder buffers, and invite tiers
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSaveAll}
          className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? 'Saving...' : 'Save Setup Live'}</span>
        </button>
      </div>

      {/* Post-Setup Theme & Design Selection Card (for Host Confirmation) */}
      <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              Invitation Theme &amp; Host Confirmation
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              Select the invitation &amp; guest portal aesthetic after creating the wedding; parents confirm it inside Host Lounge
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                wedding?.themeConfirmedByHost
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30'
                  : 'bg-amber-50 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/30'
              }`}
            >
              {wedding?.themeConfirmedByHost ? 'Confirmed by Host' : 'Awaiting Host Confirmation'}
            </span>
            {onNavigateSubTab && (
              <button
                type="button"
                onClick={() => onNavigateSubTab('theme_design')}
                className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Open Design Studio</span>
                <ExternalLink className="w-3 h-3 opacity-70" />
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {themeChoices.map((t) => {
            const active = selectedThemeKey === t.key;
            return (
              <button
                key={t.key}
                type="button"
                disabled={applyingTheme}
                onClick={() => handleApplyThemePreset(t.key)}
                className={`text-left rounded-xl p-2.5 border transition cursor-pointer flex items-center justify-between gap-2.5 disabled:opacity-60 ${
                  active
                    ? 'bg-teal-50/85 dark:bg-teal-950/35 border-teal-600/60 dark:border-teal-400/50'
                    : 'bg-white/80 dark:bg-white/[0.04] border-slate-200/80 dark:border-white/10 hover:bg-white dark:hover:bg-white/[0.08]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-8 h-8 rounded-lg border border-black/10 shrink-0 flex items-end justify-end p-1"
                    style={{ backgroundColor: t.background }}
                  >
                    <span
                      className="w-3 h-3 rounded-full border border-white/80"
                      style={{ backgroundColor: t.primary }}
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {t.name}
                    </p>
                    <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">
                      {t.tradition}
                    </p>
                  </div>
                </div>
                {active && (
                  <span className="w-5 h-5 rounded-full bg-teal-700 text-white inline-flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* 1-Click Culture & Family Profile Smart Suggestions */}
      {presets.length > 0 && (
        <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-2.5">
          <p className="text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            Optional 1-Click Culture Smart Suggestions
          </p>
          <div className="flex flex-wrap gap-1.5">
            {presets.map((p) => (
              <button
                key={p.presetKey}
                type="button"
                onClick={() => applyPresetSuggestion(p)}
                className={`h-8 px-3 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  rsvpConfig?.presetSource === p.presetKey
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

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 items-start">
        {/* Column 1: Hospitality Directory, Meal Tags, RSVP Toggles & Buffers */}
        <div className="space-y-3">
          {/* Structured Hospitality & Helpdesk Directory (Replaces Generic Wedding Guide) */}
          <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <HeartPulse className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  Hospitality &amp; Helpdesk Directory
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Surfaced as 1-tap call cards inside Guest Helpdesk / My Stay &amp; Host Lounge
                </p>
              </div>
              <button
                type="button"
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
                className="h-7 px-2.5 rounded-lg bg-teal-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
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
                  <Phone className="w-3 h-3 text-sky-600 dark:text-sky-400" />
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
                        className="flex-1 h-8 rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2 text-xs font-semibold"
                      >
                        <option value="hotel_desk">Hotel Check-In Desk</option>
                        <option value="transport">Transport &amp; Pickups</option>
                        <option value="medical_wheelchair">Medical &amp; Wheelchair</option>
                        <option value="planner_desk">Planner Concierge</option>
                        <option value="emergency">Emergency Support</option>
                      </SalonSelect>
                      <button
                        type="button"
                        aria-label="Remove helpdesk contact"
                        data-tahoe-tooltip="Remove contact"
                        onClick={() =>
                          setHelpdeskContacts(helpdeskContacts.filter((_, i) => i !== idx))
                        }
                        className="w-7 h-7 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-500/10 text-slate-400 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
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
                        className="h-8 rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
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
                        className="h-8 rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs tabular-nums"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Configurable Meal Tags (Veg / Non-Veg / Jain / Kids / Bar — Zero Allergy Field) */}
          <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <Utensils className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                Configurable RSVP Meal Tags
              </h4>
              <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                {dietaryList.filter((d) => d.enabled).length} active
              </span>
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
                      const next = [...dietaryList];
                      next[idx] = { ...opt, enabled: !opt.enabled };
                      setRsvpConfig({ ...rsvpConfig, dietaryOptions: next });
                    }}
                    className={`w-8 h-4.5 rounded-full inline-flex items-center transition-colors shrink-0 cursor-pointer ${
                      opt.enabled ? 'bg-teal-600' : 'bg-slate-300 dark:bg-white/20'
                    }`}
                  >
                    <span
                      className={`w-3.5 h-3.5 rounded-full bg-white shadow-sm transition-transform ${
                        opt.enabled ? 'translate-x-[16px]' : 'translate-x-[2px]'
                      }`}
                    />
                  </button>
                  <input
                    type="text"
                    value={opt.label}
                    onChange={(e) => {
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
                      aria-label={`Remove ${opt.label}`}
                      data-tahoe-tooltip="Remove meal tag"
                      onClick={() =>
                        setRsvpConfig({
                          ...rsvpConfig,
                          dietaryOptions: dietaryList.filter((_, i) => i !== idx),
                        })
                      }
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
                placeholder="Add tag (e.g. Satvik, Vegan, Chauvihar)"
                className="flex-1 min-w-[160px] h-8 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-2.5 text-xs"
              />
              <button
                type="button"
                onClick={() => setNewDietEarly((v) => !v)}
                className={`h-8 px-2.5 rounded-xl text-[11px] font-semibold cursor-pointer border transition ${
                  newDietEarly
                    ? 'bg-amber-100/90 dark:bg-amber-950/40 border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-200'
                    : 'bg-white/80 dark:bg-white/[0.05] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300'
                }`}
              >
                {newDietEarly ? 'Early Sunset: On' : 'Early Sunset'}
              </button>
              <button
                type="button"
                onClick={addCustomDietaryOption}
                className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add</span>
              </button>
            </div>

            {/* Bar / Drinks Toggle */}
            <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08]">
              <WeddingTahoeToggle
                compact
                checked={beverageEnabled}
                onChange={(checked) =>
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
                  })
                }
                label="Bar / Drinks Option on RSVP"
                description="Turn off for dry weddings; individual dry ceremonies can also override this"
              />
            </div>
          </section>

          {/* Guest RSVP Prompts, Reminders & Transit Buffer */}
          <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
            <h4 className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
              <Wine className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              Guest RSVP Prompts, Reminders &amp; Buffers
            </h4>

            <div className="space-y-2">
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
                      className={`w-8 h-4.5 rounded-full inline-flex items-center transition-colors shrink-0 cursor-pointer ${
                        q.enabled ? 'bg-teal-600' : 'bg-slate-300 dark:bg-white/20'
                      }`}
                    >
                      <span
                        className={`w-3.5 h-3.5 rounded-full bg-white shadow-sm transition-transform ${
                          q.enabled ? 'translate-x-[16px]' : 'translate-x-[2px]'
                        }`}
                      />
                    </button>
                    <span className="flex-1 text-xs font-medium text-slate-900 dark:text-white truncate">
                      {q.label}
                    </span>
                    <span className="text-[10px] font-semibold uppercase text-slate-400 shrink-0">
                      {q.type}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove question ${q.label}`}
                      data-tahoe-tooltip="Remove question"
                      onClick={() =>
                        setRsvpConfig({
                          ...rsvpConfig,
                          questions: questionsList.filter((item) => item.key !== q.key),
                        })
                      }
                      className="w-6 h-6 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer shrink-0"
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
                className="flex-1 h-8 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-2.5 text-xs"
              />
              <SalonSelect
                value={newQuestionType}
                onChange={(e) => setNewQuestionType(e.target.value as any)}
                className="h-8 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-2 text-xs"
              >
                <option value="boolean">Yes / No</option>
                <option value="text">Text</option>
              </SalonSelect>
              <button
                type="button"
                onClick={addCustomQuestion}
                className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 cursor-pointer"
              >
                Add
              </button>
            </div>

            {/* Plain-Language Reminder & Transit Buffers */}
            <div className="pt-2.5 border-t border-slate-200/70 dark:border-white/[0.08] space-y-2.5">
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
                      value={Number(rsvpConfig?.prepReminderLeadMinutes ?? 120)}
                      onChange={(e) =>
                        setRsvpConfig({
                          ...rsvpConfig,
                          prepReminderLeadMinutes: Math.max(
                            15,
                            Math.min(360, Number(e.target.value) || 120)
                          ),
                        })
                      }
                      className="w-16 h-7 rounded-lg bg-white dark:bg-white/10 border border-slate-200/80 dark:border-white/10 px-2 text-xs tabular-nums"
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
                        value={Number(rsvpConfig?.transitBufferMinutes ?? 45)}
                        onChange={(e) =>
                          setRsvpConfig({
                            ...rsvpConfig,
                            transitBufferMinutes: Math.max(
                              0,
                              Math.min(360, Number(e.target.value || 0))
                            ),
                          })
                        }
                        className="w-16 h-7 rounded-lg bg-white dark:bg-white/10 border border-slate-200/80 dark:border-white/10 px-2 text-xs tabular-nums"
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
                        value={Number(rsvpConfig?.minAttendanceWindowMinutes ?? 60)}
                        onChange={(e) =>
                          setRsvpConfig({
                            ...rsvpConfig,
                            minAttendanceWindowMinutes: Math.max(
                              0,
                              Math.min(180, Number(e.target.value || 0))
                            ),
                          })
                        }
                        className="w-16 h-7 rounded-lg bg-white dark:bg-white/10 border border-slate-200/80 dark:border-white/10 px-2 text-xs tabular-nums"
                      />
                      <span className="text-slate-500 dark:text-zinc-400">min</span>
                    </div>
                  </label>
                </div>
              )}

              <WeddingTahoeToggle
                compact
                checked={Boolean(rsvpConfig?.allowMomentsViewerSharing)}
                onChange={(v) => setRsvpConfig({ ...rsvpConfig, allowMomentsViewerSharing: v })}
                label="Read-Only Moments Viewer Pass (0 Physical Seats)"
                description="Lets confirmed families share a BTS highlights & blessings pass with distant relatives"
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
                    value={Number(rsvpConfig?.momentsViewerCapPerHousehold || 10)}
                    onChange={(e) =>
                      setRsvpConfig({
                        ...rsvpConfig,
                        momentsViewerCapPerHousehold: Math.max(1, Number(e.target.value) || 10),
                      })
                    }
                    className="w-16 h-7 rounded-lg bg-white dark:bg-white/10 border border-slate-200/80 dark:border-white/10 px-2 text-xs tabular-nums"
                  />
                </div>
              )}
            </div>
          </section>

          {/* Hotel Check-In Threshold, Venue Timezone & DPDP Crew Privacy */}
          <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
            <div className="space-y-0.5">
              <h4 className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                Check-In Policy, DPDP Vault &amp; Crew ID Access
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                Early arrival detection, privacy contact footer, and optional watermarked ID view
              </p>
            </div>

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
                  className="w-full h-8 rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs tabular-nums"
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
                  className="w-full h-8 rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs tabular-nums"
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                  className="w-full h-8 rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs text-slate-900 dark:text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[10.5px] font-semibold text-slate-600 dark:text-zinc-300">
                  Venue Timezone
                </span>
                <SalonSelect
                  value={venueTimezone}
                  onChange={(e) => setVenueTimezone(e.target.value)}
                  className="w-full h-8 rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2 text-xs"
                >
                  <option value="Asia/Kolkata">India Standard Time (Asia/Kolkata)</option>
                  <option value="Asia/Dubai">UAE / Dubai (Asia/Dubai)</option>
                  <option value="Asia/Bangkok">Thailand (Asia/Bangkok)</option>
                  <option value="Asia/Makassar">Bali (Asia/Makassar)</option>
                  <option value="Europe/Rome">Italy (Europe/Rome)</option>
                </SalonSelect>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[10.5px] font-semibold text-slate-600 dark:text-zinc-300">
                  DPDP Privacy Email
                </span>
                <input
                  type="email"
                  value={privacyContactEmail}
                  onChange={(e) => setPrivacyContactEmail(e.target.value)}
                  placeholder="privacy@agency.com"
                  className="w-full h-8 rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs text-slate-900 dark:text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10.5px] font-semibold text-slate-600 dark:text-zinc-300">
                  DPDP Privacy Phone (+91)
                </span>
                <input
                  type="tel"
                  value={privacyContactPhoneE164}
                  onChange={(e) => setPrivacyContactPhoneE164(e.target.value)}
                  placeholder="+91 98201 11222"
                  className="w-full h-8 rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs tabular-nums text-slate-900 dark:text-white"
                />
              </label>
            </div>

            <WeddingTahoeToggle
              checked={allowCrewWatermarkedIdView}
              onChange={setAllowCrewWatermarkedIdView}
              label="Allow Hotel Desk Crew Online Watermarked ID View"
              description="Off by default (DPDP safest). When off, 72h Hotel Desk crew see ID Uploaded / Missing status only."
            />
          </section>
        </div>

        {/* Column 2: Reusable Planner Invite Tiers */}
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
                onClick={applySuggestedTiers}
                className="h-7 px-2.5 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
              >
                Suggested 4 Tiers
              </button>
              <button
                type="button"
                onClick={addTier}
                className="h-7 px-2.5 rounded-lg bg-teal-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>New Tier</span>
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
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
                      className="flex-1 h-8 rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs font-semibold text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      aria-label={`Remove tier ${tier.label}`}
                      data-tahoe-tooltip="Remove invite tier"
                      onClick={() => setTiers(tiers.filter((_, i) => i !== tIdx))}
                      className="w-7 h-7 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-500/10 text-slate-400 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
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
                        className="w-full h-8 rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2 text-xs"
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
                            : tier.defaultSeatCap || 4
                        }
                        onChange={(e) => {
                          const next = [...tiers];
                          next[tIdx] = { ...tier, defaultSeatCap: Math.max(1, Number(e.target.value) || 4) };
                          setTiers(next);
                        }}
                        className="w-full h-8 rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs tabular-nums disabled:opacity-60"
                      />
                    </label>
                  </div>

                  {/* Ceremony Access Pills */}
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
                            className={`px-2 py-1 rounded-lg text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition ${
                              on
                                ? 'bg-teal-700 text-white'
                                : 'bg-white/80 dark:bg-white/[0.06] border border-slate-200/75 dark:border-white/10 text-slate-600 dark:text-zinc-300'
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
      </div>
    </div>
  );
}
