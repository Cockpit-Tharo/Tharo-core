'use client';

import React from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';

interface DentalConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  isBusy?: boolean;
  anchorEl?: HTMLElement | null;
  anchorRect?: DOMRect | null;
  children?: React.ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * macOS 26 Tahoe anchored Liquid Glass confirmation popover for Clinic OS.
 */
export const DentalConfirmDialog: React.FC<DentalConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  isBusy = false,
  anchorEl = null,
  anchorRect = null,
  children,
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
    rootClassName="dental-os-root"
    onConfirm={onConfirm}
    onCancel={onCancel}
  >
    {children}
  </TahoeConfirmPopover>
);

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
