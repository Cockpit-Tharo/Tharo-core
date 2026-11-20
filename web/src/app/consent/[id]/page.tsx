'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  Eraser,
  FileSignature,
  RefreshCw,
  ShieldCheck,
  Stethoscope
} from 'lucide-react';

interface PublicConsentForm {
  _id: string;
  patientName: string;
  patientPhone?: string;
  formType: string;
  title: string;
  doctorName: string;
  content: string;
  status: 'pending_signature' | 'signed' | 'declined';
  signedAt?: string;
  signatureDataUrl?: string;
}

export default function PublicConsentSigningPage() {
  const params = useParams<{ id: string }>();
  const formId = params?.id ? String(params.id) : '';

  const [fetchedForId, setFetchedForId] = useState<string | null>(null);
  const [form, setForm] = useState<PublicConsentForm | null>(null);
  const [clinicName, setClinicName] = useState('Dental Clinic');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [hasDrawn, setHasDrawn] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);

  const loading = Boolean(formId) && fetchedForId !== formId;

  useEffect(() => {
    if (!formId) return;
    let active = true;
    fetch(`/api/dental/public/forms/${encodeURIComponent(formId)}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        if (!res.ok || !data?.form) {
          setLoadError(data?.error || 'Consent form could not be found or has expired.');
          setForm(null);
        } else {
          setForm(data.form);
          if (data.clinicName) setClinicName(data.clinicName);
          setLoadError(null);
        }
        setFetchedForId(formId);
      })
      .catch(() => {
        if (!active) return;
        setLoadError('Unable to reach the clinic server. Please check your internet connection.');
        setFetchedForId(formId);
      });
    return () => {
      active = false;
    };
  }, [formId]);

  const getPointerPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const pos = getPointerPos(e);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    isDrawingRef.current = true;
    setHasDrawn(true);
    setSubmitError(null);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pos = getPointerPos(e);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
  };

  const handleClearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
    setSubmitError(null);
  };

  const handleSubmitSignature = async () => {
    if (!form) return;
    if (!hasDrawn || !canvasRef.current) {
      setSubmitError('Please draw your signature inside the box below before submitting.');
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const signatureDataUrl = canvasRef.current.toDataURL('image/png');
      const res = await fetch(`/api/dental/public/forms/${encodeURIComponent(form._id)}/sign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ signatureDataUrl })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.form) {
        throw new Error(data?.error || 'Could not record digital signature.');
      }
      setForm(data.form);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save signature.';
      setSubmitError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f5f6f8] text-slate-900 py-8 px-4 flex flex-col items-center justify-center font-sans">
      <div className="w-full max-w-xl bg-white rounded-3xl border border-slate-200/90 shadow-xl overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200/80 bg-slate-50/70 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-teal-600 text-white flex items-center justify-center shrink-0">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-teal-700 truncate">{clinicName}</p>
              <h1 className="text-base font-bold text-slate-900 truncate">
                Digital Informed Consent
              </h1>
            </div>
          </div>

          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-[11px] font-semibold text-emerald-700 shrink-0">
            <ShieldCheck className="w-3.5 h-3.5" />
            Verified Link
          </span>
        </div>

        <div className="p-6 space-y-5">
          {!formId ? (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Invalid consent link. Please request a fresh form link from your clinic desk.</span>
            </div>
          ) : loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500 text-sm">
              <RefreshCw className="w-5 h-5 animate-spin text-teal-600" />
              <span>Loading informed consent document...</span>
            </div>
          ) : loadError || !form ? (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{loadError || 'Consent form not found.'}</span>
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-slate-100 text-[11px] font-semibold text-slate-600 capitalize">
                  {form.formType.replace(/_/g, ' ')}
                </span>
                <h2 className="text-lg font-bold text-slate-900 leading-snug">{form.title}</h2>
                <div className="text-xs text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
                  <span>
                    Patient: <strong className="text-slate-800">{form.patientName}</strong>
                  </span>
                  <span>
                    Clinician: <strong className="text-slate-800">{form.doctorName}</strong>
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {form.content}
              </div>

              {form.status === 'signed' ? (
                <div className="p-4 rounded-2xl bg-emerald-50/90 border border-emerald-200 space-y-3">
                  <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    <span>Consent Signed &amp; Archived in Clinical Record</span>
                  </div>
                  {form.signedAt && (
                    <p className="text-xs text-emerald-700">
                      Signed on{' '}
                      {new Date(form.signedAt).toLocaleString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </p>
                  )}
                  {form.signatureDataUrl && (
                    <div className="p-3 bg-white rounded-xl border border-emerald-200/80 inline-block">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={form.signatureDataUrl}
                        alt="Patient Digital Signature"
                        className="h-20 w-auto object-contain"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                      <FileSignature className="w-4 h-4 text-teal-600" />
                      <span>Patient / Guardian Signature</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleClearCanvas}
                      className="text-xs font-medium text-slate-500 hover:text-slate-900 flex items-center gap-1 cursor-pointer"
                    >
                      <Eraser className="w-3.5 h-3.5" />
                      <span>Clear</span>
                    </button>
                  </div>

                  <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/60 overflow-hidden touch-none">
                    <canvas
                      ref={canvasRef}
                      width={520}
                      height={170}
                      onPointerDown={handlePointerDown}
                      onPointerMove={handlePointerMove}
                      onPointerUp={handlePointerUp}
                      onPointerCancel={handlePointerUp}
                      className="w-full h-[170px] cursor-crosshair block"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Sign using your finger, stylus, or mouse inside the box above to confirm you have read and understood this informed consent.
                  </p>

                  {submitError && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                      {submitError}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleSubmitSignature}
                    disabled={submitting}
                    className="w-full py-3 rounded-2xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-sm font-bold shadow-sm transition flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Recording Signature...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>I Agree &amp; Submit Digital Consent</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
