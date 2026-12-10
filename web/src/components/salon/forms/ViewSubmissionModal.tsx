'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  FileCheck2,
  Printer,
  Share2,
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
  Scissors,
  RefreshCw,
  Copy,
  Check,
} from 'lucide-react';
import { SalonFormSubmission, SalonFormTemplate } from '@/types/salon';
import { apiClient } from '@/lib/api';

interface ViewSubmissionModalProps {
  submission: SalonFormSubmission;
  template?: SalonFormTemplate | null;
  onClose: () => void;
  onSendWhatsApp?: () => Promise<void> | void;
  onStatusChange?: (updated: SalonFormSubmission) => void;
}

const humanizeFieldKey = (key: string): string => {
  const cleaned = key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim();
  return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : 'Response';
};

const formatCaptureDevice = (ua?: string): string => {
  if (!ua) return 'Digital Consent Terminal';
  const lower = ua.toLowerCase();
  if (lower.includes('iphone') || lower.includes('android') && lower.includes('mobile')) {
    return 'Client Smartphone (Mobile)';
  }
  if (lower.includes('ipad') || lower.includes('tablet')) {
    return 'iPad / Salon Tablet';
  }
  if (lower.includes('macintosh') || lower.includes('windows') || lower.includes('linux')) {
    return 'Salon Desk Browser';
  }
  return ua.slice(0, 40);
};

const escapeHtml = (input: string) =>
  input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const ViewSubmissionModal: React.FC<ViewSubmissionModalProps> = ({
  submission,
  template,
  onClose,
  onSendWhatsApp,
  onStatusChange,
}) => {
  const [syncedOverride, setSyncedOverride] = useState<{
    id: string;
    sub: SalonFormSubmission;
  } | null>(null);
  const [isSendingCopy, setIsSendingCopy] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [nowMs] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;
    apiClient<{ success: boolean; submission: SalonFormSubmission }>(
      `/api/salon/forms/submissions/${submission._id}`
    )
      .then((res) => {
        if (!cancelled && res?.success && res.submission) {
          setSyncedOverride({ id: submission._id, sub: res.submission });
          if (
            res.submission.status !== submission.status ||
            res.submission.signatureData !== submission.signatureData
          ) {
            onStatusChange?.(res.submission);
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // Only sync fresh state on mount / submission ID switch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submission._id]);

  const activeSub =
    syncedOverride &&
    syncedOverride.id === submission._id &&
    (Boolean(syncedOverride.sub.signatureData) || !submission.signatureData)
      ? syncedOverride.sub
      : submission;

  const fieldMetaMap = useMemo(() => {
    const map = new Map<string, { label: string; isAllergyTrigger?: boolean }>();
    (template?.fields || []).forEach((f) => {
      if (f.id && f.label) {
        map.set(f.id, { label: f.label, isAllergyTrigger: f.isAllergyTrigger });
      }
    });
    return map;
  }, [template]);

  const isExpired = Boolean(
    activeSub.expiresAt && new Date(activeSub.expiresAt).getTime() < nowMs
  );

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.body.classList.remove('salon-printing');
      }
    };
  }, []);

  const handlePrint = async () => {
    // Sync freshest record first so a just-signed phone signature always prints
    let subToPrint = activeSub;
    try {
      const fresh = await apiClient<{ success: boolean; submission: SalonFormSubmission }>(
        `/api/salon/forms/submissions/${activeSub._id}`
      );
      if (fresh?.success && fresh.submission) {
        subToPrint = fresh.submission;
        setSyncedOverride({ id: fresh.submission._id, sub: fresh.submission });
        if (
          fresh.submission.status !== activeSub.status ||
          fresh.submission.signatureData !== activeSub.signatureData
        ) {
          onStatusChange?.(fresh.submission);
        }
      }
    } catch {}

    const win = window.open('', '_blank', 'width=820,height=920');
    if (!win) {
      document.body.classList.add('salon-printing');
      const cleanup = () => {
        document.body.classList.remove('salon-printing');
        window.removeEventListener('afterprint', cleanup);
      };
      window.addEventListener('afterprint', cleanup);
      window.requestAnimationFrame(() => {
        window.print();
        window.setTimeout(cleanup, 1500);
      });
      return;
    }

    const answerRows = subToPrint.answers && Object.keys(subToPrint.answers).length > 0
      ? Object.entries(subToPrint.answers)
          .map(([key, val], idx) => {
            const label = fieldMetaMap.get(key)?.label || humanizeFieldKey(key);
            const displayVal =
              typeof val === 'boolean' ? (val ? 'YES' : 'NO') : String(val || '—');
            return `<tr><td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;color:#334155;">${idx + 1}. ${escapeHtml(label)}</td><td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-weight:700;text-align:right;color:#0f172a;">${escapeHtml(displayVal)}</td></tr>`;
          })
          .join('')
      : `<tr><td colspan="2" style="padding:12px;color:#64748b;text-align:center;">${subToPrint.status === 'pending' ? 'Awaiting client responses via phone link.' : 'Standard consent declarations acknowledged by client.'}</td></tr>`;

    const signatureBlock = subToPrint.signatureData?.startsWith('data:image/')
      ? `<img id="sig-img" src="${subToPrint.signatureData}" alt="Client Signature" style="display:block;margin:0 auto;max-height:110px;max-width:100%;object-fit:contain;" />`
      : subToPrint.signatureData
      ? `<div style="font-family:Georgia,serif;font-style:italic;font-size:20px;font-weight:700;color:#0f766e;">${escapeHtml(subToPrint.signatureData)}</div>`
      : `<div style="padding:14px 0;font-size:12.5px;color:#64748b;">Awaiting Client E-Signature</div>`;

    const allergyBlock =
      subToPrint.allergyDetails && subToPrint.allergyDetails.length > 0
        ? `<div style="margin:14px 0;padding:12px 14px;border-radius:10px;background:#fff1f2;border:1px solid #fecdd3;color:#9f1239;"><strong>Allergy / Sensitivity Declarations:</strong> ${escapeHtml(subToPrint.allergyDetails.join(', '))}</div>`
        : '';

    win.document.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(subToPrint.formTitle)} — ${escapeHtml(subToPrint.clientName)}</title>
    <style>
      body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 28px; }
      .card { max-width: 720px; margin: 0 auto; border: 1px solid #cbd5e1; border-radius: 14px; padding: 24px; }
      .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px; margin: 16px 0; font-size: 13px; }
      table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 8px; }
      .sig-box { margin-top: 18px; padding: 14px; border: 1px solid #cbd5e1; border-radius: 10px; text-align: center; background: #ffffff; }
      @media print { body { margin: 0; } .card { border: none; } }
    </style>
  </head>
  <body>
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1px solid #e2e8f0;padding-bottom:14px;">
        <div>
          <h1 style="margin:0;font-size:18px;">${escapeHtml(subToPrint.formTitle)}</h1>
          <div style="font-size:12px;color:#64748b;margin-top:4px;">Official Digital Consultation &amp; Consent Record</div>
        </div>
        <div style="font-size:11px;font-weight:700;padding:4px 10px;border-radius:999px;background:${subToPrint.status === 'pending' ? '#fffbeb' : subToPrint.status === 'flagged' ? '#fff1f2' : '#ecfdf5'};color:${subToPrint.status === 'pending' ? '#b45309' : subToPrint.status === 'flagged' ? '#be123c' : '#047857'};border:1px solid ${subToPrint.status === 'pending' ? '#fde68a' : subToPrint.status === 'flagged' ? '#fecdd3' : '#a7f3d0'};">
          ${escapeHtml(subToPrint.status.toUpperCase())}
        </div>
      </div>
      ${allergyBlock}
      <div class="grid">
        <div><div style="color:#64748b;font-size:11px;">Client</div><strong>${escapeHtml(subToPrint.clientName)}</strong><br/>${escapeHtml(subToPrint.clientPhone)}</div>
        <div><div style="color:#64748b;font-size:11px;">Attending Stylist</div><strong>${escapeHtml(subToPrint.stylistName)}</strong><br/>${escapeHtml(subToPrint.category)}</div>
        <div><div style="color:#64748b;font-size:11px;">Submitted On</div><strong>${subToPrint.status !== 'pending' && subToPrint.submittedAt ? escapeHtml(new Date(subToPrint.submittedAt).toLocaleString('en-IN')) : 'Pending Signature'}</strong></div>
        <div><div style="color:#64748b;font-size:11px;">Consent Validity</div><strong>${subToPrint.expiresAt ? escapeHtml(new Date(subToPrint.expiresAt).toLocaleDateString('en-IN')) : subToPrint.status === 'pending' ? '6 Months from Sign' : '6 Months'}</strong></div>
      </div>
      <h3 style="font-size:13px;margin:16px 0 6px;">Client Declarations</h3>
      <table><tbody>${answerRows}</tbody></table>
      ${subToPrint.notes ? `<div style="margin-top:14px;padding:12px;border-radius:10px;background:#f8fafc;border:1px solid #e2e8f0;font-size:12.5px;"><strong>Notes:</strong> ${escapeHtml(subToPrint.notes)}</div>` : ''}
      <div class="sig-box">
        <div style="font-size:11px;color:#64748b;margin-bottom:8px;text-align:left;">Client E-Signature Verification · Audit #${escapeHtml(subToPrint._id.slice(-8).toUpperCase())}</div>
        ${signatureBlock}
      </div>
    </div>
    <script>
      window.onload = () => {
        const img = document.getElementById('sig-img');
        if (img && !img.complete) {
          img.onload = () => window.print();
          img.onerror = () => window.print();
        } else {
          window.print();
        }
      };
    </script>
  </body>
</html>`);
    win.document.close();
  };

  const handleApproveOrResolve = async () => {
    setIsUpdatingStatus(true);
    setLocalError(null);
    try {
      const res = await apiClient<{ success: boolean; submission: SalonFormSubmission }>(
        `/api/salon/forms/submissions/${activeSub._id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: 'signed' }),
        }
      );
      if (res?.success && res.submission) {
        setSyncedOverride({ id: res.submission._id, sub: res.submission });
        onStatusChange?.(res.submission);
      }
    } catch (err: unknown) {
      setLocalError(err instanceof Error ? err.message : 'Could not update consultation status');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleTriggerSendCopy = async () => {
    if (!onSendWhatsApp) return;
    setIsSendingCopy(true);
    setLocalError(null);
    try {
      await onSendWhatsApp();
    } catch (err: unknown) {
      setLocalError(err instanceof Error ? err.message : 'Failed to send copy via WhatsApp');
    } finally {
      setIsSendingCopy(false);
    }
  };

  return (
    <div className="flex flex-col flex-initial min-h-0 w-full max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-var(--keyboard-inset,0px)-1rem)] lg:max-h-full overflow-hidden overscroll-contain pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] [[data-inspector-mode=sheet]_&]:pl-0 [[data-inspector-mode=sheet]_&]:pr-0">
      {/* Header */}
      <div className="px-4 py-3.5 flex items-center justify-between gap-2 shrink-0 no-print">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/80 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
            <FileCheck2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                {activeSub.formTitle}
              </h3>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                  activeSub.status === 'signed'
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200/80'
                    : activeSub.status === 'flagged'
                    ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200/80'
                    : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200/80'
                }`}
              >
                {activeSub.status === 'signed'
                  ? 'Signed & Verified'
                  : activeSub.status === 'flagged'
                  ? 'Allergy Flagged'
                  : 'Pending Signature'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 whitespace-normal break-words leading-snug">
              Official Digital Consultation &amp; Consent Record
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void handlePrint()}
            className="tahoe-touch-target relative p-1.5 rounded-lg border border-slate-200/85 dark:border-white/10 bg-white/80 hover:bg-white dark:bg-white/[0.06] dark:hover:bg-white/[0.1] text-slate-600 dark:text-slate-300 transition cursor-pointer"
            title="Print consultation form"
            aria-label="Print consultation form"
          >
            <Printer className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close submission modal"
            className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Document Content */}
      <div className="salon-print-sheet p-4 space-y-4 overflow-y-auto overscroll-contain scrollbar-none flex-1 min-h-0">
        {/* Print-only Header */}
        <div className="hidden print:flex items-start justify-between border-b border-slate-200 pb-3 mb-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900">{activeSub.formTitle}</h1>
            <p className="text-xs text-slate-500 mt-0.5">Official Digital Consultation &amp; Consent Record</p>
          </div>
          <span className="text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full border border-slate-300 text-slate-800">
            {activeSub.status}
          </span>
        </div>
        {/* Allergy / Sensitivity Alert Banner */}
        {activeSub.hasAllergies && (
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 space-y-1.5">
            <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300 font-bold text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Allergy &amp; Floor Precaution Alert</span>
            </div>
            <p className="text-[11.5px] text-rose-600 dark:text-rose-400">
              Client declared sensitivity / contraindication:
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {activeSub.allergyDetails?.map((a, idx) => (
                <span
                  key={idx}
                  className="text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-white dark:bg-rose-900/60 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-700"
                >
                  {a}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Reviewed Allergy Precautions History (preserved even after approval) */}
        {!activeSub.hasAllergies && activeSub.allergyDetails && activeSub.allergyDetails.length > 0 && (
          <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/70 space-y-1.5">
            <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-bold text-xs">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Reviewed Sensitivity Precautions</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {activeSub.allergyDetails.map((a, idx) => (
                <span
                  key={idx}
                  className="text-[10.5px] font-semibold px-2 py-0.5 rounded-md bg-white dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 border border-amber-300/70 dark:border-amber-700"
                >
                  {a}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Client & Metadata Card */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 text-xs">
          <div className="min-w-0">
            <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">Client Name</div>
            <div className="font-bold text-slate-900 dark:text-white mt-0.5 whitespace-normal break-words">
              {activeSub.clientName}
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums mt-0.5 break-all">
              {activeSub.clientPhone}
            </div>
          </div>

          <div className="min-w-0">
            <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">Attending Stylist</div>
            <div className="font-bold text-slate-900 dark:text-white mt-0.5 whitespace-normal break-words">
              {activeSub.stylistName}
            </div>
            <div className="text-[11px] text-teal-600 font-semibold mt-0.5 whitespace-normal break-words">
              {activeSub.category}
            </div>
          </div>

          <div className="min-w-0">
            <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
              {activeSub.status === 'pending' ? 'Status' : 'Submitted On'}
            </div>
            <div className="font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
              {activeSub.status === 'pending'
                ? 'Awaiting Client'
                : activeSub.submittedAt
                ? new Date(activeSub.submittedAt).toLocaleDateString('en-IN')
                : 'Today'}
            </div>
            {activeSub.status !== 'pending' && activeSub.submittedAt && (
              <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                {new Date(activeSub.submittedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </div>
            )}
          </div>

          <div className="min-w-0">
            <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">Consent Validity</div>
            <div
              className={`font-bold mt-0.5 ${
                activeSub.status === 'pending'
                  ? 'text-amber-600 dark:text-amber-400'
                  : isExpired
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {activeSub.status === 'pending'
                ? 'Not Signed Yet'
                : isExpired
                ? 'Expired — Re-sign Needed'
                : 'Valid (6 Months)'}
            </div>
            {activeSub.expiresAt && (
              <div className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                {isExpired ? 'Expired: ' : 'Expires: '}
                {new Date(activeSub.expiresAt).toLocaleDateString('en-IN')}
              </div>
            )}
          </div>
        </div>

        {/* Patch Test Info */}
        {activeSub.patchTestDate && (
          <div className="p-3 rounded-xl bg-teal-50/60 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <span className="font-bold text-slate-800 dark:text-slate-200">
                48-Hour Skin Patch Test:
              </span>
              <span className="tabular-nums text-slate-600 dark:text-slate-400">
                {activeSub.patchTestDate}
              </span>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-100 dark:bg-teal-900/60 text-teal-800 dark:text-teal-300 shrink-0">
              Verified
            </span>
          </div>
        )}

        {/* Consultation Responses Log */}
        <div className="space-y-3">
          <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
            Client Declarations &amp; Questionnaire Answers
          </h4>

          <div className="divide-y divide-slate-100 dark:divide-white/5 rounded-xl border border-slate-200/80 dark:border-white/10 overflow-hidden bg-white/80 dark:bg-white/[0.04]">
            {activeSub.answers && Object.keys(activeSub.answers).length > 0 ? (
              Object.entries(activeSub.answers).map(([key, val], idx) => {
                const meta = fieldMetaMap.get(key);
                const isAllergyYes = Boolean(meta?.isAllergyTrigger && val === true);
                return (
                  <div key={key} className="p-3.5 flex flex-col min-[360px]:flex-row min-[360px]:items-start justify-between gap-2 min-[360px]:gap-3 text-xs">
                    <div className="text-slate-700 dark:text-slate-300 font-medium break-words min-w-0">
                      <span className="text-slate-400 mr-2 tabular-nums">{idx + 1}.</span>
                      <span>{meta?.label || humanizeFieldKey(key)}</span>
                    </div>
                    <div className="font-bold shrink-0">
                      {typeof val === 'boolean' ? (
                        val ? (
                          <span
                            className={`px-2 py-0.5 rounded-md border ${
                              isAllergyYes
                                ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                                : 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800'
                            }`}
                          >
                            {isAllergyYes ? 'YES (Sensitivity)' : 'YES'}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#22242c] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/[0.12]">
                            NO
                          </span>
                        )
                      ) : (
                        <span className="font-medium text-slate-900 dark:text-white">{String(val || '—')}</span>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="p-4 text-center text-xs text-slate-400">
                {activeSub.status === 'pending'
                  ? 'Awaiting client response via secure mobile link.'
                  : 'Standard consent declarations acknowledged and agreed by client.'}
              </div>
            )}
          </div>
        </div>

        {/* Stylist Formulation Notes */}
        {activeSub.notes && (
          <div className="p-3.5 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 space-y-1 text-xs">
            <div className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Scissors className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span>Stylist Technical Formula &amp; Floor Notes</span>
            </div>
            <p className="text-slate-600 dark:text-slate-400 text-[11.5px] leading-relaxed whitespace-normal break-words">
              {activeSub.notes}
            </p>
          </div>
        )}

        {/* Digital Signature & Certification Box */}
        <div className="p-4 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/75 dark:bg-white/[0.05] space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
            <span className="font-bold text-slate-900 dark:text-white">
              Client E-Signature Verification
            </span>
            {activeSub.signatureData ? (
              <span className="text-[10.5px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1 shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Verified Consent Stamp</span>
              </span>
            ) : (
              <span className="text-[10.5px] text-amber-600 dark:text-amber-400 font-semibold shrink-0">
                Signature Pending
              </span>
            )}
          </div>

          <div className="p-3 rounded-lg bg-white border border-slate-200/85 flex items-center justify-center min-h-[88px]">
            {activeSub.signatureData?.startsWith('data:image') ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={activeSub.signatureData}
                alt="Client Signature"
                className="max-h-20 max-w-full object-contain"
              />
            ) : activeSub.signatureData ? (
              <div className="font-serif italic text-base font-bold text-teal-800">
                {activeSub.signatureData}
              </div>
            ) : (
              <div className="text-xs text-slate-400 text-center space-y-2">
                <div>Client has not signed on their phone yet</div>
                {typeof window !== 'undefined' && (
                  <button
                    type="button"
                    onClick={() => {
                      const url = `${window.location.origin}/forms/fill?id=${activeSub._id}${activeSub.publicToken ? `&token=${encodeURIComponent(activeSub.publicToken)}` : ''}`;
                      navigator.clipboard.writeText(url).catch(() => {});
                      setCopiedLink(true);
                      setTimeout(() => setCopiedLink(false), 3000);
                    }}
                    className="no-print tahoe-touch-target relative min-h-[38px] sm:min-h-0 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-teal-700 inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedLink ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedLink ? 'Phone Link Copied' : 'Copy Phone Signing Link'}</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 min-[340px]:grid-cols-2 gap-1.5 text-[10px] text-slate-400 tabular-nums">
            <div className="truncate min-w-0">Device: {formatCaptureDevice(activeSub.device)}</div>
            <div className="min-[340px]:text-right">Audit ID: #{activeSub._id.slice(-8).toUpperCase()}</div>
          </div>
        </div>

        {localError && (
          <div className="p-3 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-medium shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            {localError}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="px-4 py-3 flex items-center justify-between gap-2 flex-wrap shrink-0 bg-transparent no-print">
        <div className="text-[11px] text-slate-500 dark:text-slate-400">
          Encrypted in Salon Records Vault
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 w-full sm:w-auto">
          {activeSub.status === 'flagged' && Boolean(activeSub.signatureData) && (
            <button
              type="button"
              disabled={isUpdatingStatus}
              onClick={handleApproveOrResolve}
              className="tahoe-touch-target relative min-h-[40px] sm:min-h-0 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-900 hover:bg-black dark:bg-white dark:text-slate-900 text-white transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isUpdatingStatus ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>Resolve &amp; Approve</span>
            </button>
          )}

          {onSendWhatsApp && (
            <button
              type="button"
              disabled={isSendingCopy}
              onClick={handleTriggerSendCopy}
              className="tahoe-touch-target relative min-h-[40px] sm:min-h-0 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition flex items-center gap-1.5 cursor-pointer shadow-2xs disabled:opacity-50"
            >
              {isSendingCopy ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Share2 className="w-3.5 h-3.5" />
              )}
              <span>{isSendingCopy ? 'Sending' : 'Send Copy via WhatsApp'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="tahoe-touch-target relative min-h-[40px] sm:min-h-0 px-4 py-1.5 rounded-xl text-xs font-semibold border border-slate-200/85 dark:border-white/10 bg-white/82 hover:bg-white dark:bg-white/[0.06] dark:hover:bg-white/[0.1] text-slate-700 dark:text-slate-200 transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
