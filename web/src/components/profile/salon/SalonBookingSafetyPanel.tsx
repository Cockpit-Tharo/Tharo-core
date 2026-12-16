'use client';

import React, { useMemo, useState } from 'react';
import { CalendarCheck2 } from 'lucide-react';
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

export const SalonBookingSafetyPanel: React.FC<SalonPolicyPanelProps> = ({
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
      selfBookMinLeadMinutes: policy.selfBookMinLeadMinutes,
      selfBookMaxDaysAhead: policy.selfBookMaxDaysAhead,
      allowMultiServiceCart: policy.allowMultiServiceCart,
      autoBufferMinutes: policy.autoBufferMinutes,
      highTicketDepositThreshold: policy.highTicketDepositThreshold,
      highTicketDepositPct: policy.highTicketDepositPct,
      cancellationForfeitHours: policy.cancellationForfeitHours,
      requireConsentForChemical: policy.requireConsentForChemical,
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
          selfBookMinLeadMinutes: Math.max(0, Math.min(10080, Math.round(Number(draft.selfBookMinLeadMinutes) || 0))),
          selfBookMaxDaysAhead: Math.max(1, Math.min(365, Math.round(Number(draft.selfBookMaxDaysAhead) || 1))),
          allowMultiServiceCart: draft.allowMultiServiceCart,
          autoBufferMinutes: Math.max(0, Math.min(120, Math.round(Number(draft.autoBufferMinutes) || 0))),
          highTicketDepositThreshold: Math.max(0, Number(draft.highTicketDepositThreshold) || 0),
          highTicketDepositPct: Math.max(0, Math.min(100, Number(draft.highTicketDepositPct) || 0)),
          cancellationForfeitHours: Math.max(0, Math.min(168, Math.round(Number(draft.cancellationForfeitHours) || 0))),
          requireConsentForChemical: draft.requireConsentForChemical,
        },
        'Booking & chemical safety rules saved'
      );
      if (ok) {
        resetDraft();
        showToast('Booking & safety rules saved', 'success');
      } else {
        showToast('Could not save booking rules', 'error');
      }
    } finally {
      setLocalSaving(false);
    }
  };

  return (
    <div data-settings-anchor="salon-booking-safety" className={SALON_GOV_CARD_CLASS}>
      {toastElement}
      <div>
        <div className="flex items-center gap-2">
          <CalendarCheck2 className="w-4 h-4 text-[#0f766e] dark:text-teal-400 shrink-0" />
          <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
            Online Booking Lead Windows, Deposits &amp; Chemical Consent
          </h4>
        </div>
        <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
          Control self-booking horizons, turnover buffers, high-ticket advance deposits, and chemical service waivers
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
            Min Booking Lead (Minutes)
          </label>
          <input
            type="number"
            min={0}
            max={10080}
            disabled={loading}
            value={draft.selfBookMinLeadMinutes}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                selfBookMinLeadMinutes: Math.max(0, Number(e.target.value) || 0),
              }))
            }
            className={`${SALON_GOV_INPUT_CLASS} tabular-nums`}
          />
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
            Max Booking Horizon (Days)
          </label>
          <input
            type="number"
            min={1}
            max={365}
            disabled={loading}
            value={draft.selfBookMaxDaysAhead}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                selfBookMaxDaysAhead: Math.max(1, Number(e.target.value) || 1),
              }))
            }
            className={`${SALON_GOV_INPUT_CLASS} tabular-nums`}
          />
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5 flex-wrap mb-1">
            <span>Station Turnover Buffer (Min)</span>
            {deferred.has('autoBufferMinutes') && <ComingSoonBadge />}
          </label>
          <input
            type="number"
            min={0}
            max={120}
            disabled={loading || deferred.has('autoBufferMinutes')}
            value={draft.autoBufferMinutes}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                autoBufferMinutes: Math.max(0, Number(e.target.value) || 0),
              }))
            }
            className={`${SALON_GOV_INPUT_CLASS} tabular-nums disabled:opacity-55`}
          />
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5 flex-wrap mb-1">
            <span>Deposit Threshold (₹)</span>
            {deferred.has('highTicketDepositThreshold') && <ComingSoonBadge />}
          </label>
          <input
            type="number"
            min={0}
            disabled={loading || deferred.has('highTicketDepositThreshold')}
            value={draft.highTicketDepositThreshold}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                highTicketDepositThreshold: Math.max(0, Number(e.target.value) || 0),
              }))
            }
            className={`${SALON_GOV_INPUT_CLASS} tabular-nums disabled:opacity-55`}
          />
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5 flex-wrap mb-1">
            <span>Advance Deposit (%)</span>
            {deferred.has('highTicketDepositPct') && <ComingSoonBadge />}
          </label>
          <input
            type="number"
            min={0}
            max={100}
            disabled={loading || deferred.has('highTicketDepositPct')}
            value={draft.highTicketDepositPct}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                highTicketDepositPct: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
              }))
            }
            className={`${SALON_GOV_INPUT_CLASS} tabular-nums disabled:opacity-55`}
          />
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5 flex-wrap mb-1">
            <span>Cancellation Forfeit (Hours)</span>
            {deferred.has('cancellationForfeitHours') && <ComingSoonBadge />}
          </label>
          <input
            type="number"
            min={0}
            max={168}
            disabled={loading || deferred.has('cancellationForfeitHours')}
            value={draft.cancellationForfeitHours}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                cancellationForfeitHours: Math.max(0, Number(e.target.value) || 0),
              }))
            }
            className={`${SALON_GOV_INPUT_CLASS} tabular-nums disabled:opacity-55`}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className={SALON_GOV_SWITCH_ROW_CLASS}>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-white">
              Allow Multi-Service Self-Booking Cart
            </div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
              Let online clients bundle multiple treatments in a single slot request
            </div>
          </div>
          <TahoeSwitch
            checked={draft.allowMultiServiceCart}
            disabled={loading}
            onChange={(val) => setDraft((prev) => ({ ...prev, allowMultiServiceCart: val }))}
            label="Toggle multi-service booking cart"
          />
        </div>

        <div className={SALON_GOV_SWITCH_ROW_CLASS}>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-white">
              Require Consent Form for Chemical Services
            </div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
              Block chemical/keratin/color completion until signed intake waiver is on file
            </div>
          </div>
          <TahoeSwitch
            checked={draft.requireConsentForChemical}
            disabled={loading}
            onChange={(val) => setDraft((prev) => ({ ...prev, requireConsentForChemical: val }))}
            label="Toggle chemical consent requirement"
          />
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
