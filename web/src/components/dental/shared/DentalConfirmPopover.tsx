'use client';

import React, { useEffect } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { SHEET_SPRING } from './DentalMotionAndUI';

interface DentalConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  isBusy?: boolean;
  children?: React.ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * macOS Tahoe / Liquid Glass inline confirmation dialog replacing bespoke centered confirm overlays.
 */
export const DentalConfirmDialog: React.FC<DentalConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  isBusy = false,
  children,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBusy) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, isBusy, onCancel]);

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/25 backdrop-blur-xs p-4"
            onClick={() => !isBusy && onCancel()}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={title}
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={SHEET_SPRING}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl salon-liquid-glass overflow-hidden"
            >
              <div className="p-5 space-y-4">
                <div className="flex items-start gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      tone === 'danger'
                        ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                        : 'bg-teal-500/12 text-teal-700 dark:text-teal-400'
                    }`}
                  >
                    <AlertCircle className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                      {title}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 leading-relaxed">
                      {description}
                    </p>
                  </div>
                </div>

                {children}

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200/70 dark:border-white/10">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={onCancel}
                    className="h-8.5 px-3.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-white/12 bg-white dark:bg-[#24242B] text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-white/10 transition cursor-pointer disabled:opacity-50"
                  >
                    {cancelLabel}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={onConfirm}
                    className={`h-8.5 px-4 rounded-xl text-xs font-bold text-white shadow-2xs transition cursor-pointer disabled:opacity-50 ${
                      tone === 'danger'
                        ? 'bg-rose-600 hover:bg-rose-700'
                        : 'bg-[#0f766e] hover:bg-[#0d645e] dark:bg-teal-600 dark:hover:bg-teal-700'
                    }`}
                  >
                    {confirmLabel}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};

interface DentalNoticeToastProps {
  notice: { type: 'success' | 'error'; text: string } | null;
  onDismiss: () => void;
}

export const DentalNoticeToast: React.FC<DentalNoticeToastProps> = ({ notice, onDismiss }) => (
  <MotionConfig reducedMotion="user">
    <AnimatePresence>
      {notice && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.16 }}
          className={`mb-3 px-3.5 py-2.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 shrink-0 ${
            notice.type === 'success'
              ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {notice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span className="truncate">{notice.text}</span>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notification"
            className="p-0.5 rounded-md opacity-70 hover:opacity-100 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  </MotionConfig>
);
