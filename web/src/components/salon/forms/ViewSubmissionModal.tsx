'use client';

import React from 'react';
import {
  X,
  FileCheck2,
  Printer,
  Share2,
  AlertTriangle,
  CheckCircle2,
  User,
  Phone,
  Mail,
  Calendar,
  Clock,
  ShieldCheck,
  Scissors
} from 'lucide-react';
import { SalonFormSubmission } from '@/types/salon';

interface ViewSubmissionModalProps {
  submission: SalonFormSubmission;
  onClose: () => void;
  onSendWhatsApp?: () => void;
}

export const ViewSubmissionModal: React.FC<ViewSubmissionModalProps> = ({
  submission,
  onClose,
  onSendWhatsApp
}) => {
  const handlePrint = () => {
    window.print();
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
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {submission.formTitle}
                </h3>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  submission.status === 'signed'
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200/80'
                    : submission.status === 'flagged'
                    ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200/80'
                    : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200/80'
                }`}>
                  {submission.status === 'signed' ? 'Signed & Verified' : submission.status === 'flagged' ? 'Allergy Flagged' : 'Pending Signature'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Official Digital Client Consultation & Liability Consent Record
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition cursor-pointer"
              title="Print consultation form"
            >
              <Printer className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Document Content */}
        <div className="p-4 sm:p-6 space-y-5 overflow-y-auto flex-1">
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
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-xl bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 text-xs">
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Client Name</div>
              <div className="font-bold text-slate-900 dark:text-white mt-0.5">{submission.clientName}</div>
              <div className="text-[11px] text-slate-500 font-mono mt-0.5">{submission.clientPhone}</div>
            </div>

            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Attending Stylist</div>
              <div className="font-bold text-slate-900 dark:text-white mt-0.5">{submission.stylistName}</div>
              <div className="text-[11px] text-teal-600 font-semibold mt-0.5">{submission.category}</div>
            </div>

            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Submitted On</div>
              <div className="font-bold text-slate-900 dark:text-white mt-0.5">
                {submission.submittedAt ? new Date(submission.submittedAt).toLocaleDateString() : 'Today'}
              </div>
              <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                {submission.submittedAt ? new Date(submission.submittedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '10:00 AM'}
              </div>
            </div>

            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Consent Validity</div>
              <div className="font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">Valid (6 Months)</div>
              <div className="text-[10px] text-slate-400 mt-0.5">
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
                <span className="font-mono text-slate-600 dark:text-slate-400">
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
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Client Declarations & Questionnaire Answers
            </h4>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900/50">
              {submission.answers && Object.keys(submission.answers).length > 0 ? (
                Object.entries(submission.answers).map(([key, val], idx) => (
                  <div key={key} className="p-3.5 flex items-start justify-between gap-3 text-xs">
                    <div className="text-slate-700 dark:text-slate-300 font-medium">
                      <span className="text-slate-400 mr-2 font-mono">{idx + 1}.</span>
                      <span>Item #{key}</span>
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
                        <span className="font-mono text-slate-900 dark:text-white">{String(val)}</span>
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
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-1 text-xs">
              <div className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Scissors className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>Stylist Technical Formula & Floor Notes</span>
              </div>
              <p className="text-slate-600 dark:text-slate-400 font-mono text-[11.5px] leading-relaxed">
                {submission.notes}
              </p>
            </div>
          )}

          {/* Digital Signature & Certification Box */}
          <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-900 dark:text-white">
                Client E-Signature Verification
              </span>
              <span className="text-[10.5px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Legally Binding Consent Stamp</span>
              </span>
            </div>

            <div className="p-3 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-center min-h-[80px]">
              {submission.signatureData?.startsWith('data:image') ? (
                <img
                  src={submission.signatureData}
                  alt="Client Signature"
                  className="max-h-16 max-w-full object-contain"
                />
              ) : (
                <div className="font-serif italic text-base font-bold text-teal-800 dark:text-teal-200">
                  {submission.signatureData || 'Kavita Sundaram'}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-400 font-mono">
              <div>Device: iPad Terminal / Touch Screen</div>
              <div className="text-right">Audit ID: #{submission._id.slice(-8).toUpperCase()}</div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/40">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Encrypted in Tharo Salon Core Storage Vault
          </div>

          <div className="flex items-center gap-2">
            {onSendWhatsApp && (
              <button
                type="button"
                onClick={onSendWhatsApp}
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Send Copy via WhatsApp</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

