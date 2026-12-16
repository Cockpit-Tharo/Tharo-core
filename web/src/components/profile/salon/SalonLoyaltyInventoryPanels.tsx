'use client';

import React, { useMemo, useState } from 'react';
import { Award, PackageCheck, ShieldAlert } from 'lucide-react';
import { SalonPolicy } from '@/types/salon';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { TahoeSwitch } from '@/components/shared/TahoeSwitch';
import {
  ComingSoonBadge,
  DEFAULT_UNIMPLEMENTED_SALON_POLICY_KEYS,
  SALON_GOV_CARD_CLASS,
  SALON_GOV_INPUT_CLASS,
  SALON_GOV_SWITCH_ROW_CLASS,
  SalonPolicyPanelProps,
  SalonSaveButton,
  usePanelToast,
  useSyncedDraft,
} from './salonSettingsShared';

export const SalonLoyaltyAntiLeakPanel: React.FC<SalonPolicyPanelProps> = ({
  policy,
  unimplementedKeys,
  loading = false,
  saving = false,
  onSavePolicyPatch,
}) => {
  const deferred = useMemo(
    () => new Set<string>(unimplementedKeys ?? DEFAULT_UNIMPLEMENTED_SALON_POLICY_KEYS),
    [unimplementedKeys]
  );
  const baseDraft = useMemo(
    () => ({
      pointsEarnPer100Inr: policy.pointsEarnPer100Inr,
      pointsBurnValueInr: policy.pointsBurnValueInr,
      pointsExpiryDays: policy.pointsExpiryDays,
      maxPointsRedeemPct: policy.maxPointsRedeemPct,
      tierSilver: policy.tierThresholds.silver,
      tierGold: policy.tierThresholds.gold,
      tierPlatinum: policy.tierThresholds.platinum,
      discSilver: policy.tierAutoDiscounts.silver,
      discGold: policy.tierAutoDiscounts.gold,
      discPlatinum: policy.tierAutoDiscounts.platinum,
      maskCustomerPhoneForNonAdmin: policy.maskCustomerPhoneForNonAdmin,
      restrictCsvExportToAdmins: policy.restrictCsvExportToAdmins,
      alertOwnerOnBulkUnmask: policy.alertOwnerOnBulkUnmask,
      bulkUnmaskAlertThreshold: policy.bulkUnmaskAlertThreshold,
    }),
    [policy]
  );
  const [draft, setDraft, resetDraft] = useSyncedDraft(baseDraft);
  const [localSaving, setLocalSaving] = useState(false);
  const { showToast, toastElement } = usePanelToast();

  const handleSave = async () => {
    setLocalSaving(true);
    try {
      const ok = await onSavePolicyPatch(
        {
          pointsEarnPer100Inr: Math.max(0, Math.min(100, Number(draft.pointsEarnPer100Inr) || 0)),
          pointsBurnValueInr: Math.max(0.1, Math.min(100, Number(draft.pointsBurnValueInr) || 1)),
          pointsExpiryDays: Math.max(30, Math.min(3650, Math.round(Number(draft.pointsExpiryDays) || 365))),
          maxPointsRedeemPct: Math.max(0, Math.min(100, Number(draft.maxPointsRedeemPct) || 0)),
          tierThresholds: {
            silver: Math.max(0, Number(draft.tierSilver) || 0),
            gold: Math.max(0, Number(draft.tierGold) || 0),
            platinum: Math.max(0, Number(draft.tierPlatinum) || 0),
          },
          tierAutoDiscounts: {
            silver: Math.max(0, Math.min(100, Number(draft.discSilver) || 0)),
            gold: Math.max(0, Math.min(100, Number(draft.discGold) || 0)),
            platinum: Math.max(0, Math.min(100, Number(draft.discPlatinum) || 0)),
          },
          maskCustomerPhoneForNonAdmin: draft.maskCustomerPhoneForNonAdmin,
          restrictCsvExportToAdmins: draft.restrictCsvExportToAdmins,
          alertOwnerOnBulkUnmask: draft.alertOwnerOnBulkUnmask,
          bulkUnmaskAlertThreshold: Math.max(1, Math.min(500, Math.round(Number(draft.bulkUnmaskAlertThreshold) || 5))),
        },
        'Loyalty & CRM anti-leak rules saved'
      );
      if (ok) {
        resetDraft();
        showToast('Loyalty & anti-leak rules saved', 'success');
      } else {
        showToast('Could not save loyalty & anti-leak rules', 'error');
      }
    } finally {
      setLocalSaving(false);
    }
  };

  return (
    <div data-settings-anchor="salon-loyalty-antileak" className={SALON_GOV_CARD_CLASS}>
      {toastElement}
      <div>
        <div className="flex items-center gap-2">
          <Award className="w-4 h-4 text-[#0f766e] dark:text-teal-400 shrink-0" />
          <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
            Loyalty Points, VIP Tier Perks &amp; Client Data Anti-Leak
          </h4>
        </div>
        <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
          Configure earn/burn rates, automatic VIP discounts, phone masking for floor staff, and bulk-unmask alerts
        </p>
      </div>

      {/* Points Economy */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
            Points Earned / ₹100
          </label>
          <input
            type="number"
            min={0}
            max={100}
            step="0.5"
            disabled={loading}
            value={draft.pointsEarnPer100Inr}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, pointsEarnPer100Inr: Math.max(0, Number(e.target.value) || 0) }))
            }
            className={`${SALON_GOV_INPUT_CLASS} tabular-nums`}
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
            1 Point Redeem Value (₹)
          </label>
          <input
            type="number"
            min={0.1}
            max={100}
            step="0.1"
            disabled={loading}
            value={draft.pointsBurnValueInr}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, pointsBurnValueInr: Math.max(0.1, Number(e.target.value) || 0.1) }))
            }
            className={`${SALON_GOV_INPUT_CLASS} tabular-nums`}
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5 flex-wrap mb-1">
            <span>Points Expiry (Days)</span>
            {deferred.has('pointsExpiryDays') && <ComingSoonBadge />}
          </label>
          <input
            type="number"
            min={30}
            max={3650}
            disabled={loading || deferred.has('pointsExpiryDays')}
            value={draft.pointsExpiryDays}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, pointsExpiryDays: Math.max(30, Number(e.target.value) || 30) }))
            }
            className={`${SALON_GOV_INPUT_CLASS} tabular-nums disabled:opacity-55`}
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
            Max Bill Payable by Points (%)
          </label>
          <input
            type="number"
            min={0}
            max={100}
            disabled={loading}
            value={draft.maxPointsRedeemPct}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, maxPointsRedeemPct: Math.max(0, Math.min(100, Number(e.target.value) || 0)) }))
            }
            className={`${SALON_GOV_INPUT_CLASS} tabular-nums`}
          />
        </div>
      </div>

      {/* Tier Thresholds & Auto Discounts */}
      <div className="p-3.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] space-y-2.5">
        <div className="text-xs font-semibold text-slate-900 dark:text-white">
          Membership Tier Spend Thresholds &amp; Automatic POS Discounts
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Silver Tier</div>
            <input
              type="number"
              min={0}
              disabled={loading}
              value={draft.tierSilver}
              onChange={(e) => setDraft((prev) => ({ ...prev, tierSilver: Math.max(0, Number(e.target.value) || 0) }))}
              placeholder="Spend ₹"
              aria-label="Silver spend threshold"
              className={`${SALON_GOV_INPUT_CLASS} tabular-nums`}
            />
            <input
              type="number"
              min={0}
              max={100}
              disabled={loading}
              value={draft.discSilver}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, discSilver: Math.max(0, Math.min(100, Number(e.target.value) || 0)) }))
              }
              placeholder="Auto discount %"
              aria-label="Silver auto discount percentage"
              className={`${SALON_GOV_INPUT_CLASS} tabular-nums`}
            />
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">Gold Tier</div>
            <input
              type="number"
              min={0}
              disabled={loading}
              value={draft.tierGold}
              onChange={(e) => setDraft((prev) => ({ ...prev, tierGold: Math.max(0, Number(e.target.value) || 0) }))}
              placeholder="Spend ₹"
              aria-label="Gold spend threshold"
              className={`${SALON_GOV_INPUT_CLASS} tabular-nums`}
            />
            <input
              type="number"
              min={0}
              max={100}
              disabled={loading}
              value={draft.discGold}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, discGold: Math.max(0, Math.min(100, Number(e.target.value) || 0)) }))
              }
              placeholder="Auto discount %"
              aria-label="Gold auto discount percentage"
              className={`${SALON_GOV_INPUT_CLASS} tabular-nums`}
            />
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-teal-700 dark:text-teal-300">Platinum Tier</div>
            <input
              type="number"
              min={0}
              disabled={loading}
              value={draft.tierPlatinum}
              onChange={(e) => setDraft((prev) => ({ ...prev, tierPlatinum: Math.max(0, Number(e.target.value) || 0) }))}
              placeholder="Spend ₹"
              aria-label="Platinum spend threshold"
              className={`${SALON_GOV_INPUT_CLASS} tabular-nums`}
            />
            <input
              type="number"
              min={0}
              max={100}
              disabled={loading}
              value={draft.discPlatinum}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, discPlatinum: Math.max(0, Math.min(100, Number(e.target.value) || 0)) }))
              }
              placeholder="Auto discount %"
              aria-label="Platinum auto discount percentage"
              className={`${SALON_GOV_INPUT_CLASS} tabular-nums`}
            />
          </div>
        </div>
      </div>

      {/* Anti-Leak Controls */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-zinc-200">
          <ShieldAlert className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          <span>Client Phone &amp; Export Anti-Leak Guardrails</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className={SALON_GOV_SWITCH_ROW_CLASS}>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                <span>Mask Client Phones for Non-Admins</span>
                {deferred.has('maskCustomerPhoneForNonAdmin') && <ComingSoonBadge />}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                Hide raw mobile digits from floor stylists until logged reveal
              </div>
            </div>
            <TahoeSwitch
              checked={draft.maskCustomerPhoneForNonAdmin}
              disabled={loading || deferred.has('maskCustomerPhoneForNonAdmin')}
              onChange={(val) => setDraft((prev) => ({ ...prev, maskCustomerPhoneForNonAdmin: val }))}
              label="Toggle non-admin client phone masking"
            />
          </div>

          <div className={SALON_GOV_SWITCH_ROW_CLASS}>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Restrict CSV Exports to Admins
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                Prevent bulk client database downloads by non-admin staff
              </div>
            </div>
            <TahoeSwitch
              checked={draft.restrictCsvExportToAdmins}
              disabled={loading}
              onChange={(val) => setDraft((prev) => ({ ...prev, restrictCsvExportToAdmins: val }))}
              label="Toggle admin-only CSV exports"
            />
          </div>
        </div>

        <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] grid grid-cols-1 sm:grid-cols-[1fr_180px] gap-3 items-center">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Alert Owner on Bulk Phone Unmasking
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                Emit real-time security notification if hourly reveals cross threshold
              </div>
            </div>
            <TahoeSwitch
              checked={draft.alertOwnerOnBulkUnmask}
              disabled={loading}
              onChange={(val) => setDraft((prev) => ({ ...prev, alertOwnerOnBulkUnmask: val }))}
              label="Toggle bulk unmask owner alert"
            />
          </div>

          <div>
            <label className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Hourly Unmask Alert Limit
            </label>
            <input
              type="number"
              min={1}
              max={500}
              disabled={loading || !draft.alertOwnerOnBulkUnmask}
              value={draft.bulkUnmaskAlertThreshold}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, bulkUnmaskAlertThreshold: Math.max(1, Number(e.target.value) || 1) }))
              }
              className={`${SALON_GOV_INPUT_CLASS} tabular-nums disabled:opacity-50`}
            />
          </div>
        </div>
      </div>

      <SalonSaveButton
        saving={saving || localSaving}
        disabled={loading}
        onClick={() => void handleSave()}
      />
    </div>
  );
};

export const SalonInventorySupplyPanel: React.FC<SalonPolicyPanelProps> = ({
  policy,
  unimplementedKeys,
  loading = false,
  saving = false,
  onSavePolicyPatch,
}) => {
  const deferred = useMemo(
    () => new Set<string>(unimplementedKeys ?? DEFAULT_UNIMPLEMENTED_SALON_POLICY_KEYS),
    [unimplementedKeys]
  );
  const baseDraft = useMemo(
    () => ({
      valuationMethod: policy.valuationMethod,
      expiryAlertDays: policy.expiryAlertDays,
      backbarAutoDeductOn: policy.backbarAutoDeductOn,
      autoDraftPoOnLowStock: policy.autoDraftPoOnLowStock,
    }),
    [policy]
  );
  const [draft, setDraft, resetDraft] = useSyncedDraft(baseDraft);
  const [localSaving, setLocalSaving] = useState(false);
  const { showToast, toastElement } = usePanelToast();

  const handleSave = async () => {
    setLocalSaving(true);
    try {
      const ok = await onSavePolicyPatch(
        {
          valuationMethod: draft.valuationMethod,
          expiryAlertDays: draft.expiryAlertDays,
          backbarAutoDeductOn: draft.backbarAutoDeductOn,
          autoDraftPoOnLowStock: draft.autoDraftPoOnLowStock,
        },
        'Inventory & supply rules saved'
      );
      if (ok) {
        resetDraft();
        showToast('Inventory & supply rules saved', 'success');
      } else {
        showToast('Could not save inventory rules', 'error');
      }
    } finally {
      setLocalSaving(false);
    }
  };

  return (
    <div data-settings-anchor="salon-inventory-supply" className={SALON_GOV_CARD_CLASS}>
      {toastElement}
      <div>
        <div className="flex items-center gap-2">
          <PackageCheck className="w-4 h-4 text-[#0f766e] dark:text-teal-400 shrink-0" />
          <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
            Inventory Valuation, Expiry &amp; Backbar Consumption
          </h4>
        </div>
        <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
          Set costing methodology, batch expiry warning window, and automated service recipe deductions
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
            Stock Valuation Method
          </label>
          <SalonSelect
            aria-label="Stock Valuation Method"
            disabled={loading}
            value={draft.valuationMethod}
            onValueChange={(val) =>
              setDraft((prev) => ({
                ...prev,
                valuationMethod: val as SalonPolicy['valuationMethod'],
              }))
            }
            className={SALON_GOV_INPUT_CLASS}
          >
            <option value="FEFO">FEFO (First Expired, First Out)</option>
            <option value="FIFO">FIFO (First In, First Out)</option>
            <option value="WAC">WAC (Weighted Average Cost)</option>
          </SalonSelect>
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
            Batch Expiry Warning Lead
          </label>
          <SalonSelect
            aria-label="Batch Expiry Warning Lead"
            disabled={loading}
            value={String(draft.expiryAlertDays)}
            onValueChange={(val) =>
              setDraft((prev) => ({
                ...prev,
                expiryAlertDays: Number(val) as SalonPolicy['expiryAlertDays'],
              }))
            }
            className={SALON_GOV_INPUT_CLASS}
          >
            <option value="30">30 Days Prior</option>
            <option value="60">60 Days Prior</option>
            <option value="90">90 Days Prior</option>
          </SalonSelect>
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5 flex-wrap mb-1">
            <span>Auto-Deduct Backbar Recipes On</span>
            {deferred.has('backbarAutoDeductOn') && <ComingSoonBadge />}
          </label>
          <SalonSelect
            aria-label="Auto-Deduct Backbar Recipes On"
            disabled={loading || deferred.has('backbarAutoDeductOn')}
            value={draft.backbarAutoDeductOn}
            onValueChange={(val) =>
              setDraft((prev) => ({
                ...prev,
                backbarAutoDeductOn: val as SalonPolicy['backbarAutoDeductOn'],
              }))
            }
            className={`${SALON_GOV_INPUT_CLASS} disabled:opacity-55`}
          >
            <option value="complete_appointment">Appointment Completed</option>
            <option value="invoice_settled">POS Invoice Settled</option>
          </SalonSelect>
        </div>
      </div>

      <div className={SALON_GOV_SWITCH_ROW_CLASS}>
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
            <span>Auto-Draft Purchase Order on Low Stock</span>
            {deferred.has('autoDraftPoOnLowStock') && <ComingSoonBadge />}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-zinc-400">
            Generate draft vendor PO items automatically whenever SKU dips below reorder level
          </div>
        </div>
        <TahoeSwitch
          checked={draft.autoDraftPoOnLowStock}
          disabled={loading || deferred.has('autoDraftPoOnLowStock')}
          onChange={(val) => setDraft((prev) => ({ ...prev, autoDraftPoOnLowStock: val }))}
          label="Toggle auto-draft purchase orders"
        />
      </div>

      <SalonSaveButton
        saving={saving || localSaving}
        disabled={loading}
        onClick={() => void handleSave()}
      />
    </div>
  );
};
