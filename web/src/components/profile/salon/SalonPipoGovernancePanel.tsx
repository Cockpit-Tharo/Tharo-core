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

export const SalonPipoGovernancePanel: React.FC<SalonPolicyPanelProps> = ({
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
  const allControlsDeferred =
    deferred.has('pipoConfirmLockHighRisk') && deferred.has('pipoTonePreset');
  const baseDraft = useMemo(
    () => ({
      pipoConfirmLockHighRisk: policy.pipoConfirmLockHighRisk,
      pipoTonePreset: policy.pipoTonePreset,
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
          pipoConfirmLockHighRisk: draft.pipoConfirmLockHighRisk,
          pipoTonePreset: draft.pipoTonePreset,
        },
        'Pipo AI safety & tone governance saved'
      );
      if (ok) {
        resetDraft();
        showToast('Pipo governance rules saved', 'success');
      } else {
        showToast('Could not save Pipo governance rules', 'error');
      }
    } finally {
      setLocalSaving(false);
    }
  };

  return (
    <div data-settings-anchor="salon-pipo-governance" className={SALON_GOV_CARD_CLASS}>
      {toastElement}
      <div>
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#0f766e] dark:text-teal-400 shrink-0" />
          <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
            Pipo Action Confirmation Lock &amp; Salon Voice Preset
          </h4>
        </div>
        <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
          Guard high-impact mutations (broadcasts, refunds, payroll, inventory) with explicit confirm prompts
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5 flex-wrap mb-1">
            <span>Salon Copilot Tone Preset</span>
            {deferred.has('pipoTonePreset') && <ComingSoonBadge />}
          </label>
          <SalonSelect
            aria-label="Salon Copilot Tone Preset"
            disabled={loading || deferred.has('pipoTonePreset')}
            value={draft.pipoTonePreset}
            onValueChange={(val) =>
              setDraft((prev) => ({
                ...prev,
                pipoTonePreset: val as SalonPolicy['pipoTonePreset'],
              }))
            }
            className={`${SALON_GOV_INPUT_CLASS} disabled:opacity-55`}
          >
            <option value="warm_luxury">Warm Luxury Hospitality</option>
            <option value="concise_desk">Concise Front-Desk Summary</option>
            <option value="formal_clinical">Formal Clinical &amp; Aesthetic</option>
          </SalonSelect>
        </div>

        <div className={SALON_GOV_SWITCH_ROW_CLASS}>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
              <span>Require Confirm for High-Risk Actions</span>
              {deferred.has('pipoConfirmLockHighRisk') && <ComingSoonBadge />}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
              Pause &amp; preview before executing destructive or financial DAG steps
            </div>
          </div>
          <TahoeSwitch
            checked={draft.pipoConfirmLockHighRisk}
            disabled={loading || deferred.has('pipoConfirmLockHighRisk')}
            onChange={(val) => setDraft((prev) => ({ ...prev, pipoConfirmLockHighRisk: val }))}
            label="Toggle high-risk confirmation lock"
          />
        </div>
      </div>

      <SalonSaveButton
        saving={saving || localSaving}
        disabled={loading || allControlsDeferred}
        onClick={() => void handleSave()}
      />
    </div>
  );
};
