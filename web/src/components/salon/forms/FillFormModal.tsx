'use client';

import React, { useState, useEffect, useRef } from 'react';
import { SalonSelect } from '../shared/SalonSelect';
import { SalonDatePicker } from '../shared/SalonDatePicker';
import {
  X,
  FileCheck2,
  AlertTriangle,
  Check,
  Send,
  Loader2,
} from 'lucide-react';
import { SalonFormTemplate, SalonFormSubmission, SalonStaff } from '@/types/salon';
import { apiClient } from '@/lib/api';
import { SalonPagedForm, SalonPagedFormBlock } from '../shared/SalonPagedForm';
import {
  SalonValidationError,
  SalonValidationPopover,
} from '../shared/SalonValidationPopover';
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

function getTodayIsoLocal(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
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

  const [patchTestDate, setPatchTestDate] = useState(() => getTodayIsoLocal());
  const [notes, setNotes] = useState('');
  const [answers, setAnswers] = useState<Record<string, string | boolean>>(() => {
    const initAnswers: Record<string, string | boolean> = {};
    template.fields.forEach((f) => {
      if (f.type === 'boolean') return;
      if (f.type === 'checkbox') initAnswers[f.id] = false;
      else if ((f.type === 'select' || f.type === 'radio') && f.options?.length) {
        initAnswers[f.id] = f.options[0];
      } else {
        initAnswers[f.id] = '';
      }
    });
    return initAnswers;
  });
  const [signatureDataUrl, setSignatureDataUrl] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSendingToPhone, setIsSendingToPhone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [localValidationError, setLocalValidationError] = useState<SalonValidationError | null>(null);
  const [canSignOnDevice, setCanSignOnDevice] = useState<boolean>(() => isPhoneOrTabletDevice());

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncDevice = () => setCanSignOnDevice(isPhoneOrTabletDevice());
    syncDevice();
    window.addEventListener('resize', syncDevice);
    window.addEventListener('orientationchange', syncDevice);
    return () => {
      window.removeEventListener('resize', syncDevice);
      window.removeEventListener('orientationchange', syncDevice);
    };
  }, []);

  const formContainerRef = useRef<HTMLDivElement | null>(null);
  const hasSignature = Boolean(signatureDataUrl && signatureDataUrl.startsWith('data:image/'));

  const findVisibleField = (key: 'client-name' | 'client-phone'): HTMLInputElement | null => {
    const root = formContainerRef.current;
    if (!root) return null;
    const candidates = Array.from(
      root.querySelectorAll<HTMLInputElement>(`[data-fill-field="${key}"]`)
    );
    return (
      candidates.find((el) => {
        if (el.closest('[aria-hidden="true"]')) return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      }) ?? null
    );
  };

  const handleSendLinkToPhone = async () => {
    const cleanName = clientName.trim();
    const cleanPhone = clientPhone.trim();
    const digits = cleanPhone.replace(/\D/g, '');
    const tenDigitCore = digits.startsWith('91') && digits.length >= 12 ? digits.slice(2) : digits;

    if (!cleanName) {
      const nameInput = findVisibleField('client-name');
      if (nameInput) {
        nameInput.focus({ preventScroll: true });
        setLocalValidationError({
          anchorEl: nameInput,
          fieldLabel: 'Client Full Name',
          message: 'Enter Client Full Name',
        });
      } else {
        setErrorMsg('Enter Client Full Name and WhatsApp Phone on Page 1 first.');
      }
      return;
    }

    if (!cleanPhone || cleanPhone === '+91' || tenDigitCore.length < 10) {
      const phoneInput = findVisibleField('client-phone');
      const isMissing = !cleanPhone || cleanPhone === '+91';
      if (phoneInput) {
        phoneInput.focus({ preventScroll: true });
        setLocalValidationError({
          anchorEl: phoneInput,
          fieldLabel: 'WhatsApp Phone',
          message: isMissing ? 'Enter WhatsApp Phone' : 'Enter a valid 10-digit phone number',
        });
      } else {
        setErrorMsg(
          isMissing
            ? 'Enter Client Full Name and WhatsApp Phone on Page 1 first.'
            : 'Please enter a valid 10-digit WhatsApp phone number on Page 1 first.'
        );
      }
      return;
    }

    setIsSendingToPhone(true);
    setErrorMsg(null);
    setLocalValidationError(null);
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
          clientName: cleanName,
          clientPhone: cleanPhone,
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
    const cleanName = clientName.trim();
    const cleanPhone = clientPhone.trim();
    const digits = cleanPhone.replace(/\D/g, '');
    const tenDigitCore = digits.startsWith('91') && digits.length >= 12 ? digits.slice(2) : digits;

    if (!cleanName || !cleanPhone || cleanPhone === '+91') {
      setErrorMsg('Client Name and Phone are required.');
      return;
    }
    if (tenDigitCore.length < 10) {
      setErrorMsg('Please enter a valid 10-digit WhatsApp phone number.');
      return;
    }

    for (const f of template.fields) {
      if (!f.required) continue;
      const val = answers[f.id];
      if (f.type === 'boolean' && typeof val !== 'boolean') {
        setErrorMsg(`Please select Yes or No for: ${f.label}`);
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
            clientName: cleanName,
            clientPhone: cleanPhone,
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
    <div
      ref={formContainerRef}
      className="flex flex-col flex-initial min-h-0 w-full max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-var(--keyboard-inset,0px)-1rem)] lg:max-h-full overflow-hidden overscroll-contain pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] [[data-inspector-mode=sheet]_&]:pl-0 [[data-inspector-mode=sheet]_&]:pr-0"
    >
      {/* Header */}
      <div className="px-4 py-3 flex items-center justify-between gap-2 shrink-0">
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
          className="tahoe-touch-target relative w-9 h-9 lg:w-7 lg:h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer shrink-0"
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
        submitButtonClassName="px-4 py-1.5 rounded-xl text-xs font-bold bg-teal-700 hover:bg-teal-800 text-white transition flex items-center gap-1.5 cursor-pointer shadow-2xs disabled:opacity-50"
        footerClassName="!bg-transparent !border-t-0"
        topBanner={
          errorMsg ? (
            <div className="px-3 py-2 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-medium shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>{errorMsg}</span>
            </div>
          ) : undefined
        }
        blocks={[
          {
            id: 'fill-client-contact',
            content: (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                <div className="min-w-0">
                  <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                    Client Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    data-fill-field="client-name"
                    data-field-label="Client Full Name"
                    value={clientName}
                    onChange={(e) => {
                      setClientName(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                      if (localValidationError) setLocalValidationError(null);
                    }}
                    placeholder="e.g. Kavita Sundaram"
                    className="w-full min-w-0 min-h-[44px] md:min-h-[34px] px-3 py-1.5 text-base md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400"
                  />
                </div>

                <div className="min-w-0">
                  <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                    WhatsApp Phone *
                  </label>
                  <input
                    type="tel"
                    required
                    data-fill-field="client-phone"
                    data-field-label="WhatsApp Phone"
                    data-salon-phone="true"
                    value={clientPhone}
                    onChange={(e) => {
                      setClientPhone(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                      if (localValidationError) setLocalValidationError(null);
                    }}
                    placeholder="e.g. +91 98201 11223"
                    className="w-full min-w-0 min-h-[44px] md:min-h-[34px] px-3 py-1.5 text-base md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-slate-400"
                  />
                </div>
              </div>
            ),
          },
          {
            id: 'fill-email-stylist',
            content: (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                <div className="min-w-0">
                  <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    data-field-label="Email Address"
                    value={clientEmail}
                    onChange={(e) => setClientEmail(e.target.value)}
                    placeholder="client@example.com"
                    className="w-full min-w-0 min-h-[44px] md:min-h-[34px] px-3 py-1.5 text-base md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400"
                  />
                </div>

                <div className="min-w-0">
                  <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                    Attending Stylist
                  </label>
                  <SalonSelect
                    searchable
                    searchPlaceholder="Attending Stylist — type name"
                    aria-label="Attending Stylist"
                    value={stylistName}
                    onChange={(e) => setStylistName(e.target.value)}
                    className="w-full min-w-0 min-h-[44px] md:min-h-[34px] px-3 py-1.5 text-base md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400 cursor-pointer"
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
            ),
          },
          ...(template.requiresPatchTest
            ? [
                {
                  id: 'fill-patch-test',
                  content: (
                    <div className="min-w-0">
                      <label className="block text-xs font-medium text-amber-800 dark:text-amber-300 mb-1">
                        Patch Test Verified Date
                      </label>
                      <SalonDatePicker
                        aria-label="Patch Test Verified Date"
                        value={patchTestDate}
                        onChange={(e) => setPatchTestDate(e.target.value)}
                        align="right"
                        className="w-full min-w-0 min-h-[44px] md:min-h-[34px] px-3 py-1.5 text-base md:text-xs rounded-xl border border-amber-300/85 dark:border-amber-700/80 bg-white/85 dark:bg-white/[0.06] tabular-nums text-slate-900 dark:text-white cursor-pointer"
                      />
                    </div>
                  ),
                } satisfies SalonPagedFormBlock,
              ]
            : []),
          ...template.fields.map((f): SalonPagedFormBlock => {
            const val = answers[f.id];
            const isAllergyFlagged = Boolean(
              f.isAllergyTrigger &&
                (val === true ||
                  (typeof val === 'string' &&
                    val.trim() !== '' &&
                    !/^(no|none|nil|n\/a|na|false|negative)$/i.test(val.trim())))
            );
            return {
              id: `fill-field-${f.id}`,
              content: (
                <div
                  className={`p-3 rounded-xl border transition ${
                    isAllergyFlagged
                      ? 'bg-rose-50/70 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800'
                      : 'bg-white/75 dark:bg-white/[0.05] border-slate-200/80 dark:border-white/10'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 min-w-0">
                    <div className="min-w-0 flex-1">
                      <label className="block text-xs font-bold text-slate-900 dark:text-white break-words leading-snug">
                        {f.label}
                        {f.required && <span className="text-rose-500 ml-0.5">*</span>}
                      </label>
                      {f.helpText && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {f.helpText}
                        </p>
                      )}
                      {f.isAllergyTrigger && (
                        <p className="text-[10.5px] font-medium text-amber-700 dark:text-amber-300 mt-0.5">
                          Sensitivity check required
                        </p>
                      )}
                    </div>

                    {f.type === 'boolean' && (
                      <div className="relative shrink-0">
                        <input
                          type="text"
                          tabIndex={-1}
                          data-salon-proxy-input="true"
                          data-field-label={f.label}
                          required={Boolean(f.required)}
                          value={
                            typeof answers[f.id] === 'boolean'
                              ? answers[f.id]
                                ? 'yes'
                                : 'no'
                              : ''
                          }
                          onChange={() => {}}
                          className="opacity-0 pointer-events-none absolute inset-0 w-full h-full -z-10"
                        />
                        <div
                          data-salon-select="true"
                          className="flex items-center gap-1.5 rounded-lg border border-transparent"
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              setAnswers((prev) => ({ ...prev, [f.id]: true }));
                              if (errorMsg) setErrorMsg(null);
                              e.currentTarget.parentElement?.dispatchEvent(
                                new Event('input', { bubbles: true })
                              );
                            }}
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
                            onClick={(e) => {
                              setAnswers((prev) => ({ ...prev, [f.id]: false }));
                              if (errorMsg) setErrorMsg(null);
                              e.currentTarget.parentElement?.dispatchEvent(
                                new Event('input', { bubbles: true })
                              );
                            }}
                            className={`tahoe-touch-target relative min-h-[38px] sm:min-h-0 px-3 py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                              answers[f.id] === false
                                ? 'bg-emerald-600 text-white shadow-2xs'
                                : 'bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:bg-white'
                            }`}
                          >
                            No
                          </button>
                        </div>
                      </div>
                    )}

                    {f.type === 'checkbox' && (
                      <input
                        type="checkbox"
                        required={Boolean(f.required)}
                        data-field-label={f.label}
                        checked={Boolean(answers[f.id])}
                        onChange={(e) => {
                          setAnswers((prev) => ({ ...prev, [f.id]: e.target.checked }));
                          if (errorMsg) setErrorMsg(null);
                        }}
                        className="tahoe-touch-target relative mt-0.5 w-5 h-5 sm:w-4 sm:h-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600 cursor-pointer shrink-0"
                      />
                    )}

                    {(f.type === 'select' || f.type === 'radio') && f.options && (
                      <SalonSelect
                        aria-label={f.label}
                        required={Boolean(f.required)}
                        value={typeof answers[f.id] === 'string' ? (answers[f.id] as string) : ''}
                        onChange={(e) => {
                          setAnswers((prev) => ({ ...prev, [f.id]: e.target.value }));
                          if (errorMsg) setErrorMsg(null);
                        }}
                        className="px-2.5 py-1 min-h-[42px] lg:min-h-0 text-base lg:text-xs rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white shrink-0 cursor-pointer w-full sm:w-auto sm:max-w-[160px] min-w-0"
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
                        aria-label={f.label}
                        required={Boolean(f.required)}
                        value={typeof answers[f.id] === 'string' ? (answers[f.id] as string) : ''}
                        onChange={(e) => {
                          setAnswers((prev) => ({ ...prev, [f.id]: e.target.value }));
                          if (errorMsg) setErrorMsg(null);
                        }}
                        align="right"
                        className="px-2.5 py-1 min-h-[42px] lg:min-h-0 text-base lg:text-xs rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white shrink-0 tabular-nums cursor-pointer w-full sm:w-auto min-w-0"
                      />
                    )}

                    {f.type === 'text' && (
                      <input
                        type="text"
                        required={Boolean(f.required)}
                        data-field-label={f.label}
                        value={typeof answers[f.id] === 'string' ? (answers[f.id] as string) : ''}
                        onChange={(e) => {
                          setAnswers((prev) => ({ ...prev, [f.id]: e.target.value }));
                          if (errorMsg) setErrorMsg(null);
                        }}
                        placeholder="Type response"
                        className="px-2.5 py-1 min-h-[42px] lg:min-h-[30px] text-base lg:text-xs rounded-lg bg-white/85 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white w-full sm:flex-1 sm:max-w-[180px] min-w-0"
                      />
                    )}
                  </div>

                  {f.type === 'textarea' && (
                    <textarea
                      rows={2}
                      required={Boolean(f.required)}
                      data-field-label={f.label}
                      value={typeof answers[f.id] === 'string' ? (answers[f.id] as string) : ''}
                      onChange={(e) => {
                        setAnswers((prev) => ({ ...prev, [f.id]: e.target.value }));
                        if (errorMsg) setErrorMsg(null);
                      }}
                      placeholder="Enter response"
                      className="mt-2 w-full min-w-0 px-2.5 py-1.5 text-base lg:text-xs rounded-lg bg-white/85 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white resize-none"
                    />
                  )}
                </div>
              ),
            };
          }),
          {
            id: 'fill-notes',
            content: (
              <div className="space-y-1 min-w-0">
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                  Stylist Notes &amp; Recommendations
                </label>
                <textarea
                  rows={2}
                  data-field-label="Stylist Notes & Recommendations"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Formula: 30ml 7.1 + 10ml 6.0 with 20 Vol"
                  className="w-full min-w-0 px-3 py-2 text-base md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400 resize-none"
                />
              </div>
            ),
          },
          {
            id: 'fill-signature',
            content: (
              <div className="p-3 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10">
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
                    !canSignOnDevice ? (
                      <button
                        type="button"
                        disabled={isSendingToPhone}
                        onClick={handleSendLinkToPhone}
                        className="tahoe-touch-target relative min-h-[44px] lg:min-h-0 w-full py-2 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-55"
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

      <SalonValidationPopover
        error={localValidationError}
        onDismiss={() => setLocalValidationError(null)}
      />
    </div>
  );
};
