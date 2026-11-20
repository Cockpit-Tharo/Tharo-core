'use client';

import React, { useEffect } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';

interface SalonConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  isBusy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * macOS Tahoe / Liquid Glass inline confirmation dialog replacing browser native confirm().
 */
export const SalonConfirmDialog: React.FC<SalonConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  isBusy = false,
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
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 backdrop-blur-xs p-4"
            onClick={() => !isBusy && onCancel()}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border border-slate-200/85 dark:border-white/15 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl shadow-2xl overflow-hidden"
            >
              <div className="p-5">
                <div className="flex items-start gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      tone === 'danger'
                        ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                        : 'bg-teal-500/10 text-teal-700 dark:text-teal-400'
                    }`}
                  >
                    <AlertCircle className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                      {title}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                      {description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 mt-5 pt-3.5 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={onCancel}
                    className="h-8.5 px-3.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer disabled:opacity-50"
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
                        : 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700'
                    }`}
                  >
                    {isBusy ? 'Processing...' : confirmLabel}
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

interface SalonNoticeToastProps {
  notice: { id?: string; message: string; tone?: 'info' | 'success' | 'error' } | null;
  onDismiss: () => void;
}

/**
 * Compact Liquid Glass notice callout replacing blocking browser alert() dialogs.
 */
export const SalonNoticeToast: React.FC<SalonNoticeToastProps> = ({ notice, onDismiss }) => {
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(onDismiss, 4200);
    return () => window.clearTimeout(t);
  }, [notice, onDismiss]);

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {notice && (
          <motion.div
            key={notice.id || notice.message}
            initial={{ opacity: 0, y: -10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.16 }}
            role="status"
            className="fixed top-4 right-4 z-50 max-w-sm rounded-2xl border border-slate-200/85 dark:border-white/15 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl px-3.5 py-2.5 shadow-xl flex items-center gap-2.5"
          >
            {notice.tone === 'error' ? (
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            )}
            <p className="text-xs font-medium text-slate-800 dark:text-slate-100 leading-snug flex-1">
              {notice.message}
            </p>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss message"
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};
