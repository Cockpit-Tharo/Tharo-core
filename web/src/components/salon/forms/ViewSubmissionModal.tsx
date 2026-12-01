'use client';

import React, { useMemo, useState } from 'react';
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
  const [isSendingCopy, setIsSendingCopy] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [nowMs] = useState(() => Date.now());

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
    submission.expiresAt && new Date(submission.expiresAt).getTime() < nowMs
  );

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=820,height=920');
    if (!win) {
      window.print();
      return;
    }

    const answerRows = submission.answers && Object.keys(submission.answers).length > 0
      ? Object.entries(submission.answers)
          .map(([key, val], idx) => {
            const label = fieldMetaMap.get(key)?.label || humanizeFieldKey(key);
            const displayVal =
              typeof val === 'boolean' ? (val ? 'YES' : 'NO') : String(val || '—');
            return `<tr><td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;color:#334155;">${idx + 1}. ${escapeHtml(label)}</td><td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-weight:700;text-align:right;color:#0f172a;">${escapeHtml(displayVal)}</td></tr>`;
          })
          .join('')
      : `<tr><td colspan="2" style="padding:12px;color:#64748b;text-align:center;">Standard consent declarations acknowledged by client.</td></tr>`;

    const signatureBlock = submission.signatureData?.startsWith('data:image/')
      ? `<img src="${submission.signatureData}" alt="Client Signature" style="max-height:96px;max-width:100%;object-fit:contain;" />`
      : `<div style="font-family:Georgia,serif;font-style:italic;font-size:20px;font-weight:700;color:#0f766e;">${escapeHtml(submission.signatureData || submission.clientName || 'Client Verified')}</div>`;

    const allergyBlock =
      submission.allergyDetails && submission.allergyDetails.length > 0
        ? `<div style="margin:14px 0;padding:12px 14px;border-radius:10px;background:#fff1f2;border:1px solid #fecdd3;color:#9f1239;"><strong>Allergy / Sensitivity Declarations:</strong> ${escapeHtml(submission.allergyDetails.join(', '))}</div>`
        : '';

    win.document.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(submission.formTitle)} — ${escapeHtml(submission.clientName)}</title>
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
          <h1 style="margin:0;font-size:18px;">${escapeHtml(submission.formTitle)}</h1>
          <div style="font-size:12px;color:#64748b;margin-top:4px;">Official Digital Consultation &amp; Consent Record</div>
        </div>
        <div style="font-size:11px;font-weight:700;padding:4px 10px;border-radius:999px;background:#ecfdf5;color:#047857;border:1px solid #a7f3d0;">
          ${escapeHtml(submission.status.toUpperCase())}
        </div>
      </div>
      ${allergyBlock}
      <div class="grid">
        <div><div style="color:#64748b;font-size:11px;">Client</div><strong>${escapeHtml(submission.clientName)}</strong><br/>${escapeHtml(submission.clientPhone)}</div>
        <div><div style="color:#64748b;font-size:11px;">Attending Stylist</div><strong>${escapeHtml(submission.stylistName)}</strong><br/>${escapeHtml(submission.category)}</div>
        <div><div style="color:#64748b;font-size:11px;">Submitted On</div><strong>${submission.submittedAt ? escapeHtml(new Date(submission.submittedAt).toLocaleString('en-IN')) : 'Pending Signature'}</strong></div>
        <div><div style="color:#64748b;font-size:11px;">Consent Validity</div><strong>${submission.expiresAt ? escapeHtml(new Date(submission.expiresAt).toLocaleDateString('en-IN')) : '6 Months'}</strong></div>
      </div>
      <h3 style="font-size:13px;margin:16px 0 6px;">Client Declarations</h3>
      <table><tbody>${answerRows}</tbody></table>
      ${submission.notes ? `<div style="margin-top:14px;padding:12px;border-radius:10px;background:#f8fafc;border:1px solid #e2e8f0;font-size:12.5px;"><strong>Notes:</strong> ${escapeHtml(submission.notes)}</div>` : ''}
      <div class="sig-box">
        <div style="font-size:11px;color:#64748b;margin-bottom:8px;text-align:left;">Client E-Signature Verification · Audit #${escapeHtml(submission._id.slice(-8).toUpperCase())}</div>
        ${signatureBlock}
      </div>
    </div>
    <script>window.onload = () => { window.print(); };</script>
  </body>
</html>`);
    win.document.close();
  };

  const handleApproveOrResolve = async () => {
    setIsUpdatingStatus(true);
    setLocalError(null);
    try {
      const res = await apiClient<{ success: boolean; submission: SalonFormSubmission }>(
        `/api/salon/forms/submissions/${submission._id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: 'signed' }),
        }
      );
      if (res?.success && res.submission) {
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
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3.5 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/80 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
            <FileCheck2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                {submission.formTitle}
              </h3>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                  submission.status === 'signed'
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200/80'
                    : submission.status === 'flagged'
                    ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200/80'
                    : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200/80'
                }`}
              >
                {submission.status === 'signed'
                  ? 'Signed & Verified'
                  : submission.status === 'flagged'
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
            onClick={handlePrint}
            className="p-1.5 rounded-lg border border-slate-200/85 dark:border-white/10 bg-white/80 hover:bg-white dark:bg-white/[0.06] dark:hover:bg-white/[0.1] text-slate-600 dark:text-slate-300 transition cursor-pointer"
            title="Print consultation form"
          >
            <Printer className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Document Content */}
      <div className="p-4 space-y-4 overflow-y-auto overscroll-contain scrollbar-none flex-1 min-h-0">
        {/* Allergy / Sensitivity Alert Banner */}
        {submission.hasAllergies && (
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 space-y-1.5">
            <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300 font-bold text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Allergy &amp; Floor Precaution Alert</span>
            </div>
            <p className="text-[11.5px] text-rose-600 dark:text-rose-400">
              Client declared sensitivity / contraindication:
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {submission.allergyDetails?.map((a, idx) => (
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
        {!submission.hasAllergies && submission.allergyDetails && submission.allergyDetails.length > 0 && (
          <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/70 space-y-1.5">
            <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-bold text-xs">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Reviewed Sensitivity Precautions</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {submission.allergyDetails.map((a, idx) => (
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
        <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 text-xs">
          <div className="min-w-0">
            <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">Client Name</div>
            <div className="font-bold text-slate-900 dark:text-white mt-0.5 whitespace-normal break-words">
              {submission.clientName}
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums mt-0.5 break-all">
              {submission.clientPhone}
            </div>
          </div>

          <div className="min-w-0">
            <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">Attending Stylist</div>
            <div className="font-bold text-slate-900 dark:text-white mt-0.5 whitespace-normal break-words">
              {submission.stylistName}
            </div>
            <div className="text-[11px] text-teal-600 font-semibold mt-0.5 whitespace-normal break-words">
              {submission.category}
            </div>
          </div>

          <div className="min-w-0">
            <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
              {submission.status === 'pending' ? 'Status' : 'Submitted On'}
            </div>
            <div className="font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
              {submission.status === 'pending'
                ? 'Awaiting Client'
                : submission.submittedAt
                ? new Date(submission.submittedAt).toLocaleDateString('en-IN')
                : 'Today'}
            </div>
            {submission.status !== 'pending' && submission.submittedAt && (
              <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                {new Date(submission.submittedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </div>
            )}
          </div>

          <div className="min-w-0">
            <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">Consent Validity</div>
            <div
              className={`font-bold mt-0.5 ${
                submission.status === 'pending'
                  ? 'text-amber-600 dark:text-amber-400'
                  : isExpired
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {submission.status === 'pending'
                ? 'Not Signed Yet'
                : isExpired
                ? 'Expired — Re-sign Needed'
                : 'Valid (6 Months)'}
            </div>
            {submission.expiresAt && (
              <div className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                {isExpired ? 'Expired: ' : 'Expires: '}
                {new Date(submission.expiresAt).toLocaleDateString('en-IN')}
              </div>
            )}
          </div>
        </div>

        {/* Patch Test Info */}
        {submission.patchTestDate && (
          <div className="p-3 rounded-xl bg-teal-50/60 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800/80 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <span className="font-bold text-slate-800 dark:text-slate-200">
                48-Hour Skin Patch Test:
              </span>
              <span className="tabular-nums text-slate-600 dark:text-slate-400">
                {submission.patchTestDate}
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
            {submission.answers && Object.keys(submission.answers).length > 0 ? (
              Object.entries(submission.answers).map(([key, val], idx) => {
                const meta = fieldMetaMap.get(key);
                const isAllergyYes = Boolean(meta?.isAllergyTrigger && val === true);
                return (
                  <div key={key} className="p-3.5 flex items-start justify-between gap-3 text-xs">
                    <div className="text-slate-700 dark:text-slate-300 font-medium break-words">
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
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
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
                {submission.status === 'pending'
                  ? 'Awaiting client response via secure mobile link.'
                  : 'Standard consent declarations acknowledged and agreed by client.'}
              </div>
            )}
          </div>
        </div>

        {/* Stylist Formulation Notes */}
        {submission.notes && (
          <div className="p-3.5 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 space-y-1 text-xs">
            <div className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Scissors className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span>Stylist Technical Formula &amp; Floor Notes</span>
            </div>
            <p className="text-slate-600 dark:text-slate-400 text-[11.5px] leading-relaxed whitespace-normal break-words">
              {submission.notes}
            </p>
          </div>
        )}

        {/* Digital Signature & Certification Box */}
        <div className="p-4 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/75 dark:bg-white/[0.05] space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
            <span className="font-bold text-slate-900 dark:text-white">
              Client E-Signature Verification
            </span>
            {submission.signatureData ? (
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
            {submission.signatureData?.startsWith('data:image') ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={submission.signatureData}
                alt="Client Signature"
                className="max-h-20 max-w-full object-contain"
              />
            ) : submission.signatureData ? (
              <div className="font-serif italic text-base font-bold text-teal-800">
                {submission.signatureData}
              </div>
            ) : (
              <div className="text-xs text-slate-400">
                Client has not signed this consultation link yet
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-400 tabular-nums">
            <div className="truncate">Device: {formatCaptureDevice(submission.device)}</div>
            <div className="text-right">Audit ID: #{submission._id.slice(-8).toUpperCase()}</div>
          </div>
        </div>

        {localError && (
          <div className="p-3 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-medium shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            {localError}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="px-4 py-3 flex items-center justify-between gap-2 flex-wrap shrink-0 bg-transparent">
        <div className="text-[11px] text-slate-500 dark:text-slate-400">
          Encrypted in Salon Records Vault
        </div>

        <div className="flex items-center gap-2">
          {submission.status !== 'signed' && (
            <button
              type="button"
              disabled={isUpdatingStatus}
              onClick={handleApproveOrResolve}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-900 hover:bg-black dark:bg-white dark:text-slate-900 text-white transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isUpdatingStatus ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>{submission.status === 'flagged' ? 'Resolve & Approve' : 'Mark Signed'}</span>
            </button>
          )}

          {onSendWhatsApp && (
            <button
              type="button"
              disabled={isSendingCopy}
              onClick={handleTriggerSendCopy}
              className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition flex items-center gap-1.5 cursor-pointer shadow-2xs disabled:opacity-50"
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
            className="px-4 py-1.5 rounded-xl text-xs font-semibold border border-slate-200/85 dark:border-white/10 bg-white/82 hover:bg-white dark:bg-white/[0.06] dark:hover:bg-white/[0.1] text-slate-700 dark:text-slate-200 transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
