'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { Check, Plus, RefreshCw, ShieldCheck, Trash2, X } from 'lucide-react';
import { apiClient } from '@/lib/api';
import {
  IndianStateTaxPreset,
  IndianStateTaxPresetCode,
  LegalDocAssetCategory,
  RealEstateSettings
} from '@/types/realEstate';
import { ReSelect } from './ReSelect';

interface RealEstateComplianceDrawerProps {
  open: boolean;
  onClose: () => void;
  onSaved?: (settings: RealEstateSettings) => void;
}

type DrawerTab = 'tax' | 'docs' | 'guards' | 'taxonomy' | 'sharing';

const INPUT_CLASS =
  'w-full px-3 py-2 rounded-xl border border-slate-200/90 dark:border-white/12 bg-slate-50/90 dark:bg-[#1C1C22] text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-slate-400 dark:focus:border-white/30 transition-colors tabular-nums';

const CHECKBOX_CLASS =
  'w-4 h-4 rounded border-slate-300 dark:border-white/20 accent-slate-900 dark:accent-zinc-100 cursor-pointer focus:outline-none';

const DOC_CATEGORIES: LegalDocAssetCategory[] = [
  'Primary Developer',
  'Resale Direct',
  'Plot / Land',
  'Commercial',
  'Rental'
];

export const RealEstateComplianceDrawer: React.FC<RealEstateComplianceDrawerProps> = ({
  open,
  onClose,
  onSaved
}) => {
  const [isDark, setIsDark] = useState(false);
  const [activeTab, setActiveTab] = useState<DrawerTab>('tax');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [settings, setSettings] = useState<RealEstateSettings | null>(null);
  const [statePresets, setStatePresets] = useState<Record<string, IndianStateTaxPreset>>({});
  const [activeDocCategory, setActiveDocCategory] = useState<LegalDocAssetCategory>('Resale Direct');

  const [newDocLabel, setNewDocLabel] = useState('');
  const [newDocDesc, setNewDocDesc] = useState('');
  const [newUnitType, setNewUnitType] = useState('');
  const [newParkingLabel, setNewParkingLabel] = useState('');
  const [newParkingCost, setNewParkingCost] = useState(500000);

  const loadSettings = useCallback(async () => {
    try {
      setLoading(true);
      setNotice(null);
      const res = await apiClient<{
        success: boolean;
        settings: RealEstateSettings;
        statePresets: Record<string, IndianStateTaxPreset>;
      }>('/api/real-estate/settings');
      if (res?.settings) setSettings(res.settings);
      if (res?.statePresets) setStatePresets(res.statePresets);
    } catch (err: unknown) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load India compliance settings'
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setIsDark(
        Boolean(
          typeof document !== 'undefined' &&
            (document.querySelector('#tharo-bento-viewport.dark') ||
              document.documentElement.classList.contains('dark') ||
              document.body.querySelector('.dark'))
        )
      );
      void loadSettings();
    });
    return () => {
      active = false;
    };
  }, [open, loadSettings]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleStatePresetChange = (code: string) => {
    if (!settings) return;
    const presetKey = code as IndianStateTaxPresetCode;
    const preset = statePresets[presetKey];
    setSettings({
      ...settings,
      taxProfile: {
        ...settings.taxProfile,
        activeStatePreset: presetKey,
        ...(preset && presetKey !== 'CUSTOM'
          ? {
              stampDutyPct: preset.stampDutyPct,
              femaleBuyerRebatePct: preset.femaleBuyerRebatePct,
              registrationPct: preset.registrationPct,
              registrationCap: preset.registrationCap,
              underConstructionGstPct: preset.underConstructionGstPct,
              affordableGstPct: preset.affordableGstPct,
              commercialGstPct: preset.commercialGstPct,
              readyToMoveOcGstPct: preset.readyToMoveOcGstPct
            }
          : {})
      }
    });
  };

  const handleSave = async () => {
    if (!settings) return;
    try {
      setSaving(true);
      setNotice(null);
      const res = await apiClient<{ success: boolean; settings: RealEstateSettings }>(
        '/api/real-estate/settings',
        {
          method: 'PUT',
          body: JSON.stringify(settings)
        }
      );
      if (res?.settings) {
        setSettings(res.settings);
        onSaved?.(res.settings);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('tharo:re-settings-updated', { detail: res.settings }));
        }
        setNotice({ type: 'success', text: 'India compliance and tax rules saved' });
      }
    } catch (err: unknown) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save configuration'
      });
    } finally {
      setSaving(false);
    }
  };

  if (typeof document === 'undefined') return null;

  const presetOptions = Object.values(statePresets).map((p) => ({
    value: p.code,
    label: `${p.code} · ${p.name}`,
    sublabel: `Stamp Duty ${p.stampDutyPct}% · Reg ${p.registrationPct}%${
      p.registrationCap > 0 ? ` (Cap ₹${p.registrationCap.toLocaleString('en-IN')})` : ' (Uncapped)'
    }`
  }));

  const currentPresetInfo = settings ? statePresets[settings.taxProfile.activeStatePreset] : undefined;

  return createPortal(
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {open && (
          <div className={isDark ? 'dark' : ''}>
            <div className="fixed inset-0 z-[150] flex justify-end bg-black/25 backdrop-blur-[2px]">
              <div className="flex-1" onClick={onClose} aria-hidden="true" />
              <motion.aside
                initial={{ opacity: 0, x: 28 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 28 }}
                transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                aria-label="India Compliance and Tax Configuration"
                className="w-full max-w-2xl h-full bg-white/98 dark:bg-[#16161B]/98 backdrop-blur-2xl border-l border-slate-200/90 dark:border-white/12 shadow-[-18px_0_48px_rgba(15,23,42,0.16)] dark:shadow-[-18px_0_48px_rgba(0,0,0,0.6)] flex flex-col overflow-hidden text-slate-900 dark:text-zinc-100 font-sans"
              >
                {/* Header */}
                <div className="px-5 py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-slate-700 dark:text-zinc-200 shrink-0" />
                      <span>India Real Estate Compliance &amp; Tax Rules</span>
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                      Configure state stamp duty, Ready Reckoner floor, legal paper checklists, parking and RERA caps
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close settings drawer"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Single-line Segmented Tabs */}
                <div className="px-5 pt-3 pb-2 border-b border-slate-200/70 dark:border-white/[0.08] shrink-0">
                  <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#121216] max-w-full overflow-x-auto scrollbar-none">
                    {(
                      [
                        { id: 'tax', label: 'State Tax & Circle Rate' },
                        { id: 'docs', label: 'Legal Checklists' },
                        { id: 'guards', label: 'Token & RERA Cap' },
                        { id: 'taxonomy', label: 'Parking & Asset Types' },
                        { id: 'sharing', label: 'Share & Privacy' }
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setActiveTab(t.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          activeTab === t.id
                            ? 'bg-white dark:bg-[#24242B] text-slate-900 dark:text-white shadow-2xs font-semibold'
                            : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Status Notice */}
                {notice && (
                  <div className="px-5 pt-3 shrink-0">
                    <div
                      className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 ${
                        notice.type === 'error'
                          ? 'bg-rose-50 dark:bg-rose-950/35 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-200'
                          : 'bg-slate-100 dark:bg-white/10 border-slate-200 dark:border-white/15 text-slate-800 dark:text-zinc-100'
                      }`}
                    >
                      <span>{notice.text}</span>
                      <button
                        type="button"
                        onClick={() => setNotice(null)}
                        className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Body */}
                <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
                  {loading || !settings ? (
                    <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-zinc-400">
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Loading configuration</span>
                    </div>
                  ) : (
                    <>
                      {activeTab === 'tax' && (
                        <div className="space-y-4">
                          <div className="space-y-1.5">
                            <label className="block font-medium text-slate-700 dark:text-zinc-300">
                              Indian State Tax Profile
                            </label>
                            <ReSelect
                              value={settings.taxProfile.activeStatePreset}
                              onChange={handleStatePresetChange}
                              options={presetOptions}
                              placeholder="Select state tax preset"
                              searchable
                            />
                            {currentPresetInfo && (
                              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                                {currentPresetInfo.notes}
                              </p>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div>
                              <label className="block font-medium text-slate-700 dark:text-zinc-300 mb-1">
                                Stamp Duty (%)
                              </label>
                              <input
                                type="number"
                                step="0.1"
                                min={0}
                                max={15}
                                value={settings.taxProfile.stampDutyPct}
                                onChange={(e) =>
                                  setSettings({
                                    ...settings,
                                    taxProfile: {
                                      ...settings.taxProfile,
                                      stampDutyPct: Number(e.target.value)
                                    }
                                  })
                                }
                                className={INPUT_CLASS}
                              />
                            </div>
                            <div>
                              <label className="block font-medium text-slate-700 dark:text-zinc-300 mb-1">
                                Female Buyer Rebate (%)
                              </label>
                              <input
                                type="number"
                                step="0.1"
                                min={0}
                                max={5}
                                value={settings.taxProfile.femaleBuyerRebatePct}
                                onChange={(e) =>
                                  setSettings({
                                    ...settings,
                                    taxProfile: {
                                      ...settings.taxProfile,
                                      femaleBuyerRebatePct: Number(e.target.value)
                                    }
                                  })
                                }
                                className={INPUT_CLASS}
                              />
                            </div>
                            <div>
                              <label className="block font-medium text-slate-700 dark:text-zinc-300 mb-1">
                                Registration Charge (%)
                              </label>
                              <input
                                type="number"
                                step="0.1"
                                min={0}
                                max={10}
                                value={settings.taxProfile.registrationPct}
                                onChange={(e) =>
                                  setSettings({
                                    ...settings,
                                    taxProfile: {
                                      ...settings.taxProfile,
                                      registrationPct: Number(e.target.value)
                                    }
                                  })
                                }
                                className={INPUT_CLASS}
                              />
                            </div>
                            <div>
                              <label className="block font-medium text-slate-700 dark:text-zinc-300 mb-1">
                                Registration Cap (₹, 0 = Uncapped)
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={settings.taxProfile.registrationCap}
                                onChange={(e) =>
                                  setSettings({
                                    ...settings,
                                    taxProfile: {
                                      ...settings.taxProfile,
                                      registrationCap: Number(e.target.value)
                                    }
                                  })
                                }
                                className={INPUT_CLASS}
                              />
                            </div>
                          </div>

                          <div className="pt-3 border-t border-slate-200/70 dark:border-white/[0.08] space-y-3">
                            <h3 className="font-semibold text-slate-900 dark:text-white">
                              GST Rules (Under-Construction vs OC Ready-to-Move)
                            </h3>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                              <div>
                                <label className="block text-[11px] text-slate-500 dark:text-zinc-400 mb-1">
                                  Under-Construction (%)
                                </label>
                                <input
                                  type="number"
                                  step="0.5"
                                  min={0}
                                  max={28}
                                  value={settings.taxProfile.underConstructionGstPct}
                                  onChange={(e) =>
                                    setSettings({
                                      ...settings,
                                      taxProfile: {
                                        ...settings.taxProfile,
                                        underConstructionGstPct: Number(e.target.value)
                                      }
                                    })
                                  }
                                  className={INPUT_CLASS}
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] text-slate-500 dark:text-zinc-400 mb-1">
                                  Affordable Housing (%)
                                </label>
                                <input
                                  type="number"
                                  step="0.5"
                                  min={0}
                                  max={18}
                                  value={settings.taxProfile.affordableGstPct}
                                  onChange={(e) =>
                                    setSettings({
                                      ...settings,
                                      taxProfile: {
                                        ...settings.taxProfile,
                                        affordableGstPct: Number(e.target.value)
                                      }
                                    })
                                  }
                                  className={INPUT_CLASS}
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] text-slate-500 dark:text-zinc-400 mb-1">
                                  Commercial (%)
                                </label>
                                <input
                                  type="number"
                                  step="0.5"
                                  min={0}
                                  max={28}
                                  value={settings.taxProfile.commercialGstPct}
                                  onChange={(e) =>
                                    setSettings({
                                      ...settings,
                                      taxProfile: {
                                        ...settings.taxProfile,
                                        commercialGstPct: Number(e.target.value)
                                      }
                                    })
                                  }
                                  className={INPUT_CLASS}
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] text-slate-500 dark:text-zinc-400 mb-1">
                                  OC / Ready-to-Move (%)
                                </label>
                                <input
                                  type="number"
                                  step="0.5"
                                  min={0}
                                  max={12}
                                  value={settings.taxProfile.readyToMoveOcGstPct}
                                  onChange={(e) =>
                                    setSettings({
                                      ...settings,
                                      taxProfile: {
                                        ...settings.taxProfile,
                                        readyToMoveOcGstPct: Number(e.target.value)
                                      }
                                    })
                                  }
                                  className={INPUT_CLASS}
                                />
                              </div>
                            </div>
                          </div>

                          <div className="pt-3 border-t border-slate-200/70 dark:border-white/[0.08] space-y-3">
                            <h3 className="font-semibold text-slate-900 dark:text-white">
                              Circle Rate / Ready Reckoner Guard
                            </h3>
                            <label className="flex items-start gap-2.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={settings.taxProfile.applyCircleRateFloor}
                                onChange={(e) =>
                                  setSettings({
                                    ...settings,
                                    taxProfile: {
                                      ...settings.taxProfile,
                                      applyCircleRateFloor: e.target.checked
                                    }
                                  })
                                }
                                className={`${CHECKBOX_CLASS} mt-0.5`}
                              />
                              <span className="text-slate-700 dark:text-zinc-200 leading-relaxed">
                                Calculate Stamp Duty &amp; Registration on max(Agreement Value, Circle Rate Valuation) when a unit or listing specifies a Circle Rate per sq.ft
                              </span>
                            </label>
                            <div>
                              <label className="block font-medium text-slate-700 dark:text-zinc-300 mb-1">
                                Default Tenant Circle Rate (₹ / sq.ft, 0 = per-project / per-unit only)
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={settings.taxProfile.defaultCircleRatePerSqFt}
                                onChange={(e) =>
                                  setSettings({
                                    ...settings,
                                    taxProfile: {
                                      ...settings.taxProfile,
                                      defaultCircleRatePerSqFt: Number(e.target.value)
                                    }
                                  })
                                }
                                className={INPUT_CLASS}
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {activeTab === 'docs' && (
                        <div className="space-y-4">
                          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#121216] max-w-full overflow-x-auto scrollbar-none">
                            {DOC_CATEGORIES.map((cat) => (
                              <button
                                key={cat}
                                type="button"
                                onClick={() => setActiveDocCategory(cat)}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                                  activeDocCategory === cat
                                    ? 'bg-white dark:bg-[#24242B] text-slate-900 dark:text-white font-semibold'
                                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                              >
                                {cat}
                              </button>
                            ))}
                          </div>

                          <div className="space-y-2">
                            {settings.legalDocumentTemplates
                              .map((tpl, index) => ({ tpl, index }))
                              .filter(({ tpl }) => tpl.category === activeDocCategory)
                              .map(({ tpl, index }) => (
                                <div
                                  key={`${tpl.docKey}-${index}`}
                                  className="p-3 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-[#1C1C22] flex items-center justify-between gap-3"
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="font-medium text-slate-900 dark:text-white truncate">
                                      {tpl.label}
                                    </div>
                                    {tpl.description && (
                                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                                        {tpl.description}
                                      </div>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-3 shrink-0">
                                    <label className="flex items-center gap-1.5 cursor-pointer text-[11px] text-slate-600 dark:text-zinc-300">
                                      <input
                                        type="checkbox"
                                        checked={tpl.required}
                                        onChange={(e) => {
                                          const next = [...settings.legalDocumentTemplates];
                                          next[index] = { ...tpl, required: e.target.checked };
                                          setSettings({ ...settings, legalDocumentTemplates: next });
                                        }}
                                        className={CHECKBOX_CLASS}
                                      />
                                      <span>Mandatory</span>
                                    </label>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSettings({
                                          ...settings,
                                          legalDocumentTemplates: settings.legalDocumentTemplates.filter(
                                            (_, i) => i !== index
                                          )
                                        });
                                      }}
                                      aria-label={`Remove ${tpl.label}`}
                                      className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                          </div>

                          <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-white/10 space-y-2.5">
                            <h4 className="font-semibold text-slate-900 dark:text-white">
                              Add Custom Document Check ({activeDocCategory})
                            </h4>
                            <input
                              type="text"
                              value={newDocLabel}
                              onChange={(e) => setNewDocLabel(e.target.value)}
                              placeholder="Document name (e.g. Urban Land Ceiling NOC)"
                              className={INPUT_CLASS}
                            />
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={newDocDesc}
                                onChange={(e) => setNewDocDesc(e.target.value)}
                                placeholder="Verification instruction (optional)"
                                className={`${INPUT_CLASS} flex-1`}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const label = newDocLabel.trim();
                                  if (!label) return;
                                  const docKey = label
                                    .toLowerCase()
                                    .replace(/[^a-z0-9]+/g, '_')
                                    .replace(/^_|_$/g, '');
                                  setSettings({
                                    ...settings,
                                    legalDocumentTemplates: [
                                      ...settings.legalDocumentTemplates,
                                      {
                                        docKey: docKey || `doc_${Date.now()}`,
                                        label,
                                        category: activeDocCategory,
                                        required: true,
                                        description: newDocDesc.trim() || undefined
                                      }
                                    ]
                                  });
                                  setNewDocLabel('');
                                  setNewDocDesc('');
                                }}
                                className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" /> Add Check
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {activeTab === 'guards' && (
                        <div className="space-y-4">
                          <div className="space-y-2">
                            <label className="block font-medium text-slate-700 dark:text-zinc-300">
                              Compliance Guard Behavior
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <button
                                type="button"
                                onClick={() =>
                                  setSettings({
                                    ...settings,
                                    complianceRules: { ...settings.complianceRules, enforcementMode: 'warn' }
                                  })
                                }
                                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                                  settings.complianceRules.enforcementMode === 'warn'
                                    ? 'border-slate-900 dark:border-white bg-slate-50 dark:bg-white/10'
                                    : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/25'
                                }`}
                              >
                                <div className="font-semibold text-slate-900 dark:text-white">
                                  Warn &amp; Allow Override
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                                  Surfaces warnings when mandatory papers are pending, token expires, or collections exceed 10% pre-BBA without blocking saves
                                </p>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setSettings({
                                    ...settings,
                                    complianceRules: { ...settings.complianceRules, enforcementMode: 'strict' }
                                  })
                                }
                                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                                  settings.complianceRules.enforcementMode === 'strict'
                                    ? 'border-slate-900 dark:border-white bg-slate-50 dark:bg-white/10'
                                    : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/25'
                                }`}
                              >
                                <div className="font-semibold text-slate-900 dark:text-white">
                                  Strict Block
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                                  Blocks Agreement Execution and demands above the Pre-BBA cap unless verified or explicitly overridden
                                </p>
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div>
                              <label className="block font-medium text-slate-700 dark:text-zinc-300 mb-1">
                                Token Hold Validity (Days)
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={180}
                                value={settings.complianceRules.tokenValidityDays}
                                onChange={(e) =>
                                  setSettings({
                                    ...settings,
                                    complianceRules: {
                                      ...settings.complianceRules,
                                      tokenValidityDays: Number(e.target.value)
                                    }
                                  })
                                }
                                className={INPUT_CLASS}
                              />
                              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                                Auto-calculates token expiration date when marking Token Received
                              </p>
                            </div>
                            <div>
                              <label className="block font-medium text-slate-700 dark:text-zinc-300 mb-1">
                                RERA Pre-BBA Collection Cap (%)
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={100}
                                value={settings.complianceRules.preBbaBookingCapPct}
                                onChange={(e) =>
                                  setSettings({
                                    ...settings,
                                    complianceRules: {
                                      ...settings.complianceRules,
                                      preBbaBookingCapPct: Number(e.target.value)
                                    }
                                  })
                                }
                                className={INPUT_CLASS}
                              />
                              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                                Standard RERA Section 13 limit is 10% prior to executing Builder-Buyer Agreement
                              </p>
                            </div>
                          </div>

                          <label className="flex items-center gap-2.5 cursor-pointer pt-1">
                            <input
                              type="checkbox"
                              checked={settings.complianceRules.requireBbaForDemandAboveCap}
                              onChange={(e) =>
                                setSettings({
                                  ...settings,
                                  complianceRules: {
                                    ...settings.complianceRules,
                                    requireBbaForDemandAboveCap: e.target.checked
                                  }
                                })
                              }
                              className={CHECKBOX_CLASS}
                            />
                            <span className="text-slate-700 dark:text-zinc-200">
                              Enforce Pre-BBA cap on Developer Demand Notices and Deal collections
                            </span>
                          </label>
                        </div>
                      )}

                      {activeTab === 'taxonomy' && (
                        <div className="space-y-5">
                          <div className="space-y-2.5">
                            <h3 className="font-semibold text-slate-900 dark:text-white">
                              Indian Parking Inventory Types &amp; Default ₹ Valuation
                            </h3>
                            <div className="space-y-2">
                              {settings.taxonomyConfig.parkingTypes.map((p, idx) => (
                                <div
                                  key={`${p.key}-${idx}`}
                                  className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-[#1C1C22]"
                                >
                                  <div className="col-span-6 font-medium text-slate-900 dark:text-white truncate">
                                    {p.label}
                                  </div>
                                  <div className="col-span-5">
                                    <input
                                      type="number"
                                      min={0}
                                      value={p.defaultCostInr}
                                      onChange={(e) => {
                                        const next = [...settings.taxonomyConfig.parkingTypes];
                                        next[idx] = { ...p, defaultCostInr: Number(e.target.value) };
                                        setSettings({
                                          ...settings,
                                          taxonomyConfig: { ...settings.taxonomyConfig, parkingTypes: next }
                                        });
                                      }}
                                      className={`${INPUT_CLASS} py-1.5`}
                                    />
                                  </div>
                                  <div className="col-span-1 flex justify-end">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSettings({
                                          ...settings,
                                          taxonomyConfig: {
                                            ...settings.taxonomyConfig,
                                            parkingTypes: settings.taxonomyConfig.parkingTypes.filter(
                                              (_, i) => i !== idx
                                            )
                                          }
                                        })
                                      }
                                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>

                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={newParkingLabel}
                                onChange={(e) => setNewParkingLabel(e.target.value)}
                                placeholder="Add parking type (e.g. Tandem Covered)"
                                className={`${INPUT_CLASS} flex-1`}
                              />
                              <input
                                type="number"
                                min={0}
                                value={newParkingCost}
                                onChange={(e) => setNewParkingCost(Number(e.target.value))}
                                placeholder="₹ Cost"
                                className={`${INPUT_CLASS} w-28`}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const label = newParkingLabel.trim();
                                  if (!label) return;
                                  setSettings({
                                    ...settings,
                                    taxonomyConfig: {
                                      ...settings.taxonomyConfig,
                                      parkingTypes: [
                                        ...settings.taxonomyConfig.parkingTypes,
                                        { key: label.split(' ')[0] || 'Custom', label, defaultCostInr: newParkingCost }
                                      ]
                                    }
                                  });
                                  setNewParkingLabel('');
                                }}
                                className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                Add
                              </button>
                            </div>
                          </div>

                          <div className="pt-3 border-t border-slate-200/70 dark:border-white/[0.08] space-y-2.5">
                            <h3 className="font-semibold text-slate-900 dark:text-white">
                              Enabled Property &amp; Unit Configurations
                            </h3>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                              {settings.taxonomyConfig.customUnitTypes.map((u, idx) => (
                                <div
                                  key={`${u}-${idx}`}
                                  className="px-2.5 py-1.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-[#1C1C22] flex items-center justify-between gap-2"
                                >
                                  <span className="truncate font-medium">{u}</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSettings({
                                        ...settings,
                                        taxonomyConfig: {
                                          ...settings.taxonomyConfig,
                                          customUnitTypes: settings.taxonomyConfig.customUnitTypes.filter(
                                            (_, i) => i !== idx
                                          )
                                        }
                                      })
                                    }
                                    className="text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              ))}
                            </div>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={newUnitType}
                                onChange={(e) => setNewUnitType(e.target.value)}
                                placeholder="Add config (e.g. Villa Plot)"
                                className={`${INPUT_CLASS} flex-1`}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const v = newUnitType.trim();
                                  if (!v) return;
                                  setSettings({
                                    ...settings,
                                    taxonomyConfig: {
                                      ...settings.taxonomyConfig,
                                      customUnitTypes: [...settings.taxonomyConfig.customUnitTypes, v]
                                    }
                                  });
                                  setNewUnitType('');
                                }}
                                className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                Add Config
                              </button>
                            </div>
                          </div>

                          <div className="pt-3 border-t border-slate-200/70 dark:border-white/[0.08] space-y-2.5">
                            <h3 className="font-semibold text-slate-900 dark:text-white">
                              Indian Yield &amp; Exit ROI Benchmarks
                            </h3>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                              <div>
                                <label className="block text-[11px] text-slate-500 dark:text-zinc-400 mb-1">
                                  Residential Yield (%)
                                </label>
                                <input
                                  type="number"
                                  step="0.1"
                                  value={settings.investmentBenchmarks.residentialRentalYieldPct}
                                  onChange={(e) =>
                                    setSettings({
                                      ...settings,
                                      investmentBenchmarks: {
                                        ...settings.investmentBenchmarks,
                                        residentialRentalYieldPct: Number(e.target.value)
                                      }
                                    })
                                  }
                                  className={INPUT_CLASS}
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] text-slate-500 dark:text-zinc-400 mb-1">
                                  Commercial Yield (%)
                                </label>
                                <input
                                  type="number"
                                  step="0.1"
                                  value={settings.investmentBenchmarks.commercialRentalYieldPct}
                                  onChange={(e) =>
                                    setSettings({
                                      ...settings,
                                      investmentBenchmarks: {
                                        ...settings.investmentBenchmarks,
                                        commercialRentalYieldPct: Number(e.target.value)
                                      }
                                    })
                                  }
                                  className={INPUT_CLASS}
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] text-slate-500 dark:text-zinc-400 mb-1">
                                  Appreciation (%/yr)
                                </label>
                                <input
                                  type="number"
                                  step="0.5"
                                  value={settings.investmentBenchmarks.defaultAnnualAppreciationPct}
                                  onChange={(e) =>
                                    setSettings({
                                      ...settings,
                                      investmentBenchmarks: {
                                        ...settings.investmentBenchmarks,
                                        defaultAnnualAppreciationPct: Number(e.target.value)
                                      }
                                    })
                                  }
                                  className={INPUT_CLASS}
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] text-slate-500 dark:text-zinc-400 mb-1">
                                  Hold Horizon (Yrs)
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  max={40}
                                  value={settings.investmentBenchmarks.defaultHoldYears}
                                  onChange={(e) =>
                                    setSettings({
                                      ...settings,
                                      investmentBenchmarks: {
                                        ...settings.investmentBenchmarks,
                                        defaultHoldYears: Number(e.target.value)
                                      }
                                    })
                                  }
                                  className={INPUT_CLASS}
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {activeTab === 'sharing' && (
                        <div className="space-y-4">
                          <div className="space-y-1">
                            <h3 className="font-semibold text-slate-900 dark:text-white">
                              Default Public Share &amp; Hide Controls
                            </h3>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                              Set system defaults whenever a folder or shortlist link is created. You can still customize any folder individually.
                            </p>
                          </div>

                          {(
                            [
                              {
                                key: 'hideSoldUnits',
                                label: 'Hide sold or rented listings by default',
                                hint: 'Excluded automatically from shared Airbnb folder showcases'
                              },
                              {
                                key: 'hideHeldUnits',
                                label: 'Hide held, reserved or booked units by default',
                                hint: 'Shows only freely available units to public visitors'
                              },
                              {
                                key: 'hideExactPrice',
                                label: 'Hide exact pricing by default',
                                hint: 'Displays Price on Request instead of exact rupee figure'
                              },
                              {
                                key: 'hideCostSheet',
                                label: 'Hide cost sheet and circle rate breakdown',
                                hint: 'Redacts stamp duty, parking and GST tables from public pages'
                              },
                              {
                                key: 'hideLegalDocs',
                                label: 'Hide legal documents and RERA approval numbers',
                                hint: 'Keeps 7/12, EC, CC, OC and legal papers private until site visit'
                              },
                              {
                                key: 'hideContactOwner',
                                label: 'Hide owner and direct builder contact numbers',
                                hint: 'Routes inquiries safely through your agency desk'
                              }
                            ] as const
                          ).map((item) => {
                            const defaults = settings.publicShareDefaults || {
                              hideSoldUnits: true,
                              hideHeldUnits: false,
                              hideExactPrice: false,
                              hideCostSheet: false,
                              hideLegalDocs: false,
                              hideContactOwner: false,
                              defaultExpiryDays: 0
                            };
                            return (
                              <label
                                key={item.key}
                                className="flex items-start justify-between gap-3 p-3 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-[#1C1C22]/70 cursor-pointer"
                              >
                                <div className="space-y-0.5">
                                  <span className="font-medium text-slate-900 dark:text-white block">
                                    {item.label}
                                  </span>
                                  <span className="text-[11px] text-slate-500 dark:text-zinc-400 block">
                                    {item.hint}
                                  </span>
                                </div>
                                <input
                                  type="checkbox"
                                  checked={Boolean(defaults[item.key])}
                                  onChange={(e) =>
                                    setSettings({
                                      ...settings,
                                      publicShareDefaults: {
                                        ...defaults,
                                        [item.key]: e.target.checked
                                      }
                                    })
                                  }
                                  className={`${CHECKBOX_CLASS} mt-0.5 shrink-0`}
                                />
                              </label>
                            );
                          })}

                          <div className="pt-1">
                            <label className="block font-medium text-slate-700 dark:text-zinc-300 mb-1">
                              Default Link Expiry (Days, 0 = Never Expires)
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={365}
                              value={settings.publicShareDefaults?.defaultExpiryDays ?? 0}
                              onChange={(e) => {
                                const defaults = settings.publicShareDefaults || {
                                  hideSoldUnits: true,
                                  hideHeldUnits: false,
                                  hideExactPrice: false,
                                  hideCostSheet: false,
                                  hideLegalDocs: false,
                                  hideContactOwner: false,
                                  defaultExpiryDays: 0
                                };
                                setSettings({
                                  ...settings,
                                  publicShareDefaults: {
                                    ...defaults,
                                    defaultExpiryDays: Number(e.target.value)
                                  }
                                });
                              }}
                              className={INPUT_CLASS}
                            />
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* Footer */}
                <div className="px-5 py-3.5 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3 shrink-0 bg-slate-50/70 dark:bg-[#121216]/80">
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Applies to Developer OS &amp; Broker OS in India (INR ₹)
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#1C1C22] text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-[#24242B] cursor-pointer"
                    >
                      Close
                    </button>
                    <button
                      type="button"
                      disabled={saving || !settings}
                      onClick={handleSave}
                      className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-black dark:hover:bg-zinc-200 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{saving ? 'Saving' : 'Save Rules'}</span>
                    </button>
                  </div>
                </div>
              </motion.aside>
            </div>
          </div>
        )}
      </AnimatePresence>
    </MotionConfig>,
    document.body
  );
};
