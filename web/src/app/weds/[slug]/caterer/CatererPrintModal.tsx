'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Printer, X } from 'lucide-react';

export type PrintContentMode = 'all' | 'food' | 'drinks';

export interface PrintModalCeremonyOption {
  ceremonyId: string;
  title: string;
  venueName?: string;
  dateTimeFormatted?: string;
}

interface CatererPrintModalProps {
  open: boolean;
  nightMode: boolean;
  ceremonies: PrintModalCeremonyOption[];
  scope: 'all' | string;
  contentMode: PrintContentMode;
  onScopeChange: (next: 'all' | string) => void;
  onContentModeChange: (next: PrintContentMode) => void;
  onClose: () => void;
  onConfirmPrint: () => void;
}

const CONTENT_MODE_OPTIONS: Array<{ value: PrintContentMode; label: string; hint: string }> = [
  { value: 'all', label: 'All (Food & Drinks)', hint: 'Full kitchen & bar sheet' },
  { value: 'food', label: 'Food Only', hint: 'Meals & dietary counts only' },
  { value: 'drinks', label: 'Drinks & Bar Only', hint: 'Bar & beverage counts only' },
];

export function CatererPrintModal({
  open,
  nightMode,
  ceremonies,
  scope,
  contentMode,
  onScopeChange,
  onContentModeChange,
  onClose,
  onConfirmPrint,
}: CatererPrintModalProps) {
  const [cerPickerOpen, setCerPickerOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) {
      setCerPickerOpen(false);
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (cerPickerOpen) {
          setCerPickerOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, cerPickerOpen, onClose]);

  useEffect(() => {
    if (!cerPickerOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setCerPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [cerPickerOpen]);

  if (!open) return null;

  const isSingleScope = scope !== 'all';
  const activeCeremony = isSingleScope
    ? ceremonies.find((c) => String(c.ceremonyId) === String(scope)) || ceremonies[0] || null
    : null;

  const surfaceCls = nightMode
    ? 'bg-[#14151a] border-white/[0.12] text-zinc-100'
    : 'bg-white border-slate-900/[0.12] text-slate-950';
  const mutedCls = nightMode ? 'text-zinc-400' : 'text-slate-600';
  const insetCls = nightMode
    ? 'bg-[#1c1c22] border-white/[0.08]'
    : 'bg-[#f8f9fb] border-slate-900/[0.09]';

  const modeLabel =
    CONTENT_MODE_OPTIONS.find((o) => o.value === contentMode)?.label || 'All (Food & Drinks)';
  const scopeLabel = isSingleScope
    ? activeCeremony?.title || 'Single Ceremony'
    : 'All Ceremonies';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[2px] p-0 sm:p-4 print:hidden"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="caterer-print-modal-title"
        className={`caterer-modal-sheet w-full sm:max-w-[460px] max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain rounded-t-2xl sm:rounded-2xl border shadow-2xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-5 ${surfaceCls}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="caterer-print-modal-title" className="text-base font-bold tracking-tight">
              Print Kitchen Sheet
            </h2>
            <p className={`text-xs mt-0.5 ${mutedCls}`}>
              Choose ceremony scope and menu columns for the printed BEO sheet.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close print options"
            className={`min-w-[44px] min-h-[44px] w-11 h-11 -mr-2 -mt-2 rounded-xl inline-flex items-center justify-center transition-colors cursor-pointer ${
              nightMode ? 'hover:bg-white/[0.08] text-zinc-300' : 'hover:bg-slate-100 text-slate-600'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 1. Ceremony Scope Selector */}
        <div className="space-y-2">
          <span className={`text-xs font-semibold block ${mutedCls}`}>1. Ceremony Scope</span>
          <div className={`grid grid-cols-2 gap-1 p-1 rounded-xl border ${insetCls}`}>
            <button
              type="button"
              onClick={() => {
                setCerPickerOpen(false);
                onScopeChange('all');
              }}
              className={`min-h-[40px] px-3 rounded-[10px] text-xs font-semibold transition-all cursor-pointer ${
                !isSingleScope
                  ? nightMode
                    ? 'bg-[#2a2c35] text-white shadow-sm'
                    : 'bg-white text-slate-950 shadow-sm'
                  : nightMode
                    ? 'text-zinc-400 hover:text-zinc-200'
                    : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Ceremonies
            </button>
            <button
              type="button"
              disabled={ceremonies.length === 0}
              onClick={() => {
                if (!isSingleScope && ceremonies.length > 0) {
                  onScopeChange(String(ceremonies[0].ceremonyId));
                }
              }}
              className={`min-h-[40px] px-3 rounded-[10px] text-xs font-semibold transition-all cursor-pointer disabled:opacity-45 ${
                isSingleScope
                  ? nightMode
                    ? 'bg-[#2a2c35] text-white shadow-sm'
                    : 'bg-white text-slate-950 shadow-sm'
                  : nightMode
                    ? 'text-zinc-400 hover:text-zinc-200'
                    : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Single Ceremony
            </button>
          </div>

          {isSingleScope && ceremonies.length > 0 && (
            <div ref={pickerRef} className="relative pt-1">
              <button
                type="button"
                aria-expanded={cerPickerOpen}
                aria-label="Choose ceremony to print"
                onClick={() => setCerPickerOpen((v) => !v)}
                className={`w-full min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer transition-colors ${insetCls}`}
              >
                <span className="truncate text-left">
                  {activeCeremony?.title || 'Select Ceremony'}
                </span>
                <ChevronDown
                  className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                    cerPickerOpen ? 'rotate-180' : ''
                  } ${mutedCls}`}
                />
              </button>

              {cerPickerOpen && (
                <div
                  className={`caterer-popover-panel mt-1.5 rounded-2xl border p-1.5 max-h-[min(220px,32dvh)] overflow-y-auto overscroll-contain ${insetCls}`}
                >
                  {ceremonies.map((cer) => {
                    const selected = String(cer.ceremonyId) === String(activeCeremony?.ceremonyId);
                    return (
                      <button
                        key={cer.ceremonyId}
                        type="button"
                        onClick={() => {
                          onScopeChange(String(cer.ceremonyId));
                          setCerPickerOpen(false);
                        }}
                        className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                          selected
                            ? nightMode
                              ? 'bg-emerald-500/15 text-emerald-300 font-semibold'
                              : 'bg-teal-50 text-teal-800 font-semibold'
                            : nightMode
                              ? 'hover:bg-white/[0.06] text-zinc-200'
                              : 'hover:bg-slate-100 text-slate-800'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate">{cer.title}</div>
                          {(cer.venueName || cer.dateTimeFormatted) && (
                            <div className={`text-[11px] truncate ${mutedCls}`}>
                              {[cer.venueName, cer.dateTimeFormatted].filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </div>
                        {selected && <Check className="w-4 h-4 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 2. Menu Content Selector */}
        <div className="space-y-2">
          <span className={`text-xs font-semibold block ${mutedCls}`}>2. Menu Content</span>
          <div className="grid grid-cols-1 gap-2">
            {CONTENT_MODE_OPTIONS.map((opt) => {
              const selected = contentMode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onContentModeChange(opt.value)}
                  className={`min-h-[44px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    selected
                      ? nightMode
                        ? 'bg-emerald-500/14 border-emerald-400/50 text-emerald-200'
                        : 'bg-teal-50/80 border-teal-700/50 text-teal-950'
                      : nightMode
                        ? 'bg-[#1c1c22] border-white/[0.08] text-zinc-200 hover:bg-white/[0.06]'
                        : 'bg-[#f8f9fb] border-slate-900/[0.08] text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className={`text-[11px] ${mutedCls}`}>{opt.hint}</div>
                  </div>
                  <span
                    className={`w-5 h-5 rounded-full border inline-flex items-center justify-center shrink-0 ${
                      selected
                        ? nightMode
                          ? 'bg-emerald-400 border-emerald-400 text-zinc-950'
                          : 'bg-teal-700 border-teal-700 text-white'
                        : nightMode
                          ? 'border-white/20'
                          : 'border-slate-300'
                    }`}
                  >
                    {selected && <Check className="w-3 h-3" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Print Summary & Action */}
        <div
          className={`rounded-xl border px-3 py-2 text-[11.5px] font-medium ${insetCls} ${mutedCls}`}
        >
          Ready to print: <strong className={nightMode ? 'text-zinc-100' : 'text-slate-900'}>{scopeLabel} · {modeLabel}</strong>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
              nightMode
                ? 'bg-[#1c1c22] hover:bg-white/[0.08] border-white/[0.12] text-zinc-200'
                : 'bg-white hover:bg-slate-100 border-slate-900/[0.12] text-slate-800'
            }`}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirmPrint}
            className="min-h-[44px] px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4 shrink-0" />
            <span>Print Sheet</span>
          </button>
        </div>
      </div>
    </div>
  );
}
