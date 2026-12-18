'use client';

import React, { useMemo, useState } from 'react';
import { BellOff, FileText } from 'lucide-react';
import { SalonPolicy } from '@/types/salon';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonTimePicker } from '@/components/salon/shared/SalonTimePicker';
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

const TEMPLATE_EVENT_LABELS: Array<{
  key: keyof SalonPolicy['notificationTemplateMap'];
  label: string;
  placeholder: string;
}> = [
  { key: 'bookingConfirm', label: 'Booking Confirmation', placeholder: 'salon_booking_confirmation' },
  { key: 'reminder24h', label: '24h Appointment Reminder', placeholder: 'salon_reminder_24h' },
  { key: 'reminder2h', label: '2h Slot Reminder', placeholder: 'salon_appointment_reminder_2h' },
  { key: 'receipt', label: 'Checkout Tax Receipt', placeholder: 'salon_invoice_receipt' },
  { key: 'birthday', label: 'Birthday Greet & Offer', placeholder: 'salon_birthday_wish' },
  { key: 'rebooking', label: 'Win-Back / Rebooking Nudge', placeholder: 'salon_rebooking_nudge' },
  { key: 'waitlistSlot', label: 'Waitlist Slot Opening', placeholder: 'salon_waitlist_slot_open' },
  { key: 'paymentRecovery', label: 'Pending Dues Recovery', placeholder: 'salon_payment_recovery' },
];

export const SalonUpperBarQuietHoursPanel: React.FC<SalonPolicyPanelProps> = ({
  policy,
  loading = false,
  saving = false,
  onSavePolicyPatch,
}) => {
  const baseDraft = useMemo(
    () => ({
      quiet: policy.whatsappQuietHours,
      templateMap: policy.notificationTemplateMap,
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
          whatsappQuietHours: {
            enabled: draft.quiet.enabled,
            start: draft.quiet.start,
            end: draft.quiet.end,
            timezone: draft.quiet.timezone || 'Asia/Kolkata',
          },
          notificationTemplateMap: draft.templateMap,
        },
        'WhatsApp quiet hours & template mapping saved'
      );
      if (ok) {
        resetDraft();
        showToast('Quiet hours & template map saved', 'success');
      } else {
        showToast('Could not save Upper Bar rules', 'error');
      }
    } finally {
      setLocalSaving(false);
    }
  };

  return (
    <div data-settings-anchor="salon-whatsapp-quiet-hours" className={SALON_GOV_CARD_CLASS}>
      {toastElement}
      <div>
        <div className="flex items-center gap-2">
          <BellOff className="w-4 h-4 text-[#0f766e] dark:text-teal-400 shrink-0" />
          <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
            WhatsApp Quiet Hours &amp; Notification Template Map
          </h4>
        </div>
        <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
          Suppress overnight automated dispatches and route lifecycle events to approved Meta template slugs
        </p>
      </div>

      <div className={SALON_GOV_SWITCH_ROW_CLASS}>
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-900 dark:text-white">
            Enforce WhatsApp Quiet Hours Window
          </div>
          <div className="text-[11px] text-slate-500 dark:text-zinc-400">
            Hold non-urgent automated reminders &amp; nudges until morning opening window
          </div>
        </div>
        <TahoeSwitch
          checked={draft.quiet.enabled}
          disabled={loading}
          onChange={(val) =>
            setDraft((prev) => ({ ...prev, quiet: { ...prev.quiet, enabled: val } }))
          }
          label="Toggle WhatsApp quiet hours"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
            Quiet Window Starts
          </label>
          <SalonTimePicker
            aria-label="Quiet Window Starts"
            disabled={loading || !draft.quiet.enabled}
            value={draft.quiet.start}
            onValueChange={(val) =>
              setDraft((prev) => ({ ...prev, quiet: { ...prev.quiet, start: val } }))
            }
            className={SALON_GOV_INPUT_CLASS}
          />
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
            Quiet Window Ends
          </label>
          <SalonTimePicker
            aria-label="Quiet Window Ends"
            disabled={loading || !draft.quiet.enabled}
            value={draft.quiet.end}
            onValueChange={(val) =>
              setDraft((prev) => ({ ...prev, quiet: { ...prev.quiet, end: val } }))
            }
            className={SALON_GOV_INPUT_CLASS}
          />
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
            Quiet Hours Timezone
          </label>
          <SalonSelect
            aria-label="Quiet Hours Timezone"
            disabled={loading || !draft.quiet.enabled}
            value={draft.quiet.timezone || 'Asia/Kolkata'}
            onValueChange={(val) =>
              setDraft((prev) => ({ ...prev, quiet: { ...prev.quiet, timezone: val } }))
            }
            className={SALON_GOV_INPUT_CLASS}
          >
            <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
            <option value="Asia/Dubai">Asia/Dubai (GST)</option>
            <option value="Asia/Singapore">Asia/Singapore (SGT)</option>
            <option value="Europe/London">Europe/London (GMT/BST)</option>
            <option value="America/New_York">America/New_York (EST/EDT)</option>
          </SalonSelect>
        </div>
      </div>

      <div className="pt-1 space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-zinc-200">
          <FileText className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
          <span>Meta Approved Template Name Mapping</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {TEMPLATE_EVENT_LABELS.map((item) => (
            <div key={item.key}>
              <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
                {item.label}
              </label>
              <input
                type="text"
                disabled={loading}
                value={draft.templateMap[item.key] || ''}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    templateMap: {
                      ...prev.templateMap,
                      [item.key]: e.target.value,
                    },
                  }))
                }
                placeholder={item.placeholder}
                className={SALON_GOV_INPUT_CLASS}
              />
            </div>
          ))}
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
