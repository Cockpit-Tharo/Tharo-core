'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Loader2,
  AlertTriangle,
  Scissors,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { SalonSelect } from '../shared/SalonSelect';
import { SalonDatePicker } from '../shared/SalonDatePicker';
import { SalonQrSvg } from '../shared/SalonQrSvg';
import {
  SalonValidationError,
  SalonValidationPopover,
  validateSalonFormContainer,
} from '../shared/SalonValidationPopover';
import {
  isPhoneOrTabletDevice,
  SalonLandscapeSignaturePad,
} from '../forms/SalonLandscapeSignaturePad';
import { useMobileKeyboardViewport } from '@/hooks/useMobileKeyboardViewport';

interface FormFieldDef {
  id: string;
  label: string;
  type: 'boolean' | 'text' | 'textarea' | 'select' | 'radio' | 'checkbox' | 'date';
  required?: boolean;
  isAllergyTrigger?: boolean;
  helpText?: string;
  options?: string[];
}

interface TemplatePayload {
  _id: string;
  title: string;
  category: string;
  description?: string;
  estimatedMinutes?: number;
  requiresPatchTest?: boolean;
  fields: FormFieldDef[];
}

interface SubmissionPayload {
  _id: string;
  formTitle: string;
  category: string;
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  stylistName?: string;
  status: string;
  hasAllergies?: boolean;
  allergyDetails?: string[];
  signatureData?: string;
  patchTestDate?: string;
  answers?: Record<string, string | boolean>;
  notes?: string;
  submittedAt?: string;
  expiresAt?: string;
}

export const SalonPublicFormPage: React.FC = () => {
  useMobileKeyboardViewport();
  const params = useParams<{ slug?: string; tenant?: string }>();
  const searchParams = useSearchParams();
  const idParam = searchParams.get('id') || '';
  const templateParam = searchParams.get('template') || '';
  const tenantSlug =
    searchParams.get('tenant') ||
    searchParams.get('tenantSlug') ||
    (typeof params?.slug === 'string' ? params.slug : '') ||
    (typeof params?.tenant === 'string' ? params.tenant : '') ||
    '';
  const [resolvedTenantSlug, setResolvedTenantSlug] = useState<string>('');
  const tokenParam = searchParams.get('token') || '';
  const targetId = idParam || templateParam;

  const [isMobileOrTablet, setIsMobileOrTablet] = useState<boolean>(() => isPhoneOrTabletDevice());
  const [currentUrl, setCurrentUrl] = useState('');
  const [copiedDesktopUrl, setCopiedDesktopUrl] = useState(false);

  const [step, setStep] = useState<'review' | 'sign'>('review');
  const reviewFormRef = useRef<HTMLFormElement | null>(null);

  const [loading, setLoading] = useState(() => Boolean(targetId));
  const [errorMsg, setErrorMsg] = useState<string | null>(() =>
    targetId ? null : 'No consultation form identifier was provided in this link.'
  );
  const [salonName, setSalonName] = useState('Tharo Salon & Spa');
  const [mode, setMode] = useState<'submission' | 'template'>('template');
  const [template, setTemplate] = useState<TemplatePayload | null>(null);
  const [submission, setSubmission] = useState<SubmissionPayload | null>(null);

  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('+91 ');
  const [clientEmail, setClientEmail] = useState('');
  const [patchTestDate, setPatchTestDate] = useState(
    () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
  );
  const [answers, setAnswers] = useState<Record<string, string | boolean>>({});
  const [signatureData, setSignatureData] = useState('');
  const [notes, setNotes] = useState('');
  const [agreed, setAgreed] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState<SubmissionPayload | null>(null);
  const [validationError, setValidationError] = useState<SalonValidationError | null>(null);

  useEffect(() => {
    const syncDevice = () => {
      setIsMobileOrTablet(isPhoneOrTabletDevice());
      setCurrentUrl(window.location.href);
    };
    syncDevice();
    window.addEventListener('resize', syncDevice);
    return () => window.removeEventListener('resize', syncDevice);
  }, []);

  useEffect(() => {
    if (!targetId) return;

    let cancelled = false;
    (async () => {
      try {
        const qsParams = new URLSearchParams();
        if (tenantSlug) qsParams.set('tenant', tenantSlug);
        if (tokenParam) qsParams.set('token', tokenParam);
        const qs = qsParams.toString();
        const res = await fetch(
          `/api/salon/public/forms/${encodeURIComponent(targetId)}${qs ? `?${qs}` : ''}`
        );
        const data = await res.json();
        if (cancelled) return;

        if (!res.ok || !data.success) {
          setErrorMsg(data.error || 'Could not load consultation form.');
          setLoading(false);
          return;
        }

        setSalonName(data.salonName || 'Tharo Salon & Spa');
        if (typeof data.tenantSlug === 'string' && data.tenantSlug.trim()) {
          setResolvedTenantSlug(data.tenantSlug.trim());
        }
        setMode(data.mode || 'template');
        setTemplate(data.template || null);

        if (data.submission) {
          setSubmission(data.submission);
          setClientName(data.submission.clientName || '');
          setClientPhone(data.submission.clientPhone || '+91 ');
          setClientEmail(data.submission.clientEmail || '');
          setAnswers(data.submission.answers || {});
          setNotes(data.submission.notes || '');
          if (data.submission.patchTestDate) {
            setPatchTestDate(data.submission.patchTestDate);
          }
          if (
            (data.submission.status === 'signed' || data.submission.status === 'flagged') &&
            data.submission.signatureData
          ) {
            setSubmittedRecord(data.submission);
          }
        }
      } catch {
        if (!cancelled) setErrorMsg('Unable to reach server. Please try again shortly.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [targetId, tenantSlug, tokenParam]);

  const activeTitle = template?.title || submission?.formTitle || 'Salon Consultation & Consent';
  const fields: FormFieldDef[] = template?.fields?.length
    ? template.fields
    : [
        {
          id: 'f1',
          label: 'Any known hair dye, ammonia, or skin sensitivity allergies?',
          type: 'boolean',
          required: true,
          isAllergyTrigger: true,
        },
        {
          id: 'f2',
          label: 'Any recent chemical, keratin, or retinoid treatment in the last 14 days?',
          type: 'boolean',
          required: false,
          isAllergyTrigger: true,
        },
      ];

  const handleProceedToSign = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const err = validateSalonFormContainer(e.currentTarget);
    if (err) {
      err.anchorEl?.focus({ preventScroll: true });
      setValidationError(err);
      return;
    }

    for (const field of fields) {
      if (!field.required) continue;
      const val = answers[field.id];
      if (field.type === 'boolean' && typeof val !== 'boolean') {
        setErrorMsg(`Please select Yes or No for: "${field.label}"`);
        return;
      }
      if (field.type === 'checkbox' && val !== true) {
        setErrorMsg(`Please confirm: "${field.label}"`);
        return;
      }
      if (
        (field.type === 'radio' || field.type === 'date' || field.type === 'select') &&
        (!val || String(val).trim() === '')
      ) {
        setErrorMsg(`Please complete required field: "${field.label}"`);
        return;
      }
    }

    setValidationError(null);
    setErrorMsg(null);
    setStep('sign');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFinalSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!isMobileOrTablet) {
      setErrorMsg('Please open this link on a phone or tablet and sign in landscape mode.');
      return;
    }
    if (!agreed) {
      setErrorMsg('Please confirm the consent agreement checkbox before submitting.');
      return;
    }
    if (!signatureData || !signatureData.startsWith('data:image/')) {
      setErrorMsg('Please tap the landscape signature pad below and sign with your finger.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const effectiveTenantSlug = tenantSlug || resolvedTenantSlug;
      const qsParams = new URLSearchParams();
      if (effectiveTenantSlug) qsParams.set('tenant', effectiveTenantSlug);
      if (tokenParam) qsParams.set('token', tokenParam);
      const qsStr = qsParams.toString();
      const res = await fetch(`/api/salon/public/forms/${encodeURIComponent(targetId)}/submit${qsStr ? `?${qsStr}` : ''}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(tokenParam ? { token: tokenParam } : {}),
          ...(effectiveTenantSlug ? { tenant: effectiveTenantSlug, tenantSlug: effectiveTenantSlug } : {}),
          clientName: clientName.trim(),
          clientPhone: clientPhone.trim(),
          clientEmail: clientEmail.trim() || undefined,
          answers,
          signatureData,
          patchTestDate: template?.requiresPatchTest ? patchTestDate : undefined,
          notes: notes.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.error || 'Submission failed. Please retry.');
      } else {
        setSubmittedRecord(data.submission);
      }
    } catch {
      setErrorMsg('Network error submitting your form. Please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="public-scroll-page min-h-[100dvh] bg-slate-50 flex items-center justify-center p-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
        <div className="rounded-2xl bg-white border border-slate-200/80 px-6 py-5 shadow-sm flex items-center gap-3 text-slate-700 text-sm font-medium">
          <Loader2 className="w-4 h-4 animate-spin text-teal-700" />
          <span>Loading consultation form</span>
        </div>
      </div>
    );
  }

  if (errorMsg && !template && !submission) {
    return (
      <div className="public-scroll-page min-h-[100dvh] bg-slate-50 flex items-center justify-center p-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
        <div className="max-w-md w-full rounded-2xl bg-white border border-slate-200/80 p-6 shadow-sm text-center space-y-2.5">
          <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
          <h1 className="text-base font-bold text-slate-900">Link Unavailable</h1>
          <p className="text-xs text-slate-500 leading-relaxed">{errorMsg}</p>
        </div>
      </div>
    );
  }

  if (submittedRecord) {
    return (
      <div className="public-scroll-page min-h-[100dvh] bg-slate-50 flex items-center justify-center p-4 sm:p-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]">
        <div className="max-w-md w-full rounded-2xl bg-white border border-slate-200/80 p-6 sm:p-7 shadow-sm text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-slate-900">Consultation Form Recorded</h1>
            <p className="text-xs text-slate-500 leading-relaxed">
              Thank you, {submittedRecord.clientName}. Your digital consent for{' '}
              <strong className="text-slate-700">{submittedRecord.formTitle}</strong> is safely recorded with {salonName}.
            </p>
          </div>

          {submittedRecord.signatureData?.startsWith('data:image/') && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
              <div className="text-[10.5px] font-semibold text-slate-500 text-left">
                Verified Digital Signature
              </div>
              <div className="bg-white rounded-lg border border-slate-100 p-2 flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={submittedRecord.signatureData}
                  alt="Client Signature"
                  className="max-h-16 max-w-full object-contain"
                />
              </div>
              {submittedRecord.submittedAt && (
                <div className="text-[10px] text-slate-400 tabular-nums text-right">
                  Signed on {new Date(submittedRecord.submittedAt).toLocaleString('en-IN')}
                </div>
              )}
            </div>
          )}

          {(submittedRecord.status === 'flagged' || submittedRecord.hasAllergies) && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-left text-xs text-amber-800 space-y-1">
              <div className="font-semibold">Allergy / Sensitivity Note Flagged</div>
              <p className="text-[11px] leading-relaxed">
                Your stylist has been notified to review your sensitivity declarations before beginning your service.
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Strictly block desktop browsers from signing — instruct user to open link on phone/tablet
  if (!isMobileOrTablet) {
    return (
      <div className="public-scroll-page min-h-[100dvh] bg-slate-50 flex items-center justify-center p-4 sm:p-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
        <div className="max-w-md w-full rounded-2xl bg-white border border-slate-200/85 p-6 sm:p-7 shadow-sm text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-teal-50 border border-teal-200/80 text-teal-700 flex items-center justify-center mx-auto">
            <Smartphone className="w-6 h-6 -rotate-90" />
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-teal-700">{salonName}</p>
            <h1 className="text-lg font-bold text-slate-900">Open on Phone to Sign</h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              This digital intake &amp; consent form for <strong>{activeTitle}</strong> only opens on a mobile phone or tablet, where you can review and sign in <strong>landscape mode</strong>.
            </p>
          </div>

          {currentUrl && (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col items-center gap-3">
              <div className="p-2.5 bg-white rounded-xl border border-slate-200 shadow-2xs max-w-full flex items-center justify-center">
                <SalonQrSvg value={currentUrl} size={164} className="w-[min(164px,55vw)] h-auto aspect-square" />
              </div>
              <p className="text-[11px] text-slate-500">
                Scan with your phone camera to open &amp; sign horizontally
              </p>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(currentUrl).catch(() => {});
                  setCopiedDesktopUrl(true);
                  setTimeout(() => setCopiedDesktopUrl(false), 3000);
                }}
                className="tahoe-touch-target relative min-h-[44px] w-full h-11 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                {copiedDesktopUrl ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Link Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Link for Phone</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const flaggedCount = fields.filter((f) => {
    if (!f.isAllergyTrigger) return false;
    const val = answers[f.id];
    return (
      val === true ||
      (typeof val === 'string' &&
        val.trim() !== '' &&
        !/^(no|none|nil|n\/a|na|false|negative)$/i.test(val.trim()))
    );
  }).length;

  return (
    <div className="public-scroll-page min-h-[100dvh] bg-slate-50 pt-[max(1rem,env(safe-area-inset-top))] pb-[calc(max(1.25rem,env(safe-area-inset-bottom))+var(--keyboard-inset,0px))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:py-6 sm:px-6">
      <div className="max-w-lg mx-auto rounded-2xl border border-slate-200/85 bg-white shadow-sm overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
              <Scissors className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-teal-700 break-words">{salonName}</p>
              <h1 className="text-base font-bold text-slate-900 leading-snug break-words">{activeTitle}</h1>
            </div>
          </div>

          <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold tabular-nums shrink-0">
            {step === 'review' ? 'Step 1 of 2' : 'Step 2 of 2'}
          </span>
        </div>

        {/* Step 1: Review & Fill Consultation Details */}
        {step === 'review' ? (
          <form ref={reviewFormRef} noValidate onSubmit={handleProceedToSign} className="p-4 sm:p-5 space-y-4">
            {template?.description && (
              <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 rounded-xl p-3.5 border border-slate-200/70">
                {template.description}
              </p>
            )}

            {errorMsg && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Full Name *</label>
                <input
                  type="text"
                  required
                  readOnly={mode === 'submission' && Boolean(submission?.clientName)}
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full min-w-0 h-11 sm:h-10 px-3.5 rounded-xl border border-slate-200 text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-600 read-only:bg-slate-50"
                />
              </div>

              <div className="min-w-0">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">WhatsApp Phone *</label>
                <input
                  type="tel"
                  required
                  data-salon-phone="true"
                  readOnly={mode === 'submission' && Boolean(submission?.clientPhone)}
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="+91 98200 11223"
                  className="w-full min-w-0 h-11 sm:h-10 px-3.5 rounded-xl border border-slate-200 text-base sm:text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-600 read-only:bg-slate-50"
                />
              </div>
            </div>

            <div className="min-w-0">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email Address (optional)</label>
              <input
                type="email"
                value={clientEmail}
                onChange={(e) => setClientEmail(e.target.value)}
                placeholder="name@email.com"
                className="w-full min-w-0 h-11 sm:h-10 px-3.5 rounded-xl border border-slate-200 text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-600"
              />
            </div>

            {template?.requiresPatchTest && (
              <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 text-amber-800 text-xs font-semibold">
                  <ShieldCheck className="w-4 h-4 shrink-0 text-amber-600" />
                  <span>48-Hour Skin Patch Test Date</span>
                </div>
                <SalonDatePicker
                  value={patchTestDate}
                  onChange={(e) => setPatchTestDate(e.target.value)}
                  align="right"
                  className="w-full sm:w-auto min-w-0 px-3 py-1.5 text-base sm:text-xs rounded-xl border border-amber-300 bg-white text-slate-900 tabular-nums cursor-pointer"
                />
              </div>
            )}

            <div className="space-y-3 pt-1">
              {fields.map((field) => {
                const fVal = answers[field.id];
                const isFieldFlagged = Boolean(
                  field.isAllergyTrigger &&
                    (fVal === true ||
                      (typeof fVal === 'string' &&
                        fVal.trim() !== '' &&
                        !/^(no|none|nil|n\/a|na|false|negative)$/i.test(fVal.trim())))
                );
                return (
                <div
                  key={field.id}
                  className={`p-3.5 rounded-xl border space-y-2 transition ${
                    isFieldFlagged
                      ? 'border-rose-200 bg-rose-50/60'
                      : 'border-slate-200/80 bg-slate-50/70'
                  }`}
                >
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 leading-snug">
                      {field.label}
                      {field.required ? <span className="text-rose-500 ml-0.5">*</span> : ''}
                    </label>
                    {field.helpText && (
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{field.helpText}</p>
                    )}
                  </div>

                  {field.type === 'boolean' && (
                    <div className="flex flex-wrap items-center gap-2">
                      {[
                        { label: 'Yes', val: true },
                        { label: 'No', val: false },
                      ].map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => {
                            setAnswers((prev) => ({ ...prev, [field.id]: opt.val }));
                            if (errorMsg) setErrorMsg(null);
                          }}
                          className={`tahoe-touch-target relative min-h-[44px] sm:min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                            answers[field.id] === opt.val
                              ? opt.val && field.isAllergyTrigger
                                ? 'bg-rose-600 border-rose-600 text-white'
                                : 'bg-teal-700 border-teal-700 text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {field.type === 'checkbox' && (
                    <label className="tahoe-touch-target relative min-h-[44px] flex items-center gap-3 text-xs text-slate-700 cursor-pointer py-1">
                      <input
                        type="checkbox"
                        checked={Boolean(answers[field.id])}
                        onChange={(e) => setAnswers((prev) => ({ ...prev, [field.id]: e.target.checked }))}
                        className="w-5 h-5 rounded border-slate-300 text-teal-700 focus:ring-teal-600 shrink-0"
                      />
                      <span>I confirm / Yes</span>
                    </label>
                  )}

                  {field.type === 'radio' && (
                    <div className="flex flex-wrap gap-2">
                      {(field.options || []).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setAnswers((prev) => ({ ...prev, [field.id]: opt }))}
                          className={`tahoe-touch-target relative min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                            answers[field.id] === opt
                              ? 'bg-teal-700 border-teal-700 text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  )}

                  {field.type === 'select' && (
                    <SalonSelect
                      required={field.required}
                      value={typeof answers[field.id] === 'string' ? (answers[field.id] as string) : ''}
                      onChange={(e) => setAnswers((prev) => ({ ...prev, [field.id]: e.target.value }))}
                      className="w-full min-w-0 h-11 sm:h-9 px-3 rounded-xl border border-slate-200 bg-white text-base sm:text-xs text-slate-900"
                    >
                      <option value="">Select an option</option>
                      {(field.options || []).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </SalonSelect>
                  )}

                  {field.type === 'date' && (
                    <SalonDatePicker
                      value={typeof answers[field.id] === 'string' ? (answers[field.id] as string) : ''}
                      onChange={(e) => setAnswers((prev) => ({ ...prev, [field.id]: e.target.value }))}
                      placeholder="Select date"
                      className="w-full min-w-0 h-11 sm:h-9 px-3 rounded-xl border border-slate-200 bg-white text-base sm:text-xs text-slate-900 tabular-nums cursor-pointer"
                    />
                  )}

                  {field.type === 'textarea' && (
                    <textarea
                      rows={2}
                      required={field.required}
                      value={typeof answers[field.id] === 'string' ? (answers[field.id] as string) : ''}
                      onChange={(e) => setAnswers((prev) => ({ ...prev, [field.id]: e.target.value }))}
                      placeholder="Enter details"
                      className="w-full min-w-0 px-3 py-2 rounded-xl border border-slate-200 bg-white text-base sm:text-xs text-slate-900"
                    />
                  )}

                  {field.type === 'text' && (
                    <input
                      type="text"
                      required={field.required}
                      value={typeof answers[field.id] === 'string' ? (answers[field.id] as string) : ''}
                      onChange={(e) => setAnswers((prev) => ({ ...prev, [field.id]: e.target.value }))}
                      placeholder="Enter response"
                      className="w-full min-w-0 h-11 sm:h-9 px-3 rounded-xl border border-slate-200 bg-white text-base sm:text-xs text-slate-900"
                    />
                  )}
                </div>
              );
              })}
            </div>

            <div className="min-w-0">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Additional Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Share allergies, medication, or comfort preferences"
                className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-200 text-base sm:text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-600"
              />
            </div>

            <button
              type="submit"
              className="tahoe-touch-target relative w-full h-11 min-h-[44px] rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold shadow-xs transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Next: Sign in Landscape</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        ) : (
          /* Step 2: Landscape E-Sign & Final Submit */
          <form noValidate onSubmit={handleFinalSubmit} className="p-4 sm:p-5 space-y-5">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900">Review Summary</span>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setStep('review');
                  }}
                  className="tahoe-touch-target relative min-h-[36px] text-xs font-semibold text-teal-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Edit Details</span>
                </button>
              </div>
              <div className="text-xs text-slate-600 space-y-0.5">
                <div>
                  <span className="text-slate-400">Client:</span>{' '}
                  <strong className="text-slate-800">{clientName}</strong> ·{' '}
                  <span className="tabular-nums">{clientPhone}</span>
                </div>
                {flaggedCount > 0 && (
                  <div className="text-rose-700 font-semibold">
                    {flaggedCount} sensitivity / allergy precaution declared
                  </div>
                )}
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <SalonLandscapeSignaturePad
              value={signatureData}
              onChange={(next) => {
                setSignatureData(next);
                if (errorMsg) setErrorMsg(null);
              }}
              signerName={clientName}
              formTitle={activeTitle}
              required
            />

            <label className="tahoe-touch-target relative min-h-[44px] flex items-start gap-3 text-xs text-slate-600 cursor-pointer py-1">
              <input
                type="checkbox"
                required
                checked={agreed}
                onChange={(e) => {
                  setAgreed(e.target.checked);
                  if (errorMsg) setErrorMsg(null);
                }}
                data-field-label="Consent Agreement"
                className="mt-0.5 w-5 h-5 rounded border-slate-300 text-teal-700 focus:ring-teal-600 shrink-0"
              />
              <span>
                I confirm that the health and allergy information provided above is accurate and consent to my scheduled salon service.
              </span>
            </label>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setStep('review');
                }}
                className="tahoe-touch-target relative h-11 min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="tahoe-touch-target relative flex-1 min-w-[160px] h-11 min-h-[44px] rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold shadow-xs transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ClipboardCheck className="w-4 h-4" />}
                <span>{submitting ? 'Submitting' : 'Submit Consultation Form'}</span>
              </button>
            </div>
          </form>
        )}
      </div>

      <SalonValidationPopover
        error={validationError}
        onDismiss={() => setValidationError(null)}
      />
    </div>
  );
};
