'use client';

import React, { useEffect, useState } from 'react';
import { Check, ChevronDown, Printer, X } from 'lucide-react';
import {
  HOSPITALITY_COLUMN_DESCRIPTIONS,
  HOSPITALITY_ROW_SCOPE_OPTIONS,
  HospitalityColumnsConfig,
  HospitalityRowScope,
} from '@/weds/lib/hospitalityConfig';

export type HotelPrintPreset = 'default' | 'kyc_frontdesk' | 'hamper_keys' | 'custom';

export interface HotelPrintPreferences {
  scope: 'current' | HospitalityRowScope;
  preset: HotelPrintPreset;
  columns: HospitalityColumnsConfig;
  includeSignatureLine: boolean;
}

interface HotelDeskPrintModalProps {
  open: boolean;
  nightMode: boolean;
  hotelName: string;
  allowedColumns: HospitalityColumnsConfig;
  prefs: HotelPrintPreferences;
  roomCountForSelection: number;
  onChangePrefs: (next: HotelPrintPreferences) => void;
  onClose: () => void;
  onConfirmPrint: () => void;
}

const PRESET_OPTIONS: Array<{ value: HotelPrintPreset; label: string; hint: string }> = [
  { value: 'default', label: 'Planner Default', hint: 'Matches live desk columns' },
  { value: 'kyc_frontdesk', label: 'Reception & KYC', hint: 'Rooms, guests, dates & ID status' },
  { value: 'hamper_keys', label: 'Hampers & Keys', hint: 'Arrival hospitality & key checklist' },
  { value: 'custom', label: 'Custom', hint: 'Pick columns yourself' },
];

export function buildColumnsForPrintPreset(
  preset: HotelPrintPreset,
  allowed: HospitalityColumnsConfig
): HospitalityColumnsConfig {
  if (preset === 'kyc_frontdesk') {
    return {
      roomDetails: allowed.roomDetails,
      guestDetails: allowed.guestDetails,
      stayAndArrival: allowed.stayAndArrival,
      welcomeHamper: false,
      hamperDetails: false,
      keyHandover: allowed.keyHandover,
      idProofKyc: allowed.idProofKyc,
      accessibility: allowed.accessibility,
      dietaryAndAllergy: false,
      departureFlight: false,
    };
  }
  if (preset === 'hamper_keys') {
    return {
      roomDetails: allowed.roomDetails,
      guestDetails: allowed.guestDetails,
      stayAndArrival: allowed.stayAndArrival,
      welcomeHamper: allowed.welcomeHamper,
      hamperDetails: allowed.hamperDetails,
      keyHandover: allowed.keyHandover,
      idProofKyc: false,
      accessibility: allowed.accessibility,
      dietaryAndAllergy: allowed.dietaryAndAllergy,
      departureFlight: false,
    };
  }
  return { ...allowed };
}

export function HotelDeskPrintModal({
  open,
  nightMode,
  hotelName,
  allowedColumns,
  prefs,
  roomCountForSelection,
  onChangePrefs,
  onClose,
  onConfirmPrint,
}: HotelDeskPrintModalProps) {
  const [showCustomCols, setShowCustomCols] = useState(false);

  useEffect(() => {
    if (!open) {
      setShowCustomCols(false);
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const surfaceCls = nightMode
    ? 'bg-[#14151a] border-white/[0.12] text-zinc-100'
    : 'bg-white border-slate-900/[0.12] text-slate-950';
  const mutedCls = nightMode ? 'text-zinc-400' : 'text-slate-600';
  const insetCls = nightMode
    ? 'bg-[#1c1c22] border-white/[0.08]'
    : 'bg-[#f8f9fb] border-slate-900/[0.09]';

  const plannerAllowedList = HOSPITALITY_COLUMN_DESCRIPTIONS.filter(
    (col) => allowedColumns[col.key]
  );
  const activePrintColCount = plannerAllowedList.filter((col) => prefs.columns[col.key]).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/[0.38] p-0 sm:p-4 print:hidden"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="hotel-desk-print-modal-title"
        className={`w-full sm:max-w-[480px] max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain rounded-t-2xl sm:rounded-2xl border shadow-2xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-5 ${surfaceCls}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="hotel-desk-print-modal-title" className="text-base font-bold tracking-tight">
              Print Check-In Sheet
            </h2>
            <p className={`text-xs mt-0.5 ${mutedCls}`}>
              {hotelName} · Choose rows and columns for your printed sheet.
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

        {/* 1. Rows to Print */}
        <div className="space-y-2">
          <span className={`text-xs font-semibold block ${mutedCls}`}>1. Rows to Print</span>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onChangePrefs({ ...prefs, scope: 'current' })}
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold text-left transition-colors cursor-pointer ${
                prefs.scope === 'current'
                  ? 'border-teal-600 bg-teal-700/12 text-teal-800 dark:text-teal-200 dark:bg-teal-500/15'
                  : `${insetCls} hover:opacity-90`
              }`}
            >
              Current Screen Filter
            </button>
            {HOSPITALITY_ROW_SCOPE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangePrefs({ ...prefs, scope: opt.value })}
                className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold text-left transition-colors cursor-pointer ${
                  prefs.scope === opt.value
                    ? 'border-teal-600 bg-teal-700/12 text-teal-800 dark:text-teal-200 dark:bg-teal-500/15'
                    : `${insetCls} hover:opacity-90`
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* 2. Column Preset + Self-Configure */}
        <div className="space-y-2">
          <span className={`text-xs font-semibold block ${mutedCls}`}>2. Printed Columns</span>
          <div className="grid grid-cols-2 gap-1.5">
            {PRESET_OPTIONS.map((opt) => {
              const active = prefs.preset === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    if (opt.value === 'custom') {
                      setShowCustomCols(true);
                      onChangePrefs({ ...prefs, preset: 'custom' });
                    } else {
                      onChangePrefs({
                        ...prefs,
                        preset: opt.value,
                        columns: buildColumnsForPrintPreset(opt.value, allowedColumns),
                      });
                    }
                  }}
                  className={`min-h-[48px] px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-teal-600 bg-teal-700/12 text-teal-800 dark:text-teal-200 dark:bg-teal-500/15'
                      : `${insetCls} hover:opacity-90`
                  }`}
                >
                  <div className="text-xs font-semibold flex items-center justify-between gap-1">
                    <span>{opt.label}</span>
                    {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </div>
                  <div className={`text-[10.5px] mt-0.5 ${mutedCls}`}>{opt.hint}</div>
                </button>
              );
            })}
          </div>

          <div className={`rounded-xl border p-3 space-y-2 ${insetCls}`}>
            <button
              type="button"
              onClick={() => setShowCustomCols((v) => !v)}
              className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <div>
                <span className="text-xs font-semibold block">Customize Columns for This Print</span>
                <span className={`text-[11px] block ${mutedCls}`}>
                  {activePrintColCount} of {plannerAllowedList.length} planner-enabled sections selected
                </span>
              </div>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${showCustomCols ? 'rotate-180' : ''} ${mutedCls}`}
              />
            </button>

            {showCustomCols && (
              <div className={`pt-2 border-t space-y-1.5 ${nightMode ? 'border-white/10' : 'border-slate-200'}`}>
                {plannerAllowedList.map((col) => (
                  <label
                    key={col.key}
                    className="flex items-center justify-between gap-3 py-1 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <span className="text-xs font-semibold block">{col.label}</span>
                      <span className={`text-[10.5px] block ${mutedCls}`}>{col.hint}</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(prefs.columns[col.key])}
                      onChange={(e) =>
                        onChangePrefs({
                          ...prefs,
                          preset: 'custom',
                          columns: { ...prefs.columns, [col.key]: e.target.checked },
                        })
                      }
                      className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                    />
                  </label>
                ))}
              </div>
            )}
          </div>

          <label className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 cursor-pointer ${insetCls}`}>
            <div>
              <span className="text-xs font-semibold block">Include Guest Signature Box</span>
              <span className={`text-[10.5px] block ${mutedCls}`}>
                Adds a blank sign-off column on paper for physical key handover
              </span>
            </div>
            <input
              type="checkbox"
              checked={prefs.includeSignatureLine}
              onChange={(e) =>
                onChangePrefs({ ...prefs, includeSignatureLine: e.target.checked })
              }
              className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
            />
          </label>
        </div>

        {/* Preview Summary */}
        <div className={`rounded-xl border px-3 py-2 text-[11px] flex items-center justify-between gap-2 tabular-nums ${insetCls} ${mutedCls}`}>
          <span>
            Printing <strong className={nightMode ? 'text-white' : 'text-slate-900'}>{roomCountForSelection}</strong>{' '}
            rooms · <strong>{activePrintColCount}</strong> sections
          </span>
          <span>Landscape A4/Letter recommended</span>
        </div>

        <div className={`flex items-center justify-end gap-2 pt-2 border-t ${nightMode ? 'border-white/10' : 'border-slate-200'}`}>
          <button
            type="button"
            onClick={onClose}
            className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold cursor-pointer ${
              nightMode
                ? 'bg-[#24242b] border-white/12 text-zinc-200 hover:bg-white/10'
                : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
            }`}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={activePrintColCount === 0}
            onClick={onConfirmPrint}
            className="min-h-[44px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Check-In Sheet</span>
          </button>
        </div>
      </div>
    </div>
  );
}
