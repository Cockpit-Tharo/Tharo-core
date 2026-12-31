'use client';

import React from 'react';
import { CheckCircle2, Info, Monitor, ShieldCheck, Smartphone, X } from 'lucide-react';

interface MetaPreflightConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmLaunch: () => void;
  launching?: boolean;
}

export function MetaPreflightConfirmModal({
  isOpen,
  onClose,
  onConfirmLaunch,
  launching = false,
}: MetaPreflightConfirmModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="meta-preflight-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#14161c] p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#008069]/10 text-[#008069] dark:text-teal-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4.5 h-4.5" />
            </div>
            <div>
              <h3 id="meta-preflight-title" className="text-sm font-bold text-slate-900 dark:text-white">
                Pre-Flight Check Before Meta Signup
              </h3>
              <p className="text-[11.5px] text-slate-500 dark:text-zinc-400">
                Quick verification to avoid Meta popup drop-offs.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Pre-Flight Check"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mobile-only recommendation to use desktop */}
        <div className="sm:hidden rounded-xl border border-teal-600/25 bg-teal-50/80 dark:bg-teal-500/10 p-3 text-[11.5px] text-teal-950 dark:text-teal-100 flex items-start gap-2">
          <Monitor className="w-4 h-4 shrink-0 mt-0.5 text-[#008069] dark:text-teal-300" />
          <span>
            <strong>Tip:</strong> Connecting works smoothest on a laptop or desktop browser. On a
            single phone, switching between browser and WhatsApp can interrupt setup (or keep
            WhatsApp Business open on a second phone).
          </span>
        </div>

        <div className="space-y-3 text-[12px]">
          <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-3 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-200 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#008069] dark:text-teal-300" />
              <span>For All Connections</span>
            </div>
            <ul className="list-disc pl-5 space-y-1 text-[11.5px] text-slate-600 dark:text-zinc-300 leading-relaxed">
              <li>
                Confirm you are logged into your <strong>Facebook Business admin account</strong> in
                this browser (keep two-factor authentication handy).
              </li>
              <li>
                Ensure this phone number is not tied to another WhatsApp provider or inactive
                Business Account.
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-amber-200/80 dark:border-amber-400/20 bg-amber-50/70 dark:bg-amber-500/10 p-3 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 shrink-0" />
              <span>If Keeping Your Existing WhatsApp Business App (Coexistence)</span>
            </div>
            <ul className="list-disc pl-5 space-y-1 text-[11.5px] text-amber-900/90 dark:text-amber-100 leading-relaxed">
              <li>Update WhatsApp Business App on your phone to the latest version.</li>
              <li>
                Confirm phone <strong>Settings &gt; Account &gt; Business Platform</strong> is empty
                (not linked to Meta Business Suite Inbox or another provider).
              </li>
              <li>Turn off Automatic Events and Automatic Labels before scanning the QR code.</li>
              <li>
                Review your chat history import option carefully during setup (Meta locks this
                choice after connecting).
              </li>
            </ul>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-500 dark:text-zinc-400">
          <span className="inline-flex items-center gap-1">
            <Info className="w-3.5 h-3.5" />
            <span>Supports Cloud API and App Coexistence</span>
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={launching}
              onClick={onConfirmLaunch}
              className="h-9 px-4 rounded-xl bg-[#008069] hover:bg-[#006c58] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              {launching ? 'Opening Meta...' : 'Continue to Meta Signup'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
