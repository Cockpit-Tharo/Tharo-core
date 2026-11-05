'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  FileCheck2,
  AlertTriangle,
  User,
  Phone,
  Mail,
  Scissors,
  Check,
  RefreshCw,
  Eraser,
  ShieldCheck,
  Clock,
  Sparkles
} from 'lucide-react';
import { SalonFormTemplate, SalonFormSubmission } from '@/types/salon';
import { apiClient } from '@/lib/api';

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
  defaultClientPhone = ''
}) => {
  const [clientName, setClientName] = useState(defaultClientName);
  const [clientPhone, setClientPhone] = useState(defaultClientPhone);
  const [clientEmail, setClientEmail] = useState('');
  const [stylistName, setStylistName] = useState('Simran K. (Station 2)');
  const [patchTestDate, setPatchTestDate] = useState(new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = useState('');
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [hasSignature, setHasSignature] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Digital Signature Canvas
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawing = useRef(false);

  useEffect(() => {
    // Initialize default answers
    const initAnswers: Record<string, any> = {};
    template.fields.forEach(f => {
      if (f.type === 'boolean') initAnswers[f.id] = false;
      else if (f.type === 'select' && f.options?.length) initAnswers[f.id] = f.options[0];
      else initAnswers[f.id] = '';
    });
    setAnswers(initAnswers);
  }, [template]);

  // Canvas drawing handlers
  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    isDrawing.current = true;
    const rect = canvas.getBoundingClientRect();
    const x = 'touches' in e ? e.touches[0].clientX - rect.left : e.clientX - rect.left;
    const y = 'touches' in e ? e.touches[0].clientY - rect.top : e.clientY - rect.top;

    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#008069';
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = 'touches' in e ? e.touches[0].clientX - rect.left : e.clientX - rect.left;
    const y = 'touches' in e ? e.touches[0].clientY - rect.top : e.clientY - rect.top;

    ctx.lineTo(x, y);
    ctx.stroke();
    setHasSignature(true);
  };

  const stopDrawing = () => {
    isDrawing.current = false;
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasSignature(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim() || !clientPhone.trim()) {
      setErrorMsg('Client Name and Phone are required.');
      return;
    }

    // Check required fields
    for (const f of template.fields) {
      if (f.required && (answers[f.id] === undefined || answers[f.id] === '')) {
        setErrorMsg(`Please complete required field: ${f.label}`);
        return;
      }
    }

    if (!hasSignature) {
      setErrorMsg('Please draw client signature below to verify consent.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const signatureData = canvasRef.current?.toDataURL('image/png') || 'Biometric Signature Verified';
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
            clientEmail: clientEmail.trim(),
            stylistName: stylistName.trim(),
            answers,
            signatureData,
            notes,
            patchTestDate: template.requiresPatchTest ? patchTestDate : undefined
          })
        }
      );

      if (res && res.submission) {
        onSuccess(res.submission);
        onClose();
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to submit digital consultation form.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/80 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">{template.title}</h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/80">
                  {template.category}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                In-Salon Tablet Consultation • Digital Client Consent & Medical Intake
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body Form */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-5 overflow-y-auto flex-1">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 1. Client & Stylist Identity */}
          <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span>Client & Stylist Details</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  Client Full Name *
                </label>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="e.g. Kavita Sundaram"
                  required
                  className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  WhatsApp Phone Number *
                </label>
                <input
                  type="tel"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="e.g. +91 98201 11223"
                  required
                  className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500 font-mono"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  Email Address (Optional)
                </label>
                <input
                  type="email"
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  placeholder="client@example.com"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  Attending Stylist / Therapist
                </label>
                <input
                  type="text"
                  value={stylistName}
                  onChange={(e) => setStylistName(e.target.value)}
                  placeholder="e.g. Simran K."
                  className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </div>

            {template.requiresPatchTest && (
              <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800 flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400 font-semibold text-[11px]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>48-Hour Skin Allergy Patch Test Verified Date:</span>
                </div>
                <input
                  type="date"
                  value={patchTestDate}
                  onChange={(e) => setPatchTestDate(e.target.value)}
                  className="px-2.5 py-1 text-xs rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 font-mono text-slate-900 dark:text-white cursor-pointer"
                />
              </div>
            )}
          </div>

          {/* 2. Medical & Chemical Consultation Questions */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center justify-between">
              <span>Treatment Consultation Questions</span>
              <span className="text-[10px] font-normal text-slate-400">All questions reviewed with client</span>
            </h4>

            <div className="space-y-3">
              {template.fields.map((f, idx) => (
                <div
                  key={f.id}
                  className={`p-3.5 rounded-xl border transition ${
                    f.isAllergyTrigger && answers[f.id] === true
                      ? 'bg-rose-50/70 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800'
                      : 'bg-white dark:bg-slate-900/60 border-slate-200/80 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <span className="w-4 h-4 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <span>{f.label}</span>
                        {f.required && <span className="text-rose-500">*</span>}
                        {f.isAllergyTrigger && (
                          <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300">
                            Sensitivity Check
                          </span>
                        )}
                      </div>
                      {f.helpText && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 pl-5.5">
                          {f.helpText}
                        </p>
                      )}
                    </div>

                    {/* Inputs */}
                    {f.type === 'boolean' && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setAnswers({ ...answers, [f.id]: true })}
                          className={`px-3 py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                            answers[f.id] === true
                              ? 'bg-rose-600 text-white shadow-2xs'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                          }`}
                        >
                          Yes
                        </button>
                        <button
                          type="button"
                          onClick={() => setAnswers({ ...answers, [f.id]: false })}
                          className={`px-3 py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                            answers[f.id] === false
                              ? 'bg-emerald-600 text-white shadow-2xs'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                          }`}
                        >
                          No
                        </button>
                      </div>
                    )}

                    {f.type === 'select' && f.options && (
                      <select
                        value={answers[f.id] || ''}
                        onChange={(e) => setAnswers({ ...answers, [f.id]: e.target.value })}
                        className="px-2.5 py-1 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white shrink-0 cursor-pointer"
                      >
                        {f.options.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    )}

                    {f.type === 'text' && (
                      <input
                        type="text"
                        value={answers[f.id] || ''}
                        onChange={(e) => setAnswers({ ...answers, [f.id]: e.target.value })}
                        placeholder="Type response..."
                        className="px-2.5 py-1 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white flex-1 max-w-[200px]"
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 3. Stylist Consultation Notes */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Stylist Notes & Technical Recommendations
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Formula: 30ml 7.1 + 10ml 6.0 with 20 Vol. Scalp barrier cream applied."
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          {/* 4. Digital Signature Pad */}
          <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  <span>Client Digital Signature *</span>
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Sign with finger or stylus on tablet screen
                </p>
              </div>

              {hasSignature && (
                <button
                  type="button"
                  onClick={clearSignature}
                  className="text-xs text-slate-500 hover:text-rose-600 flex items-center gap-1 transition cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              )}
            </div>

            <div className="border border-slate-300 dark:border-slate-700 rounded-xl overflow-hidden bg-white dark:bg-[#020617] relative">
              <canvas
                ref={canvasRef}
                width={560}
                height={120}
                onMouseDown={startDrawing}
                onMouseMove={draw}
                onMouseUp={stopDrawing}
                onMouseLeave={stopDrawing}
                onTouchStart={startDrawing}
                onTouchMove={draw}
                onTouchEnd={stopDrawing}
                className="w-full h-28 cursor-crosshair touch-none"
              />
              {!hasSignature && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none text-slate-300 dark:text-slate-700 text-xs italic">
                  ✍️ Draw client signature here...
                </div>
              )}
            </div>

            <div className="text-[10px] text-slate-400 flex items-center justify-between pt-1">
              <span>Timestamp: {new Date().toLocaleString()}</span>
              <span>Encrypted & Stored with Salon Records</span>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !hasSignature}
              className="px-5 py-2 rounded-xl text-xs font-bold bg-[#008069] hover:bg-[#00725c] text-white transition flex items-center gap-1.5 cursor-pointer shadow-2xs disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving Signed Form...</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Submit & Save to Client CRM</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

