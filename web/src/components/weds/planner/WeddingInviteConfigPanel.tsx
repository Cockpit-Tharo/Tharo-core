'use client';

import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Camera,
  Check,
  Clock,
  HeartPulse,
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
import { SalonSelect } from '@/components/salon/shared/SalonSelect';

interface WeddingInviteConfigPanelProps {
  wedding: any;
  ceremonies: any[];
  onSaved: () => Promise<void> | void;
}

export function WeddingInviteConfigPanel({
  wedding,
  ceremonies,
  onSaved,
}: WeddingInviteConfigPanelProps) {
  const [presets, setPresets] = useState<any[]>([]);
  const [tiers, setTiers] = useState<any[]>(() => wedding?.inviteTiers || []);
  const [rsvpConfig, setRsvpConfig] = useState<any>(() => wedding?.rsvpConfig || {});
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
  const [weddingGuideItems, setWeddingGuideItems] = useState<any[]>(
    () => wedding?.weddingGuideItems || []
  );
  const [newDietLabel, setNewDietLabel] = useState('');
  const [newDietEarly, setNewDietEarly] = useState(false);
  const [newQuestionLabel, setNewQuestionLabel] = useState('');
  const [newQuestionType, setNewQuestionType] = useState<'boolean' | 'text'>('boolean');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setTiers(wedding?.inviteTiers || []);
    setRsvpConfig(wedding?.rsvpConfig || {});
    setHelpdeskContacts(wedding?.helpdeskContacts || []);
    setAllowCrewWatermarkedIdView(Boolean(wedding?.allowCrewWatermarkedIdView));
    setPrivacyContactEmail(wedding?.privacyContactEmail || '');
    setPrivacyContactPhoneE164(wedding?.privacyContactPhoneE164 || '');
    setVenueTimezone(wedding?.venueTimezone || 'Asia/Kolkata');
    setWeddingGuideItems(wedding?.weddingGuideItems || []);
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

  const addCustomQuestion = () => {
    const clean = newQuestionLabel.trim();
    if (!clean) return;
    const key = clean.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const current = rsvpConfig.questions || [];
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
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/invite-config`, {
        method: 'PATCH',
        body: JSON.stringify({
          inviteTiers: tiers,
          rsvpConfig,
          helpdeskContacts,
          allowCrewWatermarkedIdView,
          privacyContactEmail: privacyContactEmail.trim(),
          privacyContactPhoneE164: privacyContactPhoneE164.trim(),
          venueTimezone: venueTimezone.trim() || 'Asia/Kolkata',
          weddingGuideItems,
        }),
      });
      setNotice('Saved Invite Tiers, Wedding Guide, Hospitality Helpdesk & DPDP Privacy live!');
      await onSaved();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to save wedding invite configuration');
    } finally {
      setSaving(false);
    }
  };

  const dietaryList: any[] = rsvpConfig?.dietaryOptions || [];
  const questionsList: any[] = rsvpConfig?.questions || [];
  const beverageEnabled = Boolean(rsvpConfig?.beverageConfig?.enabled);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none pb-4 space-y-3">
      {notice && (
        <div className="rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-500/25 px-3.5 py-2 text-xs font-medium text-amber-950 dark:text-amber-200">
          {notice}
        </div>
      )}

      {/* Save Header */}
      <div className="salon-tahoe-grid-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Planner Invitation Tiers, Dietary Profiles &amp; Configurable RSVP Studio
          </h3>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Zero hardcoding — apply optional 1-click community suggestions or configure every rule manually
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSaveAll}
          className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? 'Saving...' : 'Save Configuration Live'}</span>
        </button>
      </div>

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
        {/* Column 1: Dietary Profiles, Bar Toggle & Question Pages */}
        <div className="space-y-3">
          <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <Utensils className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                Dietary Profile Options (Simple Member Chips)
              </h4>
              <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                {dietaryList.filter((d) => d.enabled).length} active
              </span>
            </div>

            <div className="space-y-1.5">
              {dietaryList.map((opt, idx) => (
                <div
                  key={`${opt.key}-${idx}`}
                  className="salon-tahoe-inset-well rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                >
                  <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(opt.enabled)}
                      onChange={(e) => {
                        const next = [...dietaryList];
                        next[idx] = { ...opt, enabled: e.target.checked };
                        setRsvpConfig({ ...rsvpConfig, dietaryOptions: next });
                      }}
                    />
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
                  </label>
                  <div className="flex items-center gap-2 shrink-0">
                    {opt.isChauviharEarlyMeal && (
                      <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                        Early Sunset
                      </span>
                    )}
                    <button
                      type="button"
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
                placeholder="Add option (e.g. Vegan, Satvik, Chauvihar)"
                className="flex-1 min-w-[170px] h-8 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-2.5 text-xs"
              />
              <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newDietEarly}
                  onChange={(e) => setNewDietEarly(e.target.checked)}
                />
                <span>Chauvihar</span>
              </label>
              <button
                type="button"
                onClick={addCustomDietaryOption}
                className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                Add
              </button>
            </div>

            {/* Beverage / Bar Toggle */}
            <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] space-y-2">
              <label className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-800 dark:text-zinc-100 cursor-pointer">
                <span className="inline-flex items-center gap-1.5">
                  <Wine className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  Cocktail / Beverage Preference Step (Uncheck = Dry Wedding)
                </span>
                <input
                  type="checkbox"
                  checked={beverageEnabled}
                  onChange={(e) =>
                    setRsvpConfig({
                      ...rsvpConfig,
                      beverageConfig: {
                        enabled: e.target.checked,
                        label: rsvpConfig?.beverageConfig?.label || 'Beverage Preference',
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
                />
              </label>
            </div>
          </section>

          {/* Configurable RSVP Questions + Virtual Moments Viewer Sharing */}
          <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
            <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
              Configurable Hospitality Question Pages
            </h4>
            <div className="space-y-1.5">
              {questionsList.map((q, idx) => (
                <div
                  key={`${q.key}-${idx}`}
                  className="salon-tahoe-inset-well rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                >
                  <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(q.enabled)}
                      onChange={(e) => {
                        const next = [...questionsList];
                        next[idx] = { ...q, enabled: e.target.checked };
                        setRsvpConfig({ ...rsvpConfig, questions: next });
                      }}
                    />
                    <span className="text-xs font-medium text-slate-900 dark:text-white truncate">
                      {q.label}
                    </span>
                  </label>
                  <span className="text-[10px] font-semibold uppercase text-slate-400 shrink-0">
                    {q.type}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove question ${q.label}`}
                    onClick={() => {
                      const next = questionsList.filter((_, i) => i !== idx);
                      setRsvpConfig({ ...rsvpConfig, questions: next });
                    }}
                    className="w-6 h-6 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 inline-flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newQuestionLabel}
                onChange={(e) => setNewQuestionLabel(e.target.value)}
                placeholder="Add question (e.g. Need Shuttle from Station?)"
                className="flex-1 h-8 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-2.5 text-xs"
              />
              <SalonSelect
                value={newQuestionType}
                onChange={(e) => setNewQuestionType(e.target.value as any)}
                className="h-8 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-2 text-xs"
              >
                <option value="boolean">Yes/No</option>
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

            {/* Automated WhatsApp Reminders & Gate 3 Smart Filter */}
            <div className="pt-2.5 border-t border-slate-200/70 dark:border-white/[0.08] space-y-2.5">
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Automated Pre-Ceremony Reminders &amp; Travel Timing Filter
                </p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Configure pre-ceremony WhatsApp reminder timing and smart arrival-aware filtering
                </p>
              </div>
              <label className="flex items-center justify-between gap-2 text-xs text-slate-800 dark:text-zinc-200 cursor-pointer">
                <span>Enable Automated Pre-Ceremony Reminders</span>
                <input
                  type="checkbox"
                  checked={rsvpConfig?.prepReminderEnabled !== false}
                  onChange={(e) =>
                    setRsvpConfig({ ...rsvpConfig, prepReminderEnabled: e.target.checked })
                  }
                />
              </label>
              {rsvpConfig?.prepReminderEnabled !== false && (
                <div className="salon-tahoe-inset-well rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-600 dark:text-zinc-300">
                    Default Reminder Lead Time before ceremony start
                  </span>
                  <label className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-zinc-200">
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
                  </label>
                </div>
              )}

              <label className="flex items-center justify-between gap-2 text-xs text-slate-800 dark:text-zinc-200 cursor-pointer">
                <span>Enable Gate 3 Travel-Aware Suppression (recommended for destination)</span>
                <input
                  type="checkbox"
                  checked={rsvpConfig?.gate3TravelFilterEnabled !== false}
                  onChange={(e) =>
                    setRsvpConfig({ ...rsvpConfig, gate3TravelFilterEnabled: e.target.checked })
                  }
                />
              </label>
              {rsvpConfig?.gate3TravelFilterEnabled !== false && (
                <div className="salon-tahoe-inset-well rounded-xl p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-slate-700 dark:text-zinc-300">
                      Transit Buffer (Airport/Station to Venue)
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
                      Min Attendance Window before End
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
            </div>

            {/* Virtual Read-Only Moments Viewer Toggle */}
            <div className="pt-2.5 border-t border-slate-200/70 dark:border-white/[0.08] space-y-2">
              <label className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer">
                <span className="inline-flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  Allow Read-Only Moments Viewer Pass (0 Physical Seats)
                </span>
                <input
                  type="checkbox"
                  checked={Boolean(rsvpConfig?.allowMomentsViewerSharing)}
                  onChange={(e) =>
                    setRsvpConfig({ ...rsvpConfig, allowMomentsViewerSharing: e.target.checked })
                  }
                />
              </label>
              {rsvpConfig?.allowMomentsViewerSharing && (
                <div className="salon-tahoe-inset-well rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-600 dark:text-zinc-300">
                    Guests can share a read-only BTS &amp; Blessings pass (hides Timetable, Venues, Stay &amp; RSVP)
                  </span>
                  <label className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-zinc-200">
                    <span>Cap / family:</span>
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
                      className="w-14 h-7 rounded-lg bg-white dark:bg-white/10 border border-slate-200/80 dark:border-white/10 px-2 text-xs tabular-nums"
                    />
                  </label>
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
                Configure Early Arrival hour detection, privacy contact footer, and optional online Crew ID verification
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <span className="text-[10.5px] font-semibold text-slate-600 dark:text-zinc-300 inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  Standard Hotel Check-In Time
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
                  Standard Hotel Check-Out Time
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
                  Hotel Check-Out Note (Guest My Stay)
                </span>
                <input
                  type="text"
                  value={rsvpConfig?.hotelCheckoutNote ?? ''}
                  onChange={(e) =>
                    setRsvpConfig({
                      ...rsvpConfig,
                      hotelCheckoutNote: e.target.value,
                    })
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
                  DPDP Privacy Email (Guest Footer)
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
                  placeholder="+919820111222"
                  className="w-full h-8 rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs tabular-nums text-slate-900 dark:text-white"
                />
              </label>
            </div>

            <label className="salon-tahoe-inset-well rounded-xl p-3 flex items-start justify-between gap-3 cursor-pointer">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Allow Hotel Desk Crew Online Watermarked ID View
                </p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
                  Off by default (DPDP safest). When off, 72h Hotel Desk crew see ID Uploaded / Missing badges only and never download guest IDs.
                </p>
              </div>
              <input
                type="checkbox"
                checked={allowCrewWatermarkedIdView}
                onChange={(e) => setAllowCrewWatermarkedIdView(e.target.checked)}
                className="mt-0.5 w-4 h-4 shrink-0 accent-teal-700"
              />
            </label>
          </section>

          {/* Structured Hospitality & Assistance Desk Directory (V2 Pipo AI Ready) */}
          <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <HeartPulse className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  Hospitality &amp; Assistance Desk Directory ({helpdeskContacts.length})
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Shown to verified attending guests on My Stay (hidden from Moments Viewers &amp; public cover)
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
                      label: 'Hospitality & Check-In Desk',
                      contactName: '',
                      phoneE164: '+91',
                      deskLocation: '',
                      notes: '',
                    },
                  ])
                }
                className="h-7 px-2.5 rounded-lg bg-teal-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3 h-3" />
                Add Contact
              </button>
            </div>

            <div className="space-y-2">
              {helpdeskContacts.map((c, idx) => (
                <div
                  key={c.contactId || idx}
                  className="salon-tahoe-inset-well rounded-xl p-3 space-y-2"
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
                      type="text"
                      value={c.contactName || ''}
                      onChange={(e) => {
                        const next = [...helpdeskContacts];
                        next[idx] = { ...c, contactName: e.target.value };
                        setHelpdeskContacts(next);
                      }}
                      placeholder="Person Name"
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
                      placeholder="+919820110001"
                      className="h-8 rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs tabular-nums"
                    />
                    <input
                      type="text"
                      value={c.deskLocation || ''}
                      onChange={(e) => {
                        const next = [...helpdeskContacts];
                        next[idx] = { ...c, deskLocation: e.target.value };
                        setHelpdeskContacts(next);
                      }}
                      placeholder="Location (e.g. Main Lobby Counter 2)"
                      className="h-8 rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
                    />
                  </div>
                </div>
              ))}
              {helpdeskContacts.length === 0 && (
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  No helpdesk contacts configured yet. Add Hotel Desk, Pickup Coordinator, or Doctor On-Call above.
                </p>
              )}
            </div>
          </section>

          {/* Wedding Guide & Know-Before-You-Go FAQ Builder */}
          <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5">
                <h4 className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  Wedding Guide &amp; Helpful Tips ({weddingGuideItems.length})
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Shown inside Guest Schedule Guide card (hidden from Moments Viewers &amp; public cover)
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setWeddingGuideItems((prev) => [
                    ...prev,
                    {
                      itemId: `guide_${Date.now()}`,
                      category: 'faq',
                      title: '',
                      summary: '',
                      linkUrl: '',
                    },
                  ])
                }
                className="h-7 px-2.5 rounded-lg bg-teal-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3 h-3" />
                Add Tip
              </button>
            </div>

            <div className="space-y-2">
              {weddingGuideItems.map((item, idx) => (
                <div
                  key={item.itemId || idx}
                  className="salon-tahoe-inset-well rounded-xl p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <SalonSelect
                      value={item.category || 'faq'}
                      onChange={(e) => {
                        const next = [...weddingGuideItems];
                        next[idx] = { ...item, category: e.target.value };
                        setWeddingGuideItems(next);
                      }}
                      className="w-36 h-8 rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2 text-xs font-semibold"
                    >
                      <option value="arrival">Arrival</option>
                      <option value="weather">Weather</option>
                      <option value="attire">Attire</option>
                      <option value="venue">Venue</option>
                      <option value="faq">FAQ</option>
                    </SalonSelect>
                    <input
                      type="text"
                      value={item.title || ''}
                      onChange={(e) => {
                        const next = [...weddingGuideItems];
                        next[idx] = { ...item, title: e.target.value };
                        setWeddingGuideItems(next);
                      }}
                      placeholder="Tip title (e.g. Evening Weather)"
                      className="flex-1 h-8 rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs font-semibold"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setWeddingGuideItems(weddingGuideItems.filter((_, i) => i !== idx))
                      }
                      className="w-7 h-7 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-500/10 text-slate-400 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={item.summary || ''}
                    onChange={(e) => {
                      const next = [...weddingGuideItems];
                      next[idx] = { ...item, summary: e.target.value };
                      setWeddingGuideItems(next);
                    }}
                    placeholder="Concise guidance for guests..."
                    className="w-full h-8 rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
                  />
                  <input
                    type="url"
                    value={item.linkUrl || ''}
                    onChange={(e) => {
                      const next = [...weddingGuideItems];
                      next[idx] = { ...item, linkUrl: e.target.value };
                      setWeddingGuideItems(next);
                    }}
                    placeholder="Optional https:// link (maps, lookbook)"
                    className="w-full h-8 rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
                  />
                </div>
              ))}
            </div>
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
                New Tier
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

                  {/* Ceremony Access Checkboxes */}
                  <div className="space-y-1">
                    <span className="text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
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

                  <div className="flex flex-wrap gap-3 text-[11px] text-slate-600 dark:text-zinc-300 pt-0.5">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tier.questionVisibility?.showStayNeeded !== false}
                        onChange={(e) => {
                          const next = [...tiers];
                          next[tIdx] = {
                            ...tier,
                            questionVisibility: {
                              ...(tier.questionVisibility || {}),
                              showStayNeeded: e.target.checked,
                            },
                          };
                          setTiers(next);
                        }}
                      />
                      <span>Ask Hotel Stay</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tier.questionVisibility?.showTravelArrival !== false}
                        onChange={(e) => {
                          const next = [...tiers];
                          next[tIdx] = {
                            ...tier,
                            questionVisibility: {
                              ...(tier.questionVisibility || {}),
                              showTravelArrival: e.target.checked,
                            },
                          };
                          setTiers(next);
                        }}
                      />
                      <span>Ask Arrival Travel</span>
                    </label>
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
