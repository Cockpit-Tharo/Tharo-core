'use client';

import React, { useEffect, useRef } from 'react';
import { Loader2 } from 'lucide-react';
import { TahoeAnchoredPopover, type TahoePopoverPlacement } from './TahoeAnchoredPopover';

export interface TahoeConfirmPopoverProps {
  open: boolean;
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning' | 'primary' | 'success';
  accentTheme?: 'teal' | 'emerald';
  isBusy?: boolean;
  anchorEl?: HTMLElement | null;
  anchorRect?: DOMRect | null;
  preferredPlacement?: TahoePopoverPlacement;
  rootClassName?: string;
  children?: React.ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * macOS 26 Tahoe anchored confirmation popover (desktop/tablet) + unblurred
 * bottom action sheet (< 640px). Zero full-screen backdrop blur or dimming.
 */
export const TahoeConfirmPopover: React.FC<TahoeConfirmPopoverProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  accentTheme = 'teal',
  isBusy = false,
  anchorEl = null,
  anchorRect = null,
  preferredPlacement = 'auto',
  rootClassName = '',
  children,
  onConfirm,
  onCancel,
}) => {
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    if (tone === 'danger' || tone === 'warning') {
      const raf = window.requestAnimationFrame(() => {
        cancelBtnRef.current?.focus({ preventScroll: true });
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [open, tone]);

  const confirmBtnClass = (() => {
    switch (tone) {
      case 'danger':
        return 'bg-rose-600 hover:bg-rose-700 text-white';
      case 'warning':
        return 'bg-amber-600 hover:bg-amber-700 text-white';
      case 'success':
        return 'bg-emerald-600 hover:bg-emerald-700 text-white';
      default:
        return accentTheme === 'emerald'
          ? 'bg-[#008069] hover:bg-[#006e5a] text-white'
          : 'bg-[#0f766e] hover:bg-[#0d645e] dark:bg-teal-600 dark:hover:bg-teal-700 text-white';
    }
  })();

  return (
    <TahoeAnchoredPopover
      open={open}
      onClose={() => {
        if (!isBusy) onCancel();
      }}
      anchorEl={anchorEl}
      anchorRect={anchorRect}
      preferredPlacement={preferredPlacement}
      width={328}
      maxHeight={420}
      mobileMode="sheet"
      showArrow={Boolean(anchorEl || anchorRect)}
      closeOnOutsideClick={!isBusy}
      closeOnEscape={!isBusy}
      zIndex={280}
      ariaLabel={title}
      role="alertdialog"
      rootClassName={rootClassName}
    >
      <div className="p-4 space-y-3">
        <div className="space-y-1">
          <h4 className="text-[13.5px] font-semibold text-slate-900 dark:text-white leading-snug">
            {title}
          </h4>
          {typeof description === 'string' ? (
            <p className="text-[12px] text-slate-600 dark:text-zinc-300 leading-relaxed">
              {description}
            </p>
          ) : (
            <div className="text-[12px] text-slate-600 dark:text-zinc-300 leading-relaxed">
              {description}
            </div>
          )}
        </div>

        {children}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200/70 dark:border-white/10">
          <button
            ref={cancelBtnRef}
            type="button"
            disabled={isBusy}
            onClick={onCancel}
            className="min-h-[44px] sm:min-h-0 sm:h-8 px-3.5 rounded-xl text-xs font-semibold border border-slate-200/90 dark:border-white/12 bg-white/90 dark:bg-[#24242B] text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={onConfirm}
            className={`min-h-[44px] sm:min-h-0 sm:h-8 px-3.5 rounded-xl text-xs font-semibold shadow-2xs transition inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${confirmBtnClass}`}
          >
            {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
            <span>{isBusy ? 'Processing...' : confirmLabel}</span>
          </button>
        </div>
      </div>
    </TahoeAnchoredPopover>
  );
};
