'use client';

import React, { useState, useEffect } from 'react';
import { SalonSelect } from '../shared/SalonSelect';
import { SalonDatePicker } from '../shared/SalonDatePicker';
import {
  X,
  FileCheck2,
  AlertTriangle,
  User,
  Check,
  ShieldCheck,
  Send,
  Loader2,
} from 'lucide-react';
import { SalonFormTemplate, SalonFormSubmission, SalonStaff } from '@/types/salon';
import { apiClient } from '@/lib/api';
import { SalonPagedForm, SalonPagedFormBlock } from '../shared/SalonPagedForm';
import {
  isPhoneOrTabletDevice,
  SalonLandscapeSignaturePad,
} from './SalonLandscapeSignaturePad';

interface FillFormModalProps {
  template: SalonFormTemplate;
  onClose: () => void;
  onSuccess: (submission: SalonFormSubmission) => void;
  tenantId?: string;
  defaultClientName?: string;
  defaultClientPhone?: string;
}

export const FillFormModal: React.FC<FillFormModalProps> = ({
  template,
  onClose,
  onSuccess,
  tenantId,
  defaultClientName = '',
  defaultClientPhone = '+91 ',
}) => {
  const [clientName, setClientName] = useState(defaultClientName);
  const [clientPhone, setClientPhone] = useState(defaultClientPhone || '+91 ');
  const [clientEmail, setClientEmail] = useState('');
  const [stylists, setStylists] = useState<SalonStaff[]>([]);
  const [stylistName, setStylistName] = useState('Floor Stylist');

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

  const [patchTestDate, setPatchTestDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = useState('');
  const [answers, setAnswers] = useState<Record<string, string | boolean>>(() => {
    const initAnswers: Record<string, string | boolean> = {};
    template.fields.forEach((f) => {
      if (f.type === 'boolean') initAnswers[f.id] = false;
      else if (f.type === 'checkbox') initAnswers[f.id] = false;
      else if ((f.type === 'select' || f.type === 'radio') && f.options?.length) initAnswers[f.id] = f.options[0];
      else initAnswers[f.id] = '';
    });
    return initAnswers;
  });
  const [signatureDataUrl, setSignatureDataUrl] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSendingToPhone, setIsSendingToPhone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const hasSignature = Boolean(signatureDataUrl && signatureDataUrl.startsWith('data:image/'));

  const handleSendLinkToPhone = async () => {
    if (!clientName.trim() || !clientPhone.trim()) {
      setErrorMsg('Enter Client Name and WhatsApp Phone on Page 1 first.');
      return;
    }
    const digits = clientPhone.replace(/\D/g, '');
    if (digits.length < 10) {
      setErrorMsg('Please enter a valid 10-digit WhatsApp phone number.');
      return;
    }

    setIsSendingToPhone(true);
    setErrorMsg(null);
    try {
      const res = await apiClient<{
        success: boolean;
        submission?: SalonFormSubmission;
      }>('/api/salon/forms/send-whatsapp', {
        method: 'POST',
        body: JSON.stringify({
          tenantId,
          templateId: template._id,
          formTitle: template.title,
          category: template.category,
          clientName: clientName.trim(),
          clientPhone: clientPhone.trim(),
          stylistName: stylistName.trim(),
        }),
      });
      if (res?.success && res.submission) {
        onSuccess(res.submission);
        onClose();
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to send signing link to client phone.');
    } finally {
      setIsSendingToPhone(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim() || !clientPhone.trim()) {
      setErrorMsg('Client Name and Phone are required.');
      return;
    }

    const digits = clientPhone.replace(/\D/g, '');
    if (digits.length < 10) {
      setErrorMsg('Please enter a valid 10-digit WhatsApp phone number.');
      return;
    }

    for (const f of template.fields) {
      if (!f.required) continue;
      const val = answers[f.id];
      if (f.type === 'boolean' && typeof val !== 'boolean') {
        setErrorMsg(`Please answer required field: ${f.label}`);
        return;
      }
      if (f.type !== 'boolean' && (val === undefined || val === '' || val === false)) {
        setErrorMsg(`Please complete required field: ${f.label}`);
        return;
      }
    }

    if (!hasSignature) {
      setErrorMsg('Please tap the horizontal signature pad to capture client signature.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await apiClient<{ success: boolean; submission: SalonFormSubmission }>(
        '/api/salon/forms/submit',
        {
          method: 'POST',
          body: JSON.stringify({
            tenantId,
            templateId: template._id,
            formTitle: template.title,
            category: template.category,
            clientName: clientName.trim(),
            clientPhone: clientPhone.trim(),
            clientEmail: clientEmail.trim() || undefined,
            stylistName: stylistName.trim(),
            answers,
            signatureData: signatureDataUrl,
            notes: notes.trim() || undefined,
            patchTestDate: template.requiresPatchTest ? patchTestDate : undefined,
          }),
        }
      );

      if (res && res.submission) {
        onSuccess(res.submission);
        onClose();
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit digital consultation form.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col flex-initial min-h-0 w-full max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-var(--keyboard-inset,0px)-1rem)] lg:max-h-full overflow-hidden overscroll-contain pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] [[data-inspector-mode=sheet]_&]:pl-0 [[data-inspector-mode=sheet]_&]:pr-0">
      {/* Header */}
      <div className="px-4 py-3.5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/80 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
            <FileCheck2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
              {template.title}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 whitespace-normal break-words leading-snug">
              {template.category} · In-Salon Consultation &amp; Consent
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close consultation form"
          className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Paged Zero-Scroll Consultation Form */}
      <SalonPagedForm
        resetKey={`fill-form-${template._id}`}
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel="Submit & Save to CRM"
        submittingLabel="Saving Signed Form"
        isSubmitting={isSubmitting}
        submitDisabled={!hasSignature}
        submitIcon={<Check className="w-3.5 h-3.5" />}
        submitButtonClassName="px-4 py-1.5 rounded-xl text-xs font-bold bg-[#008069] hover:bg-[#00725c] text-white transition flex items-center gap-1.5 cursor-pointer shadow-2xs disabled:opacity-50"
        footerClassName="!bg-transparent !border-t-0"
        topBanner={
          errorMsg ? (
            <div className="p-3 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-medium shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>{errorMsg}</span>
            </div>
          ) : undefined
        }
        blocks={[
          {
            id: 'fill-client-identity',
            content: (
              <div className="p-3.5 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 space-y-3">
                <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  <span>Client &amp; Stylist Details</span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                  <div className="space-y-1 flex flex-col justify-end min-w-0">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Client Full Name *
                    </label>
                    <input
                      type="text"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="e.g. Kavita Sundaram"
                      required
                      className="w-full min-w-0 px-3 py-1.5 text-base sm:text-xs rounded-xl bg-white/85 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                    />
                  </div>

                  <div className="space-y-1 flex flex-col justify-end min-w-0">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      WhatsApp Phone *
                    </label>
                    <input
                      type="tel"
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                      placeholder="e.g. +91 98201 11223"
                      required
                      data-salon-phone="true"
                      className="w-full min-w-0 px-3 py-1.5 text-base sm:text-xs rounded-xl bg-white/85 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 tabular-nums"
                    />
                  </div>

                  <div className="space-y-1 min-w-0">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={clientEmail}
                      onChange={(e) => setClientEmail(e.target.value)}
                      placeholder="client@example.com"
                      className="w-full min-w-0 px-3 py-1.5 text-base sm:text-xs rounded-xl bg-white/85 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                    />
                  </div>

                  <div className="space-y-1 min-w-0">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Attending Stylist
                    </label>
                    <SalonSelect
                      value={stylistName}
                      onChange={(e) => setStylistName(e.target.value)}
                      className="w-full min-w-0 px-3 py-1.5 text-base sm:text-xs rounded-xl bg-white/85 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 cursor-pointer"
                    >
                      {stylists.length === 0 ? (
                        <option value="Floor Stylist">Floor Stylist</option>
                      ) : (
                        stylists.map((st) => {
                          const label = `${st.name}${st.chairNumber ? ` (${st.chairNumber})` : ''}`;
                          return (
                            <option key={st._id} value={label}>
                              {label}
                            </option>
                          );
                        })
                      )}
                    </SalonSelect>
                  </div>
                </div>

                {template.requiresPatchTest && (
                  <div className="pt-2 border-t border-slate-200/60 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400 font-semibold text-[11px] min-w-0">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span className="break-words">Patch Test Verified Date</span>
                    </div>
                    <SalonDatePicker
                      value={patchTestDate}
                      onChange={(e) => setPatchTestDate(e.target.value)}
                      align="right"
                      className="w-full sm:w-auto min-w-0 px-2 py-1 text-base sm:text-xs rounded-lg border border-amber-300 dark:border-amber-800 bg-white/85 dark:bg-white/[0.06] tabular-nums text-slate-900 dark:text-white cursor-pointer"
                    />
                  </div>
                )}
              </div>
            ),
          },
          ...template.fields.map(
            (f): SalonPagedFormBlock => ({
              id: `fill-field-${f.id}`,
              content: (
                <div
                  className={`p-3 rounded-xl border transition ${
                    f.isAllergyTrigger && answers[f.id] === true
                      ? 'bg-rose-50/70 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800'
                      : 'bg-white/75 dark:bg-white/[0.05] border-slate-200/80 dark:border-white/10'
                  }`}
                >
                  <div className="flex flex-col min-[420px]:flex-row min-[420px]:items-start justify-between gap-2.5 min-w-0">
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-slate-900 dark:text-white break-words leading-snug">
                        <span>{f.label}</span>
                        {f.required && <span className="text-rose-500 ml-0.5">*</span>}
                      </div>
                      {f.helpText && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{f.helpText}</p>
                      )}
                      {f.isAllergyTrigger && (
                        <p className="text-[10.5px] font-medium text-amber-700 dark:text-amber-300 mt-0.5">
                          Sensitivity check required
                        </p>
                      )}
                    </div>

                    {f.type === 'boolean' && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setAnswers({ ...answers, [f.id]: true })}
                          className={`tahoe-touch-target relative min-h-[38px] sm:min-h-0 px-3 py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                            answers[f.id] === true
                              ? f.isAllergyTrigger
                                ? 'bg-rose-600 text-white shadow-2xs'
                                : 'bg-teal-600 text-white shadow-2xs'
                              : 'bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:bg-white'
                          }`}
                        >
                          Yes
                        </button>
                        <button
                          type="button"
                          onClick={() => setAnswers({ ...answers, [f.id]: false })}
                          className={`tahoe-touch-target relative min-h-[38px] sm:min-h-0 px-3 py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                            answers[f.id] === false
                              ? 'bg-emerald-600 text-white shadow-2xs'
                              : 'bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:bg-white'
                          }`}
                        >
                          No
                        </button>
                      </div>
                    )}

                    {f.type === 'checkbox' && (
                      <input
                        type="checkbox"
                        checked={Boolean(answers[f.id])}
                        onChange={(e) => setAnswers({ ...answers, [f.id]: e.target.checked })}
                        className="tahoe-touch-target relative mt-0.5 w-5 h-5 sm:w-4 sm:h-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600 cursor-pointer shrink-0"
                      />
                    )}

                    {(f.type === 'select' || f.type === 'radio') && f.options && (
                      <SalonSelect
                        value={typeof answers[f.id] === 'string' ? (answers[f.id] as string) : ''}
                        onChange={(e) => setAnswers({ ...answers, [f.id]: e.target.value })}
                        className="px-2.5 py-1 text-base sm:text-xs rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white shrink-0 cursor-pointer w-full min-[420px]:w-auto min-[420px]:max-w-[160px] min-w-0"
                      >
                        {f.options.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </SalonSelect>
                    )}

                    {f.type === 'date' && (
                      <SalonDatePicker
                        value={typeof answers[f.id] === 'string' ? (answers[f.id] as string) : ''}
                        onChange={(e) => setAnswers({ ...answers, [f.id]: e.target.value })}
                        align="right"
                        className="px-2.5 py-1 text-base sm:text-xs rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white shrink-0 tabular-nums cursor-pointer w-full min-[420px]:w-auto min-w-0"
                      />
                    )}

                    {f.type === 'text' && (
                      <input
                        type="text"
                        required={f.required}
                        value={typeof answers[f.id] === 'string' ? (answers[f.id] as string) : ''}
                        onChange={(e) => setAnswers({ ...answers, [f.id]: e.target.value })}
                        placeholder="Type response"
                        className="px-2.5 py-1 text-base sm:text-xs rounded-lg bg-white/85 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white w-full min-[420px]:flex-1 min-[420px]:max-w-[180px] min-w-0"
                      />
                    )}
                  </div>

                  {f.type === 'textarea' && (
                    <textarea
                      rows={2}
                      required={f.required}
                      value={typeof answers[f.id] === 'string' ? (answers[f.id] as string) : ''}
                      onChange={(e) => setAnswers({ ...answers, [f.id]: e.target.value })}
                      placeholder="Enter response"
                      className="mt-2 w-full min-w-0 px-2.5 py-1.5 text-base sm:text-xs rounded-lg bg-white/85 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white resize-none"
                    />
                  )}
                </div>
              ),
            })
          ),
          {
            id: 'fill-notes',
            content: (
              <div className="space-y-1.5 min-w-0">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Stylist Notes &amp; Recommendations
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Formula: 30ml 7.1 + 10ml 6.0 with 20 Vol"
                  className="w-full min-w-0 px-3 py-2 text-base sm:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 resize-none"
                />
              </div>
            ),
          },
          {
            id: 'fill-signature',
            content: (
              <div className="p-3.5 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10">
                <SalonLandscapeSignaturePad
                  value={signatureDataUrl}
                  onChange={(next) => {
                    setSignatureDataUrl(next);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  signerName={clientName}
                  formTitle={template.title}
                  compact
                  required
                  desktopFallbackAction={
                    !isPhoneOrTabletDevice() ? (
                      <button
                        type="button"
                        disabled={isSendingToPhone}
                        onClick={handleSendLinkToPhone}
                        className="tahoe-touch-target relative min-h-[40px] sm:min-h-0 w-full py-2 px-3 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-55"
                      >
                        {isSendingToPhone ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        <span>{isSendingToPhone ? 'Sending Link' : 'Send Signing Link to Client Phone'}</span>
                      </button>
                    ) : undefined
                  }
                />
              </div>
            ),
          },
        ] satisfies SalonPagedFormBlock[]}
      />
    </div>
  );
};
