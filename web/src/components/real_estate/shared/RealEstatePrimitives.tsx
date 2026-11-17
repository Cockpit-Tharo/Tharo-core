'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, Loader2 } from 'lucide-react';

export const RE_SURFACE =
  'rounded-2xl bg-white border border-slate-200/80 shadow-sm dark:bg-[#121216]/90 dark:border-white/[0.08] dark:shadow-none';

export const RE_CARD =
  'rounded-2xl bg-white border border-slate-200/80 shadow-sm transition-colors dark:bg-[#18181d]/90 dark:border-white/[0.08] dark:shadow-none';

export const RE_INPUT =
  'w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 text-xs font-medium outline-none transition-colors focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:bg-[#0d0e11] dark:border-white/[0.09] dark:text-zinc-100 dark:placeholder:text-zinc-500';

export const RE_LABEL =
  'block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1';

export const RE_PILL_BAR =
  'inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100/90 border border-slate-200/70 dark:bg-[#121216] dark:border-white/[0.08]';

export const RE_PILL_ACTIVE =
  'bg-white text-emerald-600 shadow-sm dark:bg-[#232329] dark:text-emerald-400';

export const RE_PILL_IDLE =
  'text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200';

export const RE_BTN_PRIMARY =
  'inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white text-xs font-bold shadow-sm transition-all disabled:opacity-50 disabled:pointer-events-none cursor-pointer';

export const RE_BTN_SECONDARY =
  'inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold transition-all dark:bg-[#18181d] dark:hover:bg-[#222228] dark:border-white/[0.09] dark:text-zinc-200 cursor-pointer';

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
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidthClass} max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/[0.1] dark:bg-[#121216] text-slate-900 dark:text-zinc-100 overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-200/80 dark:border-white/[0.08]">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">{title}</h3>
            {subtitle && (
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto flex-1 space-y-4">{children}</div>
        {footer && (
          <div className="px-5 py-3.5 border-t border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#16161b] flex flex-wrap items-center justify-end gap-2">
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
  onConfirm,
  onCancel
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <ReModal
      open={open}
      onClose={onCancel}
      title={title}
      maxWidthClass="max-w-md"
      footer={
        <>
          <button type="button" onClick={onCancel} className={RE_BTN_SECONDARY} disabled={loading}>
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white transition-all cursor-pointer disabled:opacity-50 ${
              destructive
                ? 'bg-rose-600 hover:bg-rose-500'
                : 'bg-emerald-600 hover:bg-emerald-500'
            }`}
          >
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {confirmLabel}
          </button>
        </>
      }
    >
      <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">{description}</p>
    </ReModal>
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
