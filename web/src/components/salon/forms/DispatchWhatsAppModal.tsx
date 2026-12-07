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
    if (!clientName.trim() || !clientPhone.trim()) {
      setErrorMsg('Client Name and WhatsApp Phone are required.');
      return;
    }
    const digits = clientPhone.replace(/\D/g, '');
    if (digits.length < 10) {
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
          clientName: clientName.trim(),
          clientPhone: clientPhone.trim(),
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
      <div className="px-4 py-3.5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/80 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
              New Consultation Form
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
              Client fills details &amp; signs in landscape on their phone
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close WhatsApp form dispatch"
          className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {dispatchedResult ? (
        <div className="p-4 space-y-3.5 overflow-y-auto overscroll-contain scrollbar-none flex-1 min-h-0">
          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800 text-center space-y-1.5">
            <div className="w-9 h-9 rounded-full bg-emerald-600 text-white flex items-center justify-center mx-auto shadow-xs">
              <Check className="w-4 h-4" />
            </div>
            <h4 className="text-xs font-bold text-emerald-900 dark:text-emerald-100">
              Signing Link Sent to {clientName}
            </h4>
            <p className="text-[11px] text-emerald-700 dark:text-emerald-300 leading-relaxed">
              Sent to <strong className="tabular-nums">{clientPhone}</strong> via WhatsApp. Client will review {activeTemplate?.title} and sign horizontally.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 flex flex-col items-center gap-2.5">
            <div className="p-2 bg-white rounded-xl border border-slate-200 shadow-2xs max-w-full flex items-center justify-center">
              <SalonQrSvg value={dispatchedResult.secureUrl} size={136} className="w-[min(136px,45vw)] h-auto aspect-square" />
            </div>
            <span className="text-[10.5px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Smartphone className="w-3 h-3 shrink-0" />
              <span>Or let client scan directly with phone camera</span>
            </span>
          </div>

          <div className="p-3 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-500 flex items-center justify-between gap-2">
              <span>Phone Signing Link</span>
              <button
                type="button"
                onClick={handleCopyLink}
                className="tahoe-touch-target relative text-xs text-teal-700 dark:text-teal-400 hover:underline font-bold flex items-center gap-1 cursor-pointer shrink-0"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
              </button>
            </div>
            <div className="text-[11px] tabular-nums text-slate-700 dark:text-slate-200 break-all select-all">
              {dispatchedResult.secureUrl}
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <a
              href={dispatchedResult.secureUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="tahoe-touch-target relative min-h-[40px] sm:min-h-0 flex-1 min-w-[110px] py-2 px-3 rounded-xl text-xs font-semibold border border-slate-200/85 dark:border-white/10 bg-white/82 hover:bg-white dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 transition inline-flex items-center justify-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Link</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="tahoe-touch-target relative min-h-[40px] sm:min-h-0 flex-1 min-w-[110px] py-2 px-3 rounded-xl text-xs font-bold bg-[#008069] hover:bg-[#00725c] text-white transition cursor-pointer shadow-2xs"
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
          submitButtonClassName="px-4 py-1.5 rounded-xl text-xs font-bold bg-[#008069] hover:bg-[#00725c] text-white transition flex items-center gap-1.5 cursor-pointer shadow-2xs disabled:opacity-50"
          footerClassName="!bg-transparent !border-t-0"
          topBanner={
            errorMsg ? (
              <div className="p-3 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-medium shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                {errorMsg}
              </div>
            ) : undefined
          }
          blocks={[
            {
              id: 'nf-template',
              pageGroup: 0,
              content: (
                <div className="space-y-1.5 min-w-0">
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    Consultation Template *
                  </label>
                  <SalonSelect
                    required
                    value={activeTemplate?._id || ''}
                    onChange={(e) => setSelectedTemplateId(e.target.value)}
                    className="w-full min-w-0 px-3 py-2 text-base sm:text-xs rounded-xl bg-white/85 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white font-semibold cursor-pointer"
                  >
                    {availableTemplates.map((tpl) => (
                      <option key={tpl._id} value={tpl._id}>
                        {tpl.title} · {tpl.category} ({tpl.fields?.length || 0} Qs)
                      </option>
                    ))}
                  </SalonSelect>
                  {activeTemplate && (
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2 px-0.5 tabular-nums">
                      <span>{activeTemplate.fields?.length || 0} questions answered by client on phone</span>
                      <span>~{activeTemplate.estimatedMinutes || 3} mins</span>
                    </div>
                  )}
                </div>
              ),
            },
            {
              id: 'nf-client-identity',
              pageGroup: 0,
              content: (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1 min-w-0">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Client Full Name *
                    </label>
                    <input
                      type="text"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="e.g. Meenakshi Sundaram"
                      required
                      className="w-full min-w-0 px-3 py-2 text-base sm:text-xs rounded-xl bg-white/85 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                    />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      WhatsApp Phone *
                    </label>
                    <input
                      type="tel"
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                      placeholder="+91 98201 11223"
                      required
                      data-salon-phone="true"
                      className="w-full min-w-0 px-3 py-2 text-base sm:text-xs rounded-xl bg-white/85 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 tabular-nums"
                    />
                  </div>
                </div>
              ),
            },
            {
              id: 'nf-stylist',
              pageGroup: 0,
              content: (
                <div className="space-y-1 min-w-0">
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    Attending Stylist / Station
                  </label>
                  <SalonSelect
                    value={stylistName}
                    onChange={(e) => setStylistName(e.target.value)}
                    className="w-full min-w-0 px-3 py-2 text-base sm:text-xs rounded-xl bg-white/85 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 cursor-pointer"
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
              pageGroup: 0,
              content: (
                <div className="space-y-1 min-w-0">
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    Staff Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={staffNote}
                    onChange={(e) => setStaffNote(e.target.value)}
                    placeholder={`Sent via ${tenantName || 'Salon'} desk`}
                    className="w-full min-w-0 px-3 py-2 text-base sm:text-xs rounded-xl bg-white/85 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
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
