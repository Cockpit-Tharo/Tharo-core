'use client';

import React, { useMemo, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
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

export const SalonPosAntiTheftPanel: React.FC<SalonPolicyPanelProps> = ({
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
      defaultGstSlab: policy.defaultGstSlab,
      taxInclusiveDefault: policy.taxInclusiveDefault,
      cashierMaxDiscount: policy.roleMaxDiscountPct.cashier,
      managerMaxDiscount: policy.roleMaxDiscountPct.manager,
      requireVoidRefundReason: policy.requireVoidRefundReason,
      tipPromptEnabled: policy.tipPromptEnabled,
      tipPresetsText: policy.tipPresets.join(', '),
      tipPoolingMode: policy.tipPoolingMode,
      roundOffCash: policy.roundOffCash,
      autoSendWhatsappReceipt: policy.autoSendWhatsappReceipt,
      receiptLogoUrl: policy.receiptLogoUrl,
    }),
    [policy]
  );
  const [draft, setDraft, resetDraft] = useSyncedDraft(baseDraft);
  const [localSaving, setLocalSaving] = useState(false);
  const { showToast, toastElement } = usePanelToast();

  const handleSave = async () => {
    setLocalSaving(true);
    try {
      const parsedPresets = draft.tipPresetsText
        .split(/[\s,]+/)
        .map((s) => Math.round(Number(s)))
        .filter((n) => Number.isFinite(n) && n >= 0 && n <= 100)
        .slice(0, 6);

      const ok = await onSavePolicyPatch(
        {
          defaultGstSlab: draft.defaultGstSlab,
          taxInclusiveDefault: draft.taxInclusiveDefault,
          roleMaxDiscountPct: {
            cashier: Math.max(0, Math.min(100, Number(draft.cashierMaxDiscount) || 0)),
            manager: Math.max(0, Math.min(100, Number(draft.managerMaxDiscount) || 0)),
          },
          requireVoidRefundReason: draft.requireVoidRefundReason,
          tipPromptEnabled: draft.tipPromptEnabled,
          tipPresets: parsedPresets.length > 0 ? parsedPresets : [5, 10, 15],
          tipPoolingMode: draft.tipPoolingMode,
          roundOffCash: draft.roundOffCash,
          autoSendWhatsappReceipt: draft.autoSendWhatsappReceipt,
          receiptLogoUrl: draft.receiptLogoUrl.trim(),
        },
        'POS & anti-theft governance rules saved'
      );
      if (ok) {
        resetDraft();
        showToast('POS & anti-theft rules saved', 'success');
      } else {
        showToast('Could not save POS governance rules', 'error');
      }
    } finally {
      setLocalSaving(false);
    }
  };

  return (
    <div data-settings-anchor="salon-pos-antitheft" className={SALON_GOV_CARD_CLASS}>
      {toastElement}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0f766e] dark:text-teal-400 shrink-0" />
            <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
              POS Guardrails, Role Discount Caps &amp; Tipping
            </h4>
          </div>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Enforce GST defaults, cashier vs manager discount ceilings, void reasons, and WhatsApp receipt automation
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
            Default POS GST Slab
          </label>
          <SalonSelect
            aria-label="Default POS GST Slab"
            disabled={loading}
            value={String(draft.defaultGstSlab)}
            onValueChange={(val) =>
              setDraft((prev) => ({
                ...prev,
                defaultGstSlab: Number(val) as SalonPolicy['defaultGstSlab'],
              }))
            }
            className={`${SALON_GOV_INPUT_CLASS} tabular-nums`}
          >
            <option value="0">0% (Exempt)</option>
            <option value="5">5% GST</option>
            <option value="12">12% GST</option>
            <option value="18">18% GST (Standard)</option>
            <option value="28">28% GST</option>
          </SalonSelect>
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
            Cashier Max Discount (%)
          </label>
          <input
            type="number"
            min={0}
            max={100}
            disabled={loading}
            value={draft.cashierMaxDiscount}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, cashierMaxDiscount: Math.max(0, Math.min(100, Number(e.target.value) || 0)) }))
            }
            className={`${SALON_GOV_INPUT_CLASS} tabular-nums`}
          />
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
            Manager Max Discount (%)
          </label>
          <input
            type="number"
            min={0}
            max={100}
            disabled={loading}
            value={draft.managerMaxDiscount}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, managerMaxDiscount: Math.max(0, Math.min(100, Number(e.target.value) || 0)) }))
            }
            className={`${SALON_GOV_INPUT_CLASS} tabular-nums`}
          />
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5 flex-wrap mb-1">
            <span>Tip Pooling Mode</span>
            {deferred.has('tipPoolingMode') && <ComingSoonBadge />}
          </label>
          <SalonSelect
            aria-label="Tip Pooling Mode"
            disabled={loading || deferred.has('tipPoolingMode')}
            value={draft.tipPoolingMode}
            onValueChange={(val) =>
              setDraft((prev) => ({
                ...prev,
                tipPoolingMode: val as SalonPolicy['tipPoolingMode'],
              }))
            }
            className={`${SALON_GOV_INPUT_CLASS} disabled:opacity-55`}
          >
            <option value="direct">Direct to Stylist</option>
            <option value="pooled">Branch Tip Pool</option>
            <option value="none">No Tip Tracking</option>
          </SalonSelect>
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5 flex-wrap mb-1">
            <span>Tip Preset Chips (%)</span>
            {deferred.has('tipPresets') && <ComingSoonBadge />}
          </label>
          <input
            type="text"
            disabled={loading || deferred.has('tipPresets') || !draft.tipPromptEnabled}
            value={draft.tipPresetsText}
            onChange={(e) => setDraft((prev) => ({ ...prev, tipPresetsText: e.target.value }))}
            placeholder="5, 10, 15"
            className={`${SALON_GOV_INPUT_CLASS} tabular-nums disabled:opacity-50`}
          />
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
            Receipt Logo URL
          </label>
          <input
            type="url"
            disabled={loading}
            value={draft.receiptLogoUrl}
            onChange={(e) => setDraft((prev) => ({ ...prev, receiptLogoUrl: e.target.value }))}
            placeholder="https://cdn.../logo.png"
            className={SALON_GOV_INPUT_CLASS}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className={SALON_GOV_SWITCH_ROW_CLASS}>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-white">
              Tax-Inclusive Pricing Default
            </div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
              Extract GST backwards from menu MRP on new services &amp; POS items
            </div>
          </div>
          <TahoeSwitch
            checked={draft.taxInclusiveDefault}
            disabled={loading}
            onChange={(val) => setDraft((prev) => ({ ...prev, taxInclusiveDefault: val }))}
            label="Toggle tax-inclusive default"
          />
        </div>

        <div className={SALON_GOV_SWITCH_ROW_CLASS}>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-white">
              Require Void &amp; Refund Reason
            </div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
              Block bill cancellation or refund without mandatory audit reason
            </div>
          </div>
          <TahoeSwitch
            checked={draft.requireVoidRefundReason}
            disabled={loading}
            onChange={(val) => setDraft((prev) => ({ ...prev, requireVoidRefundReason: val }))}
            label="Toggle void and refund reason requirement"
          />
        </div>

        <div className={SALON_GOV_SWITCH_ROW_CLASS}>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
              <span>Show Tip Prompt at Checkout</span>
              {deferred.has('tipPromptEnabled') && <ComingSoonBadge />}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
              Offer quick tip presets on POS counter and self-pay screens
            </div>
          </div>
          <TahoeSwitch
            checked={draft.tipPromptEnabled}
            disabled={loading || deferred.has('tipPromptEnabled')}
            onChange={(val) => setDraft((prev) => ({ ...prev, tipPromptEnabled: val }))}
            label="Toggle checkout tip prompt"
          />
        </div>

        <div className={SALON_GOV_SWITCH_ROW_CLASS}>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-white">
              Round Off Cash Totals &amp; Auto WhatsApp Receipt
            </div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
              Auto-round rupee paise on cash settle and dispatch receipt via WhatsApp
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <TahoeSwitch
              checked={draft.roundOffCash}
              disabled={loading}
              onChange={(val) => setDraft((prev) => ({ ...prev, roundOffCash: val }))}
              label="Toggle cash round-off"
              size="mini"
            />
            <TahoeSwitch
              checked={draft.autoSendWhatsappReceipt}
              disabled={loading}
              onChange={(val) => setDraft((prev) => ({ ...prev, autoSendWhatsappReceipt: val }))}
              label="Toggle auto WhatsApp receipt"
              size="mini"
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
