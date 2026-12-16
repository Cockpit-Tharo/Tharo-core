'use client';

import React, { useState, useCallback, useMemo } from 'react';
import { Save } from 'lucide-react';
import { SalonPolicy } from '@/types/salon';
import { SalonNoticeToast } from '@/components/salon/shared/SalonConfirmPopover';

export function useSyncedDraft<T extends Record<string, unknown>>(base: T) {
  const [overrides, setOverrides] = useState<Partial<T>>({});

  const draft = useMemo<T>(() => ({ ...base, ...overrides }), [base, overrides]);

  const setDraft = useCallback(
    (updater: Partial<T> | ((prev: T) => Partial<T>)) => {
      setOverrides((prev) => {
        const current = { ...base, ...prev };
        const patch = typeof updater === 'function' ? updater(current) : updater;
        return { ...prev, ...patch };
      });
    },
    [base]
  );

  const resetDraft = useCallback(() => setOverrides({}), []);

  return [draft, setDraft, resetDraft] as const;
}

export const SALON_GOV_CARD_CLASS =
  'p-4 sm:p-5 rounded-2xl bg-white/95 dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4';

export const SALON_GOV_INPUT_CLASS =
  'w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-xl border border-slate-200/85 dark:border-white/[0.10] bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.10] text-base sm:text-sm text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-slate-400';

export const SALON_GOV_SWITCH_ROW_CLASS =
  'p-3 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between gap-3';

export const DEFAULT_UNIMPLEMENTED_SALON_POLICY_KEYS = [
  'tipPromptEnabled',
  'tipPresets',
  'tipPoolingMode',
  'autoBufferMinutes',
  'highTicketDepositThreshold',
  'highTicketDepositPct',
  'cancellationForfeitHours',
  'pointsExpiryDays',
  'backbarAutoDeductOn',
  'autoDraftPoOnLowStock',
  'pipoConfirmLockHighRisk',
  'pipoTonePreset',
  'customBookingDomain',
  'brandAccentHex',
  'sharedDeskIdleLockHours',
  'cashRegisterIpAllowlist',
  'maskCustomerPhoneForNonAdmin',
] as const;

export const ComingSoonBadge: React.FC = () => (
  <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.07] border border-slate-200/80 dark:border-white/10 text-[10px] font-semibold text-slate-500 dark:text-zinc-400 leading-none shrink-0">
    Coming Soon
  </span>
);

export interface SalonPolicyPanelProps {
  policy: SalonPolicy;
  unimplementedKeys?: readonly string[];
  loading?: boolean;
  saving?: boolean;
  onSavePolicyPatch: (patch: Partial<SalonPolicy>, successMsg: string) => Promise<boolean>;
}

export function usePanelToast() {
  const [notice, setNotice] = useState<{
    id: string;
    message: string;
    tone: 'info' | 'success' | 'error';
  } | null>(null);

  const showToast = useCallback(
    (message: string, tone: 'info' | 'success' | 'error' = 'success') => {
      setNotice({
        id: `salon-settings-toast-${Date.now()}`,
        message,
        tone,
      });
    },
    []
  );

  const dismissToast = useCallback(() => setNotice(null), []);

  const toastElement = <SalonNoticeToast notice={notice} onDismiss={dismissToast} />;

  return { notice, showToast, dismissToast, toastElement };
}

export const SalonSaveButton: React.FC<{
  saving?: boolean;
  disabled?: boolean;
  label?: string;
  onClick?: () => void;
  type?: 'button' | 'submit';
}> = ({ saving = false, disabled = false, label = 'Save Changes', onClick, type = 'button' }) => (
  <div className="flex justify-end pt-1">
    <button
      type={type}
      disabled={saving || disabled}
      onClick={onClick}
      className="tahoe-touch-target min-h-[44px] sm:min-h-[34px] px-4 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
    >
      <Save className="w-3.5 h-3.5 shrink-0" />
      <span>{saving ? 'Saving' : label}</span>
    </button>
  </div>
);
