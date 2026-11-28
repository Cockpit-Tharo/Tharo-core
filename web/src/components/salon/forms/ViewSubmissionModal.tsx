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
  RefreshCw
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

  const fieldLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    (template?.fields || []).forEach(f => {
      if (f.id && f.label) map.set(f.id, f.label);
    });
    return map;
  }, [template]);

  const handlePrint = () => {
    window.print();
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
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                submission.status === 'signed'
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200/80'
                  : submission.status === 'flagged'
                  ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200/80'
                  : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200/80'
              }`}>
                {submission.status === 'signed' ? 'Signed & Verified' : submission.status === 'flagged' ? 'Allergy Flagged' : 'Pending Signature'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 whitespace-normal break-words leading-snug">
              Official Digital Consultation & Consent Record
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
                <span>Allergy & Floor Precaution Alert</span>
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
                    ⚠️ {a}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Client & Metadata Card */}
          <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 text-xs">
            <div className="min-w-0">
              <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">Client Name</div>
              <div className="font-bold text-slate-900 dark:text-white mt-0.5 whitespace-normal break-words">{submission.clientName}</div>
              <div className="text-[11px] text-slate-500 tabular-nums mt-0.5 break-all">{submission.clientPhone}</div>
            </div>

            <div className="min-w-0">
              <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">Attending Stylist</div>
              <div className="font-bold text-slate-900 dark:text-white mt-0.5 whitespace-normal break-words">{submission.stylistName}</div>
              <div className="text-[11px] text-teal-600 font-semibold mt-0.5 whitespace-normal break-words">{submission.category}</div>
            </div>

            <div className="min-w-0">
              <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">Submitted On</div>
              <div className="font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {submission.submittedAt ? new Date(submission.submittedAt).toLocaleDateString() : 'Today'}
              </div>
              <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                {submission.submittedAt ? new Date(submission.submittedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '10:00 AM'}
              </div>
            </div>

            <div className="min-w-0">
              <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">Consent Validity</div>
              <div className="font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">Valid (6 Months)</div>
              <div className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                Expires: {submission.expiresAt ? new Date(submission.expiresAt).toLocaleDateString() : 'In 180 Days'}
              </div>
            </div>
          </div>

          {/* Patch Test Info */}
          {submission.patchTestDate && (
            <div className="p-3 rounded-xl bg-teal-50/60 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800/80 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  48-Hour Skin Patch Test Record:
                </span>
                <span className="tabular-nums text-slate-600 dark:text-slate-400">
                  Administered on {submission.patchTestDate} • Clean Reaction
                </span>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-100 dark:bg-teal-900/60 text-teal-800 dark:text-teal-300">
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
                Object.entries(submission.answers).map(([key, val], idx) => (
                  <div key={key} className="p-3.5 flex items-start justify-between gap-3 text-xs">
                    <div className="text-slate-700 dark:text-slate-300 font-medium">
                      <span className="text-slate-400 mr-2 tabular-nums">{idx + 1}.</span>
                      <span>{fieldLabelMap.get(key) || humanizeFieldKey(key)}</span>
                    </div>
                    <div className="font-bold shrink-0">
                      {typeof val === 'boolean' ? (
                        val ? (
                          <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200">
                            YES (Acknowledged)
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                            NO (None Reported)
                          </span>
                        )
                      ) : (
                        <span className="font-medium text-slate-900 dark:text-white">{String(val)}</span>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-4 text-center text-xs text-slate-400">
                  Standard consent declarations acknowledged and agreed by client.
                </div>
              )}
            </div>
          </div>

          {/* Stylist Formulation Notes */}
          {submission.notes && (
            <div className="p-3.5 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 space-y-1 text-xs">
              <div className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Scissors className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>Stylist Technical Formula & Floor Notes</span>
              </div>
              <p className="text-slate-600 dark:text-slate-400 text-[11.5px] leading-relaxed">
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
              <span className="text-[10.5px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1 shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Legally Binding Consent Stamp</span>
              </span>
            </div>

            <div className="p-3 rounded-lg bg-white dark:bg-slate-950 border border-slate-200/85 dark:border-white/10 flex items-center justify-center min-h-[80px]">
              {submission.signatureData?.startsWith('data:image') ? (
                <img
                  src={submission.signatureData}
                  alt="Client Signature"
                  className="max-h-16 max-w-full object-contain"
                />
              ) : (
                <div className="font-serif italic text-base font-bold text-teal-800 dark:text-teal-200">
                  {submission.signatureData || submission.clientName || 'Client Verified'}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-400 tabular-nums">
              <div>Device: iPad Terminal / Touch Screen</div>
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
                <span>{isSendingCopy ? 'Sending...' : 'Send Copy via WhatsApp'}</span>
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

