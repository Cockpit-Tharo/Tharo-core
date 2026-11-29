'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';

export const RE_SURFACE =
  'rounded-2xl bg-white border border-slate-200/80 shadow-sm dark:bg-[#14161c]/95 dark:border-white/[0.08] dark:shadow-none';

export const RE_CARD =
  'rounded-2xl bg-white border border-slate-200/80 shadow-sm transition-colors dark:bg-[#181920]/95 dark:border-white/[0.08] dark:shadow-none';

export const RE_INPUT =
  'w-full px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 text-xs font-medium outline-none transition-colors focus:ring-1 focus:ring-slate-400/55 dark:focus:ring-white/25';

export const RE_LABEL =
  'block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1.5';

export const RE_PILL_BAR =
  'inline-flex flex-wrap items-center gap-1 p-[3px] rounded-xl salon-tahoe-track';

export const RE_PILL_ACTIVE =
  'salon-tahoe-thumb text-[#0f766e] dark:text-teal-300 font-semibold';

export const RE_PILL_IDLE =
  'text-slate-600 hover:text-slate-900 dark:text-white/65 dark:hover:text-white';

export const RE_BTN_PRIMARY =
  'inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 sm:h-8 px-3.5 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold shadow-2xs transition-colors disabled:opacity-50 disabled:pointer-events-none cursor-pointer';

export const RE_BTN_SECONDARY =
  'inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 sm:h-8 px-3.5 rounded-xl bg-white/85 hover:bg-white dark:bg-white/[0.06] dark:hover:bg-white/[0.12] border border-slate-200/85 dark:border-white/12 text-slate-700 dark:text-zinc-200 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer';

export interface ReToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
}

export function useReToast() {
  const [toast, setToast] = useState<ReToastMessage | null>(null);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = Date.now();
    setToast({ id, type, message });
  }, []);

  const clearToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(timer);
  }, [toast]);

  return { toast, showToast, clearToast };
}

export function ReToastBanner({
  toast,
  onClose
}: {
  toast: ReToastMessage | null;
  onClose: () => void;
}) {
  if (!toast) return null;

  const icon =
    toast.type === 'error' ? (
      <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
    ) : toast.type === 'info' ? (
      <Info className="w-4 h-4 text-sky-500 shrink-0" />
    ) : (
      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
    );

  const borderClass =
    toast.type === 'error'
      ? 'border-rose-300 dark:border-rose-500/40'
      : toast.type === 'info'
      ? 'border-sky-300 dark:border-sky-500/40'
      : 'border-emerald-300 dark:border-emerald-500/40';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-5 right-5 z-[110] max-w-sm flex items-center gap-2.5 px-4 py-3 rounded-2xl border shadow-xl backdrop-blur-md bg-white/95 text-slate-900 dark:bg-[#141418]/95 dark:text-zinc-100 animate-in fade-in duration-150 ${borderClass}`}
    >
      {icon}
      <p className="text-xs font-semibold leading-snug flex-1">{toast.message}</p>
      <button
        type="button"
        onClick={onClose}
        aria-label="Dismiss notification"
        className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-zinc-200 cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

export function ReModal({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-xl',
  children,
  footer
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-tahoe-tooltip-scope="true"
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/[0.08] dark:bg-black/[0.2] animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidthClass} max-h-[88dvh] sm:max-h-[90vh] flex flex-col rounded-t-[24px] sm:rounded-2xl salon-liquid-glass text-slate-900 dark:text-zinc-100 overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0`}
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-200/50 dark:border-white/[0.06]">
          <div className="min-w-0">
            <h3 className="text-[15px] sm:text-sm font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 whitespace-normal break-words leading-snug tabular-nums">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            data-tahoe-tooltip="Close"
            className="relative w-7 h-7 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-black/5 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0 after:content-[''] after:absolute after:-inset-2 md:after:hidden"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto flex-1 space-y-4 [scrollbar-width:thin]">{children}</div>
        {footer && (
          <div className="px-5 py-3.5 border-t border-slate-200/50 dark:border-white/[0.06] bg-transparent flex flex-wrap items-center justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function ReConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  destructive = false,
  loading = false,
  anchorEl = null,
  anchorRect = null,
  onConfirm,
  onCancel
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  anchorEl?: HTMLElement | null;
  anchorRect?: DOMRect | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <TahoeConfirmPopover
      open={open}
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      tone={destructive ? 'danger' : 'primary'}
      accentTheme="emerald"
      isBusy={loading}
      anchorEl={anchorEl}
      anchorRect={anchorRect}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}

export function ReEmptyState({
  icon,
  title,
  description,
  action
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className={`${RE_SURFACE} p-10 text-center flex flex-col items-center justify-center gap-3`}>
      <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-white/[0.05] text-slate-400 dark:text-zinc-400 flex items-center justify-center">
        {icon}
      </div>
      <div className="max-w-sm">
        <p className="text-sm font-bold text-slate-800 dark:text-zinc-100">{title}</p>
        <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">{description}</p>
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
