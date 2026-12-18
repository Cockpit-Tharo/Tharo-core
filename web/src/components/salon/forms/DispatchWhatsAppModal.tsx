'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Send,
  Check,
  Copy,
  Smartphone,
  ExternalLink,
  ClipboardCheck,
} from 'lucide-react';
import { SalonFormTemplate, SalonFormSubmission, SalonStaff } from '@/types/salon';
import { apiClient } from '@/lib/api';
import { SalonPagedForm, SalonPagedFormBlock } from '../shared/SalonPagedForm';
import { SalonSelect } from '../shared/SalonSelect';
import { SalonQrSvg } from '../shared/SalonQrSvg';

interface DispatchWhatsAppModalProps {
  template?: SalonFormTemplate | null;
  templates?: SalonFormTemplate[];
  onClose: () => void;
  onSuccess: (submission: SalonFormSubmission) => void;
  tenantId?: string;
  tenantName?: string;
  defaultClientName?: string;
  defaultClientPhone?: string;
}

export const DispatchWhatsAppModal: React.FC<DispatchWhatsAppModalProps> = ({
  template,
  templates = [],
  onClose,
  onSuccess,
  tenantId,
  tenantName,
  defaultClientName = '',
  defaultClientPhone = '+91 ',
}) => {
  const availableTemplates = useMemo(() => {
    if (templates.length > 0) return templates;
    return template ? [template] : [];
  }, [templates, template]);

  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    () => template?._id || templates[0]?._id || ''
  );

  const activeTemplate = useMemo(
    () =>
      availableTemplates.find((t) => t._id === selectedTemplateId) ||
      template ||
      availableTemplates[0] ||
      null,
    [availableTemplates, selectedTemplateId, template]
  );

  const [clientName, setClientName] = useState(defaultClientName);
  const [clientPhone, setClientPhone] = useState(defaultClientPhone || '+91 ');
  const [stylistName, setStylistName] = useState('Floor Stylist');
  const [stylists, setStylists] = useState<SalonStaff[]>([]);
  const [staffNote, setStaffNote] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [dispatchedResult, setDispatchedResult] = useState<{
    secureUrl: string;
    message: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    apiClient<{ staff: SalonStaff[] }>('/api/salon/staff')
      .then((res) => {
        if (res?.staff && res.staff.length > 0) {
          const active = res.staff.filter((s) => s.isActive !== false);
          setStylists(active);
          if (active[0]) {
            setStylistName(`${active[0].name}${active[0].chairNumber ? ` (${active[0].chairNumber})` : ''}`);
          }
        }
      })
      .catch(() => {});
  }, []);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTemplate) {
      setErrorMsg('Please select a consultation form template.');
      return;
    }
    const cleanName = clientName.trim();
    const cleanPhone = clientPhone.trim();
    const digits = cleanPhone.replace(/\D/g, '');
    const tenDigitCore = digits.startsWith('91') && digits.length >= 12 ? digits.slice(2) : digits;

    if (!cleanName || !cleanPhone || cleanPhone === '+91') {
      setErrorMsg('Client Name and WhatsApp Phone are required.');
      return;
    }
    if (tenDigitCore.length < 10) {
      setErrorMsg('Please enter a valid 10-digit WhatsApp phone number.');
      return;
    }

    setIsSending(true);
    setErrorMsg(null);

    try {
      const res = await apiClient<{
        success: boolean;
        message: string;
        secureUrl: string;
        submission: SalonFormSubmission;
      }>('/api/salon/forms/send-whatsapp', {
        method: 'POST',
        body: JSON.stringify({
          tenantId,
          templateId: activeTemplate._id,
          formTitle: activeTemplate.title,
          category: activeTemplate.category,
          clientName: cleanName,
          clientPhone: cleanPhone,
          stylistName: stylistName.trim(),
          notes: staffNote.trim() || undefined,
        }),
      });

      if (res && res.success) {
        setDispatchedResult({
          secureUrl: res.secureUrl,
          message: res.message,
        });
        if (res.submission) {
          onSuccess(res.submission);
        }
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create and send consultation form link.');
    } finally {
      setIsSending(false);
    }
  };

  const handleCopyLink = () => {
    if (dispatchedResult?.secureUrl) {
      navigator.clipboard.writeText(dispatchedResult.secureUrl).catch(() => {});
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 3000);
    }
  };

  return (
    <div className="flex flex-col flex-initial min-h-0 w-full max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-var(--keyboard-inset,0px)-1rem)] lg:max-h-full overflow-hidden overscroll-contain pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] [[data-inspector-mode=sheet]_&]:pl-0 [[data-inspector-mode=sheet]_&]:pr-0">
      {/* Header */}
      <div className="px-4 pt-3 pb-1.5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/80 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
              New Consultation Form
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
              Client fills details &amp; signs in landscape on phone
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close WhatsApp form dispatch"
          className="tahoe-touch-target relative w-9 h-9 lg:w-8 lg:h-8 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 flex items-center justify-center hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {dispatchedResult ? (
        <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
          <div className="px-4 py-1.5 space-y-2.5 flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
            <div className="px-3 py-2 rounded-xl bg-emerald-50/85 dark:bg-emerald-950/45 border border-emerald-200/80 dark:border-emerald-800/70 flex items-center gap-2.5">
              <div className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-emerald-900 dark:text-emerald-100 truncate">
                  Sent to {clientName}
                </div>
                <div className="text-[11px] text-emerald-700 dark:text-emerald-300 truncate tabular-nums">
                  {clientPhone} · {activeTemplate?.title}
                </div>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 flex flex-col items-center gap-2 text-center">
              <SalonQrSvg
                value={dispatchedResult.secureUrl}
                size={120}
                className="w-[120px] h-[120px] rounded-xl overflow-hidden block"
              />
              <span className="text-[10.5px] text-slate-500 dark:text-zinc-400 inline-flex items-center gap-1">
                <Smartphone className="w-3 h-3 shrink-0" />
                <span>Scan with phone camera to open &amp; sign</span>
              </span>

              <div className="w-full pt-2 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2 text-left">
                <span className="text-[11px] tabular-nums text-slate-600 dark:text-zinc-300 truncate select-all min-w-0">
                  {dispatchedResult.secureUrl}
                </span>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="shrink-0 text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedLink ? (
                    <Check className="w-3 h-3 text-emerald-600" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="shrink-0 px-4 pt-2 pb-3 sm:pb-4 lg:pb-3 flex items-center gap-2 bg-transparent">
            <a
              href={dispatchedResult.secureUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="tahoe-touch-target flex-1 min-h-[44px] lg:min-h-0 lg:h-9 px-3 rounded-xl border border-slate-200/85 dark:border-white/15 bg-white/85 hover:bg-white dark:bg-white/[0.06] dark:hover:bg-white/10 text-slate-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span>Open Link</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="tahoe-touch-target flex-1 min-h-[44px] lg:min-h-0 lg:h-9 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center justify-center transition cursor-pointer shadow-2xs"
            >
              Done
            </button>
          </div>
        </div>
      ) : (
        <SalonPagedForm
          resetKey={`new-form-${activeTemplate?._id || 'select'}`}
          onSubmit={handleSend}
          onCancel={onClose}
          submitLabel="Send Link to Phone"
          submittingLabel="Sending Link"
          isSubmitting={isSending}
          submitIcon={<Send className="w-3.5 h-3.5" />}
          submitButtonClassName="px-4 py-1.5 rounded-xl text-xs font-bold bg-teal-700 hover:bg-teal-800 text-white transition flex items-center gap-1.5 cursor-pointer shadow-2xs disabled:opacity-50"
          footerClassName="!bg-transparent !border-t-0"
          topBanner={
            errorMsg ? (
              <div className="px-3 py-2 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-medium shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                {errorMsg}
              </div>
            ) : undefined
          }
          blocks={[
            {
              id: 'nf-template',
              content: (
                <div className="space-y-1 min-w-0">
                  <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                    Consultation Template *
                  </label>
                  <SalonSelect
                    required
                    searchable
                    searchPlaceholder="Consultation Template — type name"
                    aria-label="Consultation Template"
                    value={activeTemplate?._id || ''}
                    onChange={(e) => {
                      setSelectedTemplateId(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    className="w-full min-w-0 min-h-[44px] md:min-h-[34px] px-3 py-1.5 text-base md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white font-semibold cursor-pointer"
                  >
                    {availableTemplates.map((tpl) => (
                      <option key={tpl._id} value={tpl._id}>
                        {tpl.title} · {tpl.category} ({tpl.fields?.length || 0} Qs)
                      </option>
                    ))}
                  </SalonSelect>
                  {activeTemplate && (
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2 px-0.5 tabular-nums">
                      <span>{activeTemplate.fields?.length || 0} questions answered on phone</span>
                      <span>~{activeTemplate.estimatedMinutes || 3} mins</span>
                    </div>
                  )}
                </div>
              ),
            },
            {
              id: 'nf-client-identity',
              content: (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                  <div className="space-y-1 min-w-0">
                    <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                      Client Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      data-field-label="Client Full Name"
                      value={clientName}
                      onChange={(e) => {
                        setClientName(e.target.value);
                        if (errorMsg) setErrorMsg(null);
                      }}
                      placeholder="e.g. Meenakshi Sundaram"
                      className="w-full min-w-0 min-h-[44px] md:min-h-[34px] px-3 py-1.5 text-base md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400"
                    />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                      WhatsApp Phone *
                    </label>
                    <input
                      type="tel"
                      required
                      data-field-label="WhatsApp Phone"
                      data-salon-phone="true"
                      value={clientPhone}
                      onChange={(e) => {
                        setClientPhone(e.target.value);
                        if (errorMsg) setErrorMsg(null);
                      }}
                      placeholder="+91 98201 11223"
                      className="w-full min-w-0 min-h-[44px] md:min-h-[34px] px-3 py-1.5 text-base md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400 tabular-nums"
                    />
                  </div>
                </div>
              ),
            },
            {
              id: 'nf-stylist',
              content: (
                <div className="space-y-1 min-w-0">
                  <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                    Attending Stylist / Station
                  </label>
                  <SalonSelect
                    searchable
                    searchPlaceholder="Floor Stylist — type name"
                    aria-label="Attending Stylist / Station"
                    value={stylistName}
                    onChange={(e) => setStylistName(e.target.value)}
                    className="w-full min-w-0 min-h-[44px] md:min-h-[34px] px-3 py-1.5 text-base md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400 cursor-pointer"
                  >
                    <option value="Floor Stylist">Floor Stylist</option>
                    {stylists.map((st) => (
                      <option
                        key={st._id}
                        value={`${st.name}${st.chairNumber ? ` (${st.chairNumber})` : ''}`}
                      >
                        {st.name}
                        {st.chairNumber ? ` · ${st.chairNumber}` : ''}
                      </option>
                    ))}
                  </SalonSelect>
                </div>
              ),
            },
            {
              id: 'nf-note',
              content: (
                <div className="space-y-1 min-w-0">
                  <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                    Staff Note (Optional)
                  </label>
                  <input
                    type="text"
                    data-field-label="Staff Note"
                    value={staffNote}
                    onChange={(e) => setStaffNote(e.target.value)}
                    placeholder={`Sent via ${tenantName || 'Salon'} desk`}
                    className="w-full min-w-0 min-h-[44px] md:min-h-[34px] px-3 py-1.5 text-base md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400"
                  />
                </div>
              ),
            },
          ] satisfies SalonPagedFormBlock[]}
        />
      )}
    </div>
  );
};
