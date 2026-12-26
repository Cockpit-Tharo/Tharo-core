'use client';

import React, { useEffect, useState } from 'react';
import { Braces } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { TahoeAnchoredPopover } from '@/components/shared/TahoeAnchoredPopover';

interface VariablePickerPopoverProps {
  tenantId?: string;
  activeVertical?: string | null;
  onInsert: (token: string) => void;
}

const SALON_BOOKING_VARIABLES: { group: string; items: Array<{ label: string; token: string }> } = {
  group: 'Salon & Booking',
  items: [
    { label: 'Salon & Location', token: '{{salonLocation}}' },
    { label: 'Salon Name', token: '{{salonName}}' },
    { label: 'Branch Name', token: '{{branchName}}' },
    { label: 'Service & Stylist', token: '{{serviceWithStylist}}' },
    { label: 'Service Name', token: '{{serviceName}}' },
    { label: 'Stylist Name', token: '{{stylistName}}' },
    { label: 'Appointment Date & Time', token: '{{appointmentDateTime}}' },
    { label: 'Appointment Time', token: '{{appointmentTime}}' },
    { label: 'Follow-Up Service & Stylist', token: '{{followUpServiceWithStylist}}' },
    { label: 'Follow-Up Date & Time', token: '{{followUpDateTime}}' },
    { label: 'Google Review Link', token: '{{reviewUrl}}' },
    { label: 'Booking Portal Link', token: '{{bookingUrl}}' },
    { label: 'Invoice Amount', token: '{{amount}}' },
    { label: 'Invoice Number', token: '{{invoiceNumber}}' },
  ],
};

const BUILTIN_VARIABLES: Array<{ group: string; items: Array<{ label: string; token: string }> }> = [
  {
    group: 'Contact',
    items: [
      { label: 'Full Name', token: '{{name}}' },
      { label: 'First Name', token: '{{first_name}}' },
      { label: 'Phone', token: '{{phone}}' },
      { label: 'Email', token: '{{email}}' },
    ],
  },
  {
    group: 'Trigger & Outputs',
    items: [
      { label: 'Incoming Text', token: '{{incomingText}}' },
      { label: 'Webhook Response', token: '{{vars.webhook}}' },
      { label: 'Payment Link', token: '{{vars.paymentLink}}' },
      { label: 'Formatted Date', token: '{{vars.formattedDate}}' },
      { label: 'Formatted Phone', token: '{{vars.formattedPhone}}' },
      { label: 'Google Sheet Result', token: '{{vars.sheetResult}}' },
    ],
  },
];

export const VariablePickerPopover: React.FC<VariablePickerPopoverProps> = ({
  tenantId,
  activeVertical,
  onInsert,
}) => {
  const [open, setOpen] = useState(false);
  const [btnEl, setBtnEl] = useState<HTMLButtonElement | null>(null);
  const [customAttrs, setCustomAttrs] = useState<Array<{ key: string; label: string }>>([]);
  const variableGroups =
    activeVertical === 'salon'
      ? [BUILTIN_VARIABLES[0], SALON_BOOKING_VARIABLES, BUILTIN_VARIABLES[1]]
      : BUILTIN_VARIABLES;

  useEffect(() => {
    if (!open || !tenantId) return;
    apiClient<{ attributes?: Array<{ key: string; label: string }> }>(
      `/api/customers/attributes?tenantId=${tenantId}`
    )
      .then((res) => setCustomAttrs(Array.isArray(res?.attributes) ? res.attributes : []))
      .catch(() => setCustomAttrs([]));
  }, [open, tenantId]);

  return (
    <>
      <button
        ref={setBtnEl}
        type="button"
        onClick={() => setOpen((p) => !p)}
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-900/[0.06] dark:bg-white/[0.08] hover:bg-slate-900/[0.12] dark:hover:bg-white/[0.14] text-[10.5px] font-semibold text-slate-700 dark:text-zinc-200 transition cursor-pointer"
        title="Insert dynamic variable"
      >
        <Braces className="w-3 h-3 text-[#008069] dark:text-emerald-400" />
        <span>{`{{ }} Variable`}</span>
      </button>

      <TahoeAnchoredPopover
        open={open}
        anchorEl={btnEl}
        onClose={() => setOpen(false)}
        width={256}
        maxHeight={288}
        ariaLabel="Insert dynamic workflow variable"
      >
        <div className="p-2 max-h-72 overflow-y-auto scrollbar-none space-y-2">
        {variableGroups.map((grp) => (
          <div key={grp.group} className="space-y-1">
            <div className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              {grp.group}
            </div>
            <div className="space-y-0.5">
              {grp.items.map((item) => (
                <button
                  key={item.token}
                  type="button"
                  onClick={() => {
                    onInsert(item.token);
                    setOpen(false);
                  }}
                  className="w-full px-2 py-1 rounded-lg hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] flex items-center justify-between gap-2 text-left text-[11.5px] cursor-pointer"
                >
                  <span className="font-medium text-slate-800 dark:text-zinc-100">{item.label}</span>
                  <span className="font-mono text-[10px] text-[#008069] dark:text-emerald-400">{item.token}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
        {customAttrs.length > 0 && (
          <div className="space-y-1 pt-1 border-t border-slate-200/60 dark:border-white/10">
            <div className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              Custom Attributes
            </div>
            {customAttrs.map((a) => (
              <button
                key={a.key}
                type="button"
                onClick={() => {
                  onInsert(`{{customFields.${a.key}}}`);
                  setOpen(false);
                }}
                className="w-full px-2 py-1 rounded-lg hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] flex items-center justify-between gap-2 text-left text-[11.5px] cursor-pointer"
              >
                <span className="font-medium text-slate-800 dark:text-zinc-100">{a.label}</span>
                <span className="font-mono text-[10px] text-[#008069] dark:text-emerald-400">
                  {`{{customFields.${a.key}}}`}
                </span>
              </button>
            ))}
          </div>
        )}
        </div>
      </TahoeAnchoredPopover>
    </>
  );
};
