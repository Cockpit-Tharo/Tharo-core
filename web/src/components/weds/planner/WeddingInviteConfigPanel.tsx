'use client';

import React, { useEffect, useState } from 'react';
import {
  Camera,
  Check,
  Plus,
  Save,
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
  const [newDietLabel, setNewDietLabel] = useState('');
  const [newDietEarly, setNewDietEarly] = useState(false);
  const [newQuestionLabel, setNewQuestionLabel] = useState('');
  const [newQuestionType, setNewQuestionType] = useState<'boolean' | 'text'>('boolean');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setTiers(wedding?.inviteTiers || []);
    setRsvpConfig(wedding?.rsvpConfig || {});
  }, [wedding?._id]);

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
        }),
      });
      setNotice('Saved Invite Tiers, Meal Options, Question Pages & Moments Sharing settings live!');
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
                  Automated Prep Reminders &amp; Gate 3 Travel Filter
                </p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Zero-hardcoding controls for T-minus WhatsApp reminders &amp; arrival-aware suppression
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
