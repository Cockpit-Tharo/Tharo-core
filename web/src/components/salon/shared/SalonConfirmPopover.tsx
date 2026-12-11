'use client';

import React, { useEffect } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';

interface SalonConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  isBusy?: boolean;
  anchorEl?: HTMLElement | null;
  anchorRect?: DOMRect | null;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * macOS 26 Tahoe anchored Liquid Glass confirmation popover (replacing full-page blurred dialogs).
 */
export const SalonConfirmDialog: React.FC<SalonConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  isBusy = false,
  anchorEl = null,
  anchorRect = null,
  onConfirm,
  onCancel,
}) => (
  <TahoeConfirmPopover
    open={open}
    title={title}
    description={description}
    confirmLabel={confirmLabel}
    cancelLabel={cancelLabel}
    tone={tone}
    accentTheme="teal"
    isBusy={isBusy}
    anchorEl={anchorEl}
    anchorRect={anchorRect}
    onConfirm={onConfirm}
    onCancel={onCancel}
  />
);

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
            className="fixed top-[max(1rem,env(safe-area-inset-top))] left-[max(1rem,env(safe-area-inset-left))] right-[max(1rem,env(safe-area-inset-right))] sm:left-auto z-[130] sm:max-w-sm rounded-2xl salon-liquid-glass px-3.5 py-2.5 flex items-center gap-2.5"
          >
            {notice.tone === 'error' ? (
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            )}
            <p className="text-xs font-medium text-slate-800 dark:text-slate-100 leading-snug flex-1 min-w-0">
              {notice.message}
            </p>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss message"
              className="tahoe-touch-target p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};
