'use client';

import React, { useMemo, useState } from 'react';
import { Percent, Plus, Trash2 } from 'lucide-react';
import { SalonPolicy } from '@/types/salon';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { TahoeSwitch } from '@/components/shared/TahoeSwitch';
import {
  SALON_GOV_CARD_CLASS,
  SALON_GOV_INPUT_CLASS,
  SALON_GOV_SWITCH_ROW_CLASS,
  SalonPolicyPanelProps,
  SalonSaveButton,
  usePanelToast,
  useSyncedDraft,
} from './salonSettingsShared';

export const SalonCommissionPayrollPanel: React.FC<SalonPolicyPanelProps> = ({
  policy,
  loading = false,
  saving = false,
  onSavePolicyPatch,
}) => {
  const baseDraft = useMemo(
    () => ({
      commissionBasis: policy.commissionBasis,
      packageRedemptionCommissionRule: policy.packageRedemptionCommissionRule,
      retailCommissionRate: policy.retailCommissionRate,
      attendanceGraceMinutes: policy.attendanceGraceMinutes,
      epfEnabled: policy.epfEnabled,
      esicEnabled: policy.esicEnabled,
      ptEnabled: policy.ptEnabled,
      tieredSlabs: policy.tieredSlabs || [],
    }),
    [policy]
  );
  const [draft, setDraft, resetDraft] = useSyncedDraft(baseDraft);
  const [localSaving, setLocalSaving] = useState(false);
  const { showToast, toastElement } = usePanelToast();

  const handleAddSlab = () => {
    const lastMin =
      draft.tieredSlabs.length > 0
        ? draft.tieredSlabs[draft.tieredSlabs.length - 1].minRevenue + 50000
        : 50000;
    setDraft((prev) => ({
      ...prev,
      tieredSlabs: [...prev.tieredSlabs, { minRevenue: lastMin, rate: 12 }],
    }));
  };

  const handleRemoveSlab = (idx: number) => {
    setDraft((prev) => ({
      ...prev,
      tieredSlabs: prev.tieredSlabs.filter((_, i) => i !== idx),
    }));
  };

  const handleSave = async () => {
    setLocalSaving(true);
    try {
      const cleanedSlabs = draft.tieredSlabs
        .map((s) => ({
          minRevenue: Math.max(0, Number(s.minRevenue) || 0),
          rate: Math.max(0, Math.min(100, Number(s.rate) || 0)),
        }))
        .sort((a, b) => a.minRevenue - b.minRevenue);

      const ok = await onSavePolicyPatch(
        {
          commissionBasis: draft.commissionBasis,
          packageRedemptionCommissionRule: draft.packageRedemptionCommissionRule,
          retailCommissionRate: Math.max(0, Math.min(100, Number(draft.retailCommissionRate) || 0)),
          attendanceGraceMinutes: Math.max(0, Math.min(120, Math.round(Number(draft.attendanceGraceMinutes) || 0))),
          epfEnabled: draft.epfEnabled,
          esicEnabled: draft.esicEnabled,
          ptEnabled: draft.ptEnabled,
          tieredSlabs: cleanedSlabs,
        },
        'Commission & payroll governance saved'
      );
      if (ok) {
        resetDraft();
        showToast('Commission & payroll settings saved', 'success');
      } else {
        showToast('Could not save commission settings', 'error');
      }
    } finally {
      setLocalSaving(false);
    }
  };

  return (
    <div data-settings-anchor="salon-commission-payroll" className={SALON_GOV_CARD_CLASS}>
      {toastElement}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Percent className="w-4 h-4 text-[#0f766e] dark:text-teal-400 shrink-0" />
            <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
              Commission Rules, Tiered Slabs &amp; Statutory Compliance
            </h4>
          </div>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Define revenue attribution basis, package session payouts, tiered commission thresholds, and payroll deductions
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
            Commission Calculation Basis
          </label>
          <SalonSelect
            aria-label="Commission Calculation Basis"
            disabled={loading}
            value={draft.commissionBasis}
            onValueChange={(val) =>
              setDraft((prev) => ({
                ...prev,
                commissionBasis: val as SalonPolicy['commissionBasis'],
              }))
            }
            className={SALON_GOV_INPUT_CLASS}
          >
            <option value="net_ex_gst">Net Revenue (Excluding GST)</option>
            <option value="gross">Gross Billed Amount (Incl. GST)</option>
            <option value="net_of_backbar">Net After Backbar Product Cost</option>
          </SalonSelect>
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
            Package Session Redemption Payout
          </label>
          <SalonSelect
            aria-label="Package Session Redemption Payout"
            disabled={loading}
            value={draft.packageRedemptionCommissionRule}
            onValueChange={(val) =>
              setDraft((prev) => ({
                ...prev,
                packageRedemptionCommissionRule: val as SalonPolicy['packageRedemptionCommissionRule'],
              }))
            }
            className={SALON_GOV_INPUT_CLASS}
          >
            <option value="prorated">Prorated Package Session Value</option>
            <option value="full_menu">Full Menu Price Equivalent</option>
            <option value="zero">Zero Commission on Package Redemptions</option>
          </SalonSelect>
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
            Retail Product Commission Rate (%)
          </label>
          <input
            type="number"
            min={0}
            max={100}
            disabled={loading}
            value={draft.retailCommissionRate}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                retailCommissionRate: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
              }))
            }
            className={`${SALON_GOV_INPUT_CLASS} tabular-nums`}
          />
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
            Attendance Check-In Grace (Minutes)
          </label>
          <input
            type="number"
            min={0}
            max={120}
            disabled={loading}
            value={draft.attendanceGraceMinutes}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                attendanceGraceMinutes: Math.max(0, Math.min(120, Math.round(Number(e.target.value) || 0))),
              }))
            }
            className={`${SALON_GOV_INPUT_CLASS} tabular-nums`}
          />
        </div>
      </div>

      {/* Statutory toggles */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className={SALON_GOV_SWITCH_ROW_CLASS}>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-white">EPF Deduction</div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">Provident fund on payroll</div>
          </div>
          <TahoeSwitch
            checked={draft.epfEnabled}
            disabled={loading}
            onChange={(val) => setDraft((prev) => ({ ...prev, epfEnabled: val }))}
            label="Toggle EPF deduction"
            size="mini"
          />
        </div>

        <div className={SALON_GOV_SWITCH_ROW_CLASS}>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-white">ESIC Deduction</div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">Employee state insurance</div>
          </div>
          <TahoeSwitch
            checked={draft.esicEnabled}
            disabled={loading}
            onChange={(val) => setDraft((prev) => ({ ...prev, esicEnabled: val }))}
            label="Toggle ESIC deduction"
            size="mini"
          />
        </div>

        <div className={SALON_GOV_SWITCH_ROW_CLASS}>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-white">Professional Tax (PT)</div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">State monthly slab</div>
          </div>
          <TahoeSwitch
            checked={draft.ptEnabled}
            disabled={loading}
            onChange={(val) => setDraft((prev) => ({ ...prev, ptEnabled: val }))}
            label="Toggle Professional Tax"
            size="mini"
          />
        </div>
      </div>

      {/* Tiered Revenue Slabs */}
      <div className="p-3.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-slate-900 dark:text-white">
              Tiered Monthly Revenue Commission Slabs
            </div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
              Automatically boost stylist commission rate once monthly service revenue passes each threshold
            </div>
          </div>
          <button
            type="button"
            disabled={loading || draft.tieredSlabs.length >= 20}
            onClick={handleAddSlab}
            className="tahoe-touch-target h-8 px-2.5 rounded-xl bg-slate-900/6 hover:bg-slate-900/12 dark:bg-white/10 dark:hover:bg-white/16 text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Slab</span>
          </button>
        </div>

        {draft.tieredSlabs.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            No custom revenue slabs configured. Flat staff commission rates apply.
          </p>
        ) : (
          <div className="space-y-2">
            {draft.tieredSlabs.map((slab, idx) => (
              <div key={idx} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-center">
                <input
                  type="number"
                  min={0}
                  disabled={loading}
                  value={slab.minRevenue}
                  onChange={(e) => {
                    const val = Math.max(0, Number(e.target.value) || 0);
                    setDraft((prev) => ({
                      ...prev,
                      tieredSlabs: prev.tieredSlabs.map((row, i) =>
                        i === idx ? { ...row, minRevenue: val } : row
                      ),
                    }));
                  }}
                  placeholder="Min Revenue ₹"
                  aria-label={`Slab ${idx + 1} minimum revenue`}
                  className={`${SALON_GOV_INPUT_CLASS} tabular-nums`}
                />
                <input
                  type="number"
                  min={0}
                  max={100}
                  disabled={loading}
                  value={slab.rate}
                  onChange={(e) => {
                    const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                    setDraft((prev) => ({
                      ...prev,
                      tieredSlabs: prev.tieredSlabs.map((row, i) =>
                        i === idx ? { ...row, rate: val } : row
                      ),
                    }));
                  }}
                  placeholder="Rate %"
                  aria-label={`Slab ${idx + 1} commission percentage`}
                  className={`${SALON_GOV_INPUT_CLASS} tabular-nums`}
                />
                <button
                  type="button"
                  onClick={() => handleRemoveSlab(idx)}
                  aria-label={`Remove slab ${idx + 1}`}
                  className="tahoe-touch-target w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <SalonSaveButton
        saving={saving || localSaving}
        disabled={loading}
        onClick={() => void handleSave()}
      />
    </div>
  );
};
