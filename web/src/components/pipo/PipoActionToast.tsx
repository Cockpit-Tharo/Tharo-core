'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, RotateCcw, X, Sparkles, AlertCircle } from 'lucide-react';
import { apiClient } from '@/lib/api';

export interface PipoToastData {
  id: string;
  action: string;
  summary: string;
  undoToken?: string;
  affectedModel?: string;
  latencyMs?: number;
}

interface PipoActionToastProps {
  toast: PipoToastData | null;
  onDismiss: () => void;
  onUndoSuccess?: (message: string) => void;
}

export const PipoActionToast: React.FC<PipoActionToastProps> = ({
  toast,
  onDismiss,
  onUndoSuccess,
}) => {
  const [progress, setProgress] = useState(100);
  const [isUndoing, setIsUndoing] = useState(false);
  const [undoStatus, setUndoStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    setProgress(100);
    setUndoStatus(null);
    setIsUndoing(false);

    const duration = 6000; // 6 seconds display window
    const intervalTime = 50;
    const step = (intervalTime / duration) * 100;

    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev <= 0) {
          clearInterval(timer);
          onDismiss();
          return 0;
        }
        return prev - step;
      });
    }, intervalTime);

    return () => clearInterval(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;

  const handleUndo = async () => {
    if (!toast.undoToken || isUndoing) return;
    setIsUndoing(true);

    try {
      const res = await apiClient('/api/pipo/undo', {
        method: 'POST',
        body: JSON.stringify({ undoToken: toast.undoToken }),
      });

      if (res && res.success) {
        setUndoStatus('Action undone successfully');
        if (onUndoSuccess) onUndoSuccess(res.message);
        setTimeout(() => onDismiss(), 1500);
      } else {
        setUndoStatus(res.message || 'Failed to undo');
      }
    } catch (err: any) {
      setUndoStatus(err.message || 'Undo expired');
    } finally {
      setIsUndoing(false);
    }
  };

  return (
    <div className="fixed bottom-20 right-3 sm:right-6 xl:bottom-6 z-50 max-w-[calc(100vw-24px)] sm:max-w-md w-full animate-in fade-in slide-in-from-bottom-3 duration-200">
      <div className="relative overflow-hidden rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-2xl p-4 text-slate-900 dark:text-slate-100 backdrop-blur-md">
        {/* Animated Progress Countdown Bar */}
        <div
          className="absolute bottom-0 left-0 h-1 bg-gradient-to-r from-emerald-500 to-teal-500 transition-all ease-linear"
          style={{ width: `${progress}%` }}
        />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
              <CheckCircle2 className="w-5 h-5" />
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300/40">
                  Pipo Voice Action
                </span>
                {toast.latencyMs && (
                  <span className="text-[10px] text-slate-400 font-mono">
                    {toast.latencyMs}ms
                  </span>
                )}
              </div>

              <p className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                {toast.summary}
              </p>

              {undoStatus && (
                <div className="text-[11px] font-medium text-amber-600 dark:text-amber-400 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  <span>{undoStatus}</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {toast.undoToken && !undoStatus && (
              <button
                type="button"
                onClick={handleUndo}
                disabled={isUndoing}
                className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition flex items-center gap-1 cursor-pointer shadow-2xs disabled:opacity-50"
              >
                <RotateCcw className={`w-3 h-3 ${isUndoing ? 'animate-spin' : ''}`} />
                <span>{isUndoing ? 'Undoing...' : 'Undo'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss"
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
