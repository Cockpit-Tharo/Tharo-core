'use client';

import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

export interface GuestBottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: 'md' | 'lg' | 'xl';
  hasUnsavedChanges?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
  ariaLabel?: string;
}

/**
 * Shared consumer-luxury modal bottom sheet (mobile-anchored) / centered dialog (sm+)
 * following Apple HIG sheets/modality rules: 1 sheet at a time, 100dvh safe-area sticky footer,
 * >= 44px Close hit target, zero backdrop blur, and optional unsaved-edits guard.
 */
export function GuestBottomSheet({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = 'lg',
  hasUnsavedChanges = false,
  footer,
  children,
  ariaLabel,
}: GuestBottomSheetProps) {
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => {
    if (!open) {
      setConfirmDiscard(false);
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (hasUnsavedChanges && !confirmDiscard) {
          setConfirmDiscard(true);
        } else {
          setConfirmDiscard(false);
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, hasUnsavedChanges, confirmDiscard, onClose]);

  if (!open) return null;

  const requestClose = () => {
    if (hasUnsavedChanges && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    setConfirmDiscard(false);
    onClose();
  };

  const widthClass =
    maxWidth === 'md' ? 'sm:max-w-md' : maxWidth === 'xl' ? 'sm:max-w-xl' : 'sm:max-w-lg';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel || title}
      onClick={requestClose}
      className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${widthClass} max-h-[92dvh] sm:max-h-[88dvh] flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-[color:var(--wed-bg)] border-t sm:border border-[color:var(--wed-accent)]/35 shadow-2xl overflow-hidden text-[color:var(--wed-ink)]`}
      >
        {/* Mobile grabber handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-[color:var(--wed-muted-ink)]/30" />
        </div>

        {/* Sticky Sheet Header */}
        <div className="px-4 sm:px-5 pt-2.5 sm:pt-4 pb-3 border-b border-[color:var(--wed-accent)]/20 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0 flex-1 space-y-0.5">
            <h3 className="weds-editorial-heading text-lg sm:text-xl font-semibold text-[color:var(--wed-ink)] leading-snug">
              {title}
            </h3>
            {subtitle && (
              <p className="text-sm text-[color:var(--wed-muted-ink)] leading-snug">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label={`Close ${title}`}
            className="min-w-[44px] min-h-[44px] rounded-full border border-[color:var(--wed-accent)]/30 bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] inline-flex items-center justify-center shrink-0 cursor-pointer hover:bg-[color:var(--wed-accent)]/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Unsaved edits confirmation strip */}
        {confirmDiscard && (
          <div className="px-4 sm:px-5 py-3 bg-[color:var(--wed-badge-warn-bg)] border-b border-[color:var(--wed-accent)]/30 flex flex-wrap items-center justify-between gap-3 shrink-0 text-[color:var(--wed-badge-warn-ink)]">
            <p className="text-sm font-medium leading-snug">
              You have unsaved changes. Discard them?
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-bg)] text-sm font-semibold text-[color:var(--wed-ink)] cursor-pointer"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscard(false);
                  onClose();
                }}
                className="min-h-[44px] px-4 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold cursor-pointer"
              >
                Discard
              </button>
            </div>
          </div>
        )}

        {/* Scrollable Sheet Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-4">
          {children}
        </div>

        {/* Safe-area Sticky Footer */}
        {footer && (
          <div className="px-4 sm:px-5 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-[color:var(--wed-accent)]/20 bg-[color:var(--wed-surface)]/95 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
