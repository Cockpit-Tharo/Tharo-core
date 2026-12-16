'use client';

import React, { useMemo, useState } from 'react';
import { Palette } from 'lucide-react';
import {
  SALON_GOV_CARD_CLASS,
  SALON_GOV_INPUT_CLASS,
  SalonPolicyPanelProps,
  SalonSaveButton,
  usePanelToast,
  useSyncedDraft,
} from './salonSettingsShared';

const ACCENT_PRESETS = ['#25D366', '#0f766e', '#0ea5e9', '#8b5cf6', '#d97706', '#e11d48'];

export const SalonWhiteLabelSecurityPanel: React.FC<SalonPolicyPanelProps> = ({
  policy,
  loading = false,
  saving = false,
  onSavePolicyPatch,
}) => {
  const baseDraft = useMemo(
    () => ({
      customBookingDomain: policy.customBookingDomain,
      brandAccentHex: policy.brandAccentHex || '#25D366',
      sharedDeskIdleLockHours: policy.sharedDeskIdleLockHours,
      registerIpsText: (policy.cashRegisterIpAllowlist || []).join('\n'),
    }),
    [policy]
  );
  const [draft, setDraft, resetDraft] = useSyncedDraft(baseDraft);
  const [localSaving, setLocalSaving] = useState(false);
  const { showToast, toastElement } = usePanelToast();

  const handleSave = async () => {
    const cleanHex = /^#[0-9a-fA-F]{3,8}$/.test(draft.brandAccentHex.trim())
      ? draft.brandAccentHex.trim()
      : '#25D366';

    const allowlist = draft.registerIpsText
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    setLocalSaving(true);
    try {
      const ok = await onSavePolicyPatch(
        {
          customBookingDomain: draft.customBookingDomain.trim().toLowerCase(),
          brandAccentHex: cleanHex,
          sharedDeskIdleLockHours: Math.max(0.25, Math.min(72, Number(draft.sharedDeskIdleLockHours) || 8)),
          cashRegisterIpAllowlist: allowlist,
        },
        'White-label & desk security rules saved'
      );
      if (ok) {
        resetDraft();
        showToast('White-label & desk rules saved', 'success');
      } else {
        showToast('Could not save white-label settings', 'error');
      }
    } finally {
      setLocalSaving(false);
    }
  };

  return (
    <div data-settings-anchor="salon-whitelabel-security" className={SALON_GOV_CARD_CLASS}>
      {toastElement}
      <div>
        <div className="flex items-center gap-2">
          <Palette className="w-4 h-4 text-[#0f766e] dark:text-teal-400 shrink-0" />
          <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
            White-Label Booking Domain, Brand Accent &amp; Cash Register Lock
          </h4>
        </div>
        <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
          Configure custom online booking hostnames, public client portal accent color, and shared terminal idle timers
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
            Custom Booking Domain
          </label>
          <input
            type="text"
            disabled={loading}
            value={draft.customBookingDomain}
            onChange={(e) => setDraft((prev) => ({ ...prev, customBookingDomain: e.target.value }))}
            placeholder="book.yoursalon.in"
            className={SALON_GOV_INPUT_CLASS}
          />
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
            Shared Front-Desk Idle Lock (Hours)
          </label>
          <input
            type="number"
            min={0.25}
            max={72}
            step="0.25"
            disabled={loading}
            value={draft.sharedDeskIdleLockHours}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                sharedDeskIdleLockHours: Math.max(0.25, Math.min(72, Number(e.target.value) || 0.25)),
              }))
            }
            className={`${SALON_GOV_INPUT_CLASS} tabular-nums`}
          />
        </div>
      </div>

      <div className="space-y-2">
        <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block">
          Public Portal Brand Accent Color
        </label>
        <div className="flex flex-wrap items-center gap-2">
          {ACCENT_PRESETS.map((hex) => {
            const selected = draft.brandAccentHex.toLowerCase() === hex.toLowerCase();
            return (
              <button
                key={hex}
                type="button"
                disabled={loading}
                onClick={() => setDraft((prev) => ({ ...prev, brandAccentHex: hex }))}
                aria-label={`Select accent color ${hex}`}
                className={`w-7 h-7 rounded-xl border transition cursor-pointer ${
                  selected
                    ? 'ring-2 ring-slate-900 dark:ring-white border-white scale-105'
                    : 'border-slate-200 dark:border-white/15 opacity-85 hover:opacity-100'
                }`}
                style={{ backgroundColor: hex }}
              />
            );
          })}
          <input
            type="text"
            disabled={loading}
            value={draft.brandAccentHex}
            onChange={(e) => setDraft((prev) => ({ ...prev, brandAccentHex: e.target.value }))}
            placeholder="#25D366"
            aria-label="Brand accent hex code"
            className={`${SALON_GOV_INPUT_CLASS} !w-32 font-mono uppercase`}
          />
        </div>
      </div>

      <div>
        <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
          Cash Register Allowed IPs (One per line, leave empty for unrestricted)
        </label>
        <textarea
          rows={2}
          disabled={loading}
          value={draft.registerIpsText}
          onChange={(e) => setDraft((prev) => ({ ...prev, registerIpsText: e.target.value }))}
          placeholder="203.0.113.10&#10;198.51.100.24"
          className={`${SALON_GOV_INPUT_CLASS} font-mono`}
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
