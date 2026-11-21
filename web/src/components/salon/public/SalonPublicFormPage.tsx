'use client';

import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, ClipboardCheck, Loader2, AlertTriangle, Scissors } from 'lucide-react';
import { SalonSelect } from '../shared/SalonSelect';
import {
  SalonValidationError,
  SalonValidationPopover,
  validateSalonFormContainer,
} from '../shared/SalonValidationPopover';

interface FormFieldDef {
  id: string;
  label: string;
  type: 'boolean' | 'text' | 'select' | 'date';
  required?: boolean;
  isAllergyTrigger?: boolean;
  options?: string[];
}

interface TemplatePayload {
  _id: string;
  title: string;
  category: string;
  description?: string;
  estimatedMinutes?: number;
  fields: FormFieldDef[];
}

interface SubmissionPayload {
  _id: string;
  formTitle: string;
  category: string;
  clientName: string;
  clientPhone: string;
  stylistName?: string;
  status: string;
  answers?: Record<string, string | boolean>;
  notes?: string;
  submittedAt?: string;
}

export const SalonPublicFormPage: React.FC = () => {
  const searchParams = useSearchParams();
  const idParam = searchParams.get('id') || '';
  const templateParam = searchParams.get('template') || '';
  const tenantSlug = searchParams.get('tenant') || '';
  const targetId = idParam || templateParam;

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
  const [answers, setAnswers] = useState<Record<string, string | boolean>>({});
  const [signatureData, setSignatureData] = useState('');
  const [notes, setNotes] = useState('');
  const [agreed, setAgreed] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState<SubmissionPayload | null>(null);
  const [validationError, setValidationError] = useState<SalonValidationError | null>(null);

  useEffect(() => {
    if (!targetId) return;

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/salon/public/forms/${encodeURIComponent(targetId)}${tenantSlug ? `?tenant=${encodeURIComponent(tenantSlug)}` : ''}`
        );
        const data = await res.json();
        if (cancelled) return;

        if (!res.ok || !data.success) {
          setErrorMsg(data.error || 'Could not load consultation form.');
          setLoading(false);
          return;
        }

        setSalonName(data.salonName || 'Tharo Salon & Spa');
        setMode(data.mode || 'template');
        setTemplate(data.template || null);

        if (data.submission) {
          setSubmission(data.submission);
          setClientName(data.submission.clientName || '');
          setClientPhone(data.submission.clientPhone || '+91 ');
          setAnswers(data.submission.answers || {});
          setNotes(data.submission.notes || '');
          if (data.submission.status === 'signed') {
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
  }, [targetId, tenantSlug]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const err = validateSalonFormContainer(e.currentTarget);
    if (err) {
      err.anchorEl?.focus({ preventScroll: true });
      setValidationError(err);
      return;
    }
    setValidationError(null);
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch(`/api/salon/public/forms/${encodeURIComponent(targetId)}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantSlug,
          clientName: clientName.trim(),
          clientPhone: clientPhone.trim(),
          clientEmail: clientEmail.trim() || undefined,
          answers,
          signatureData: signatureData.trim() || `Signed digitally by ${clientName.trim()}`,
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
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="rounded-2xl bg-white border border-slate-200/80 px-6 py-5 shadow-sm flex items-center gap-3 text-slate-700 text-sm font-medium">
          <Loader2 className="w-4 h-4 animate-spin text-teal-700" />
          <span>Loading consultation form...</span>
        </div>
      </div>
    );
  }

  if (errorMsg && !template && !submission) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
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
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-white border border-slate-200/80 p-7 shadow-sm text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-slate-900">Consultation Form Recorded</h1>
            <p className="text-xs text-slate-500 leading-relaxed">
              Thank you, {submittedRecord.clientName}. Your digital consent for {submittedRecord.formTitle} is saved with {salonName}.
            </p>
          </div>
          {submittedRecord.status === 'flagged' && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-left text-xs text-amber-800">
              Sensitivity or allergy note flagged for your stylist to review prior to treatment.
            </div>
          )}
        </div>
      </div>
    );
  }

  const activeTitle = template?.title || submission?.formTitle || 'Salon Consultation & Consent';
  const fields: FormFieldDef[] = template?.fields?.length
    ? template.fields
    : [
        { id: 'f1', label: 'Any known hair dye, ammonia, or skin sensitivity allergies?', type: 'boolean', required: true, isAllergyTrigger: true },
        { id: 'f2', label: 'Any recent chemical, keratin, or retinoid treatment in the last 14 days?', type: 'boolean', required: false, isAllergyTrigger: true },
      ];

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6">
      <div className="max-w-lg mx-auto rounded-2xl border border-slate-200/85 bg-white shadow-sm overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-100 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
            <Scissors className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-teal-700 truncate">{salonName}</p>
            <h1 className="text-base font-bold text-slate-900 leading-snug">{activeTitle}</h1>
          </div>
        </div>

        <form noValidate onSubmit={handleSubmit} className="p-6 space-y-5">
          {template?.description && (
            <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 rounded-xl p-3.5 border border-slate-200/70">
              {template.description}
            </p>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Full Name *</label>
              <input
                type="text"
                required
                readOnly={mode === 'submission' && Boolean(submission?.clientName)}
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Your full name"
                className="w-full h-10 px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">WhatsApp Phone *</label>
              <input
                type="tel"
                required
                data-salon-phone="true"
                readOnly={mode === 'submission' && Boolean(submission?.clientPhone)}
                value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)}
                placeholder="+91 98200 11223"
                className="w-full h-10 px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email Address (optional)</label>
            <input
              type="email"
              value={clientEmail}
              onChange={(e) => setClientEmail(e.target.value)}
              placeholder="name@email.com"
              className="w-full h-10 px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-600"
            />
          </div>

          <div className="space-y-3 pt-1">
            {fields.map((field) => (
              <div key={field.id} className="p-3.5 rounded-xl border border-slate-200/80 bg-slate-50/70 space-y-2">
                <label className="block text-xs font-semibold text-slate-800">
                  {field.label}{field.required ? ' *' : ''}
                </label>

                {field.type === 'boolean' && (
                  <div className="flex items-center gap-2">
                    {[
                      { label: 'Yes', val: true },
                      { label: 'No', val: false },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [field.id]: opt.val }))}
                        className={`px-4 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                          answers[field.id] === opt.val
                            ? 'bg-teal-700 border-teal-700 text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}

                {field.type === 'select' && (
                  <SalonSelect
                    required={field.required}
                    value={typeof answers[field.id] === 'string' ? (answers[field.id] as string) : ''}
                    onChange={(e) => setAnswers((prev) => ({ ...prev, [field.id]: e.target.value }))}
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
                  >
                    <option value="">Select an option</option>
                    {(field.options || []).map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </SalonSelect>
                )}

                {(field.type === 'text' || field.type === 'date') && (
                  <input
                    type={field.type === 'date' ? 'date' : 'text'}
                    required={field.required}
                    value={typeof answers[field.id] === 'string' ? (answers[field.id] as string) : ''}
                    onChange={(e) => setAnswers((prev) => ({ ...prev, [field.id]: e.target.value }))}
                    placeholder="Enter response"
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
                  />
                )}
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Additional Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Share allergies, medication, or comfort preferences"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-600"
            />
          </div>

          <div className="space-y-3 pt-1">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Digital Signature (Full Legal Name) *</label>
              <input
                type="text"
                required
                value={signatureData}
                onChange={(e) => setSignatureData(e.target.value)}
                placeholder="Type your full name to sign"
                className="w-full h-10 px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-600"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                required
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                data-field-label="Consent Agreement"
                className="mt-0.5 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              <span>I confirm that the health and allergy information provided above is accurate and consent to my scheduled salon service.</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold shadow-xs transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ClipboardCheck className="w-4 h-4" />}
            <span>{submitting ? 'Submitting...' : 'Submit Consultation Form'}</span>
          </button>
        </form>
      </div>

      <SalonValidationPopover
        error={validationError}
        onDismiss={() => setValidationError(null)}
      />
    </div>
  );
};
