'use client';

import React, { useMemo } from 'react';
import { SalonDatePicker } from './SalonDatePicker';
import { SalonFilterDisclosureSection } from './SalonToolbarPrimitives';

export type SalonDateFilterMode = 'all' | 'specific' | 'range' | 'fy';
export type SalonFyQuarter = 'full' | 'Q1' | 'Q2' | 'Q3' | 'Q4';

export interface SalonDateFilterState {
  mode: SalonDateFilterMode;
  specificDateIso: string;
  rangeStartIso: string;
  rangeEndIso: string;
  fyStartYear: number;
  fyQuarter: SalonFyQuarter;
}

export interface SalonDateWindow {
  startIso: string;
  endIso: string;
  summaryLabel: string;
}

export interface SalonFyOption {
  startYear: number;
  label: string;
  isCurrent: boolean;
}

/** Format a local Date or ISO timestamp into `YYYY-MM-DD`. */
export function toLocalIsoDateString(raw?: string | Date | null): string | null {
  if (!raw) return null;
  if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    return raw.trim();
  }
  const parsed = raw instanceof Date ? raw : new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
}

/** Return Indian fiscal start year (Apr -> Mar). */
export function getCurrentFyStartYear(now = new Date()): number {
  return now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
}

/** Build fiscal year options starting with the current FY. */
export function getSalonFinancialYearOptions(yearsCount = 4): SalonFyOption[] {
  const baseYear = getCurrentFyStartYear();
  return Array.from({ length: yearsCount }, (_, offset) => {
    const startYear = baseYear - offset;
    const endYrShort = String((startYear + 1) % 100).padStart(2, '0');
    return {
      startYear,
      label: `FY ${startYear}–${endYrShort}`,
      isCurrent: offset === 0,
    };
  });
}

/** Fresh default Date & Financial Year state anchored to local today. */
export function createDefaultSalonDateFilterState(): SalonDateFilterState {
  const now = new Date();
  const todayIso = toLocalIsoDateString(now) || '';
  const start = new Date(now);
  start.setDate(start.getDate() - 29);
  const thirtyDaysAgoIso = toLocalIsoDateString(start) || todayIso;
  return {
    mode: 'all',
    specificDateIso: todayIso,
    rangeStartIso: thirtyDaysAgoIso,
    rangeEndIso: todayIso,
    fyStartYear: getCurrentFyStartYear(now),
    fyQuarter: 'full',
  };
}

/** Resolve exact inclusive date bounds for an Indian Financial Year and optional quarter. */
export function resolveSalonFyDateWindow(
  fyStartYear: number,
  quarter: SalonFyQuarter
): { startIso: string; endIso: string; label: string } {
  const endYear = fyStartYear + 1;
  const fyShort = `FY ${fyStartYear}–${String(endYear % 100).padStart(2, '0')}`;
  if (quarter === 'Q1') {
    return { startIso: `${fyStartYear}-04-01`, endIso: `${fyStartYear}-06-30`, label: `${fyShort} · Q1` };
  }
  if (quarter === 'Q2') {
    return { startIso: `${fyStartYear}-07-01`, endIso: `${fyStartYear}-09-30`, label: `${fyShort} · Q2` };
  }
  if (quarter === 'Q3') {
    return { startIso: `${fyStartYear}-10-01`, endIso: `${fyStartYear}-12-31`, label: `${fyShort} · Q3` };
  }
  if (quarter === 'Q4') {
    return { startIso: `${endYear}-01-01`, endIso: `${endYear}-03-31`, label: `${fyShort} · Q4` };
  }
  return { startIso: `${fyStartYear}-04-01`, endIso: `${endYear}-03-31`, label: fyShort };
}

/** Compute inclusive active date bounds and summary label (`null` when `mode === 'all'`). */
export function resolveActiveSalonDateWindow(
  state: SalonDateFilterState
): SalonDateWindow | null {
  if (state.mode === 'all') return null;

  if (state.mode === 'specific') {
    const target = state.specificDateIso || toLocalIsoDateString(new Date()) || '';
    const parsed = target ? new Date(`${target}T00:00:00`) : null;
    const pretty =
      parsed && !Number.isNaN(parsed.getTime())
        ? parsed.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
        : target;
    return { startIso: target, endIso: target, summaryLabel: pretty };
  }

  if (state.mode === 'range') {
    const a = state.rangeStartIso || state.rangeEndIso;
    const b = state.rangeEndIso || state.rangeStartIso;
    const startIso = a <= b ? a : b;
    const endIso = a <= b ? b : a;
    const fmtShort = (iso: string) => {
      const d = new Date(`${iso}T00:00:00`);
      return Number.isNaN(d.getTime())
        ? iso
        : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    };
    return {
      startIso,
      endIso,
      summaryLabel:
        startIso === endIso ? fmtShort(startIso) : `${fmtShort(startIso)} – ${fmtShort(endIso)}`,
    };
  }

  const fyWin = resolveSalonFyDateWindow(state.fyStartYear, state.fyQuarter);
  return {
    startIso: fyWin.startIso,
    endIso: fyWin.endIso,
    summaryLabel: fyWin.label,
  };
}

/** Compare a record timestamp against inclusive `[startIso, endIso]` date bounds. */
export function matchesSalonDateWindow(
  rawDate: string | Date | null | undefined,
  windowBounds: { startIso: string; endIso: string } | null
): boolean {
  if (!windowBounds || !windowBounds.startIso || !windowBounds.endIso) return true;
  const iso = toLocalIsoDateString(rawDate);
  if (!iso) return false;
  return iso >= windowBounds.startIso && iso <= windowBounds.endIso;
}

export interface SalonDateFilterSectionProps {
  title?: string;
  state: SalonDateFilterState;
  onChange: (next: SalonDateFilterState) => void;
  isOpen: boolean;
  onToggle: () => void;
  getCountForWindow?: (windowBounds: { startIso: string; endIso: string } | null) => number;
  ariaLabelPrefix?: string;
}

const QUARTER_OPTIONS: ReadonlyArray<{
  id: SalonFyQuarter;
  label: string;
  title: string;
}> = [
  { id: 'full', label: 'Full', title: 'Full Financial Year (1 Apr – 31 Mar)' },
  { id: 'Q1', label: 'Q1', title: 'Q1 (Apr – Jun)' },
  { id: 'Q2', label: 'Q2', title: 'Q2 (Jul – Sep)' },
  { id: 'Q3', label: 'Q3', title: 'Q3 (Oct – Dec)' },
  { id: 'Q4', label: 'Q4', title: 'Q4 (Jan – Mar)' },
];

/**
 * Shared Date & Financial Year filter disclosure supporting All Dates, Specific Date,
 * Date Range, and Indian Fiscal Year (with Full/Q1–Q4 scope).
 */
export const SalonDateFilterSection: React.FC<SalonDateFilterSectionProps> = ({
  title = 'Date & Financial Year',
  state,
  onChange,
  isOpen,
  onToggle,
  getCountForWindow,
  ariaLabelPrefix = 'record',
}) => {
  const activeWindow = useMemo(() => resolveActiveSalonDateWindow(state), [state]);
  const fyOptions = useMemo(() => getSalonFinancialYearOptions(4), []);

  const todayIso = toLocalIsoDateString(new Date()) || state.specificDateIso;
  const yesterdayIso = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return toLocalIsoDateString(d) || state.specificDateIso;
  }, [state.specificDateIso]);

  const specificWindow = useMemo(
    () => ({ startIso: state.specificDateIso, endIso: state.specificDateIso }),
    [state.specificDateIso]
  );
  const rangeWindow = useMemo(
    () => ({
      startIso:
        state.rangeStartIso <= state.rangeEndIso ? state.rangeStartIso : state.rangeEndIso,
      endIso:
        state.rangeStartIso <= state.rangeEndIso ? state.rangeEndIso : state.rangeStartIso,
    }),
    [state.rangeStartIso, state.rangeEndIso]
  );
  const activeFyWindow = useMemo(
    () => resolveSalonFyDateWindow(state.fyStartYear, state.fyQuarter),
    [state.fyStartYear, state.fyQuarter]
  );

  const modeOptions: ReadonlyArray<{
    id: SalonDateFilterMode;
    label: string;
    count?: number;
  }> = [
    {
      id: 'all',
      label: 'All Dates',
      count: getCountForWindow ? getCountForWindow(null) : undefined,
    },
    {
      id: 'specific',
      label: 'Specific Date',
      count: getCountForWindow ? getCountForWindow(specificWindow) : undefined,
    },
    {
      id: 'range',
      label: 'Date Range',
      count: getCountForWindow ? getCountForWindow(rangeWindow) : undefined,
    },
    {
      id: 'fy',
      label: 'Financial Year',
      count: getCountForWindow ? getCountForWindow(activeFyWindow) : undefined,
    },
  ];

  return (
    <SalonFilterDisclosureSection
      title={title}
      summary={activeWindow ? activeWindow.summaryLabel : 'All Dates'}
      isOpen={isOpen}
      onToggle={onToggle}
    >
      <div className="space-y-0.5">
        {modeOptions.map((item) => {
          const active = state.mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange({ ...state, mode: item.id })}
              className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                active
                  ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
              }`}
            >
              <span className="truncate">{item.label}</span>
              {item.count !== undefined && (
                <span className="text-[11px] tabular-nums opacity-70">{item.count}</span>
              )}
            </button>
          );
        })}

        {state.mode === 'specific' && (
          <div className="mt-1.5 pt-2 px-1 space-y-2 border-t border-slate-200/70 dark:border-white/10">
            <div className="grid grid-cols-2 gap-1">
              {[
                { label: 'Today', iso: todayIso },
                { label: 'Yesterday', iso: yesterdayIso },
              ].map((preset) => {
                const isSelected = state.specificDateIso === preset.iso;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => onChange({ ...state, specificDateIso: preset.iso })}
                    className={`h-7 px-2 rounded-lg text-[11.5px] font-medium transition cursor-pointer ${
                      isSelected
                        ? 'bg-white dark:bg-white/[0.14] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
            <div className="space-y-1">
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 px-0.5">
                Select Date
              </span>
              <SalonDatePicker
                value={state.specificDateIso}
                onValueChange={(val) => {
                  if (val) onChange({ ...state, specificDateIso: val });
                }}
                aria-label={`Filter specific ${ariaLabelPrefix} date`}
                className="w-full h-8 px-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-[#181920]/80 text-[12px] font-medium text-slate-800 dark:text-slate-200 shadow-2xs"
              />
            </div>
          </div>
        )}

        {state.mode === 'range' && (
          <div className="mt-1.5 pt-2 px-1 space-y-2 border-t border-slate-200/70 dark:border-white/10">
            <div className="grid grid-cols-3 gap-1">
              {[
                { label: '7 Days', days: 7 },
                { label: '30 Days', days: 30 },
                { label: '90 Days', days: 90 },
              ].map((preset) => {
                const endIso = toLocalIsoDateString(new Date()) || state.rangeEndIso;
                const startD = new Date();
                startD.setDate(startD.getDate() - (preset.days - 1));
                const startIso = toLocalIsoDateString(startD) || state.rangeStartIso;
                const isSelected =
                  state.rangeStartIso === startIso && state.rangeEndIso === endIso;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...state,
                        rangeStartIso: startIso,
                        rangeEndIso: endIso,
                      })
                    }
                    className={`h-7 px-1.5 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                      isSelected
                        ? 'bg-white dark:bg-white/[0.14] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
            <div className="space-y-1.5">
              <div className="space-y-1">
                <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 px-0.5">
                  From Date
                </span>
                <SalonDatePicker
                  value={state.rangeStartIso}
                  max={state.rangeEndIso || undefined}
                  onValueChange={(val) => {
                    if (!val) return;
                    onChange({
                      ...state,
                      rangeStartIso: val,
                      rangeEndIso:
                        state.rangeEndIso && val > state.rangeEndIso ? val : state.rangeEndIso,
                    });
                  }}
                  aria-label={`Filter ${ariaLabelPrefix} range start date`}
                  className="w-full h-8 px-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-[#181920]/80 text-[12px] font-medium text-slate-800 dark:text-slate-200 shadow-2xs"
                />
              </div>
              <div className="space-y-1">
                <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 px-0.5">
                  To Date
                </span>
                <SalonDatePicker
                  value={state.rangeEndIso}
                  min={state.rangeStartIso || undefined}
                  onValueChange={(val) => {
                    if (!val) return;
                    onChange({
                      ...state,
                      rangeEndIso: val,
                      rangeStartIso:
                        state.rangeStartIso && val < state.rangeStartIso
                          ? val
                          : state.rangeStartIso,
                    });
                  }}
                  aria-label={`Filter ${ariaLabelPrefix} range end date`}
                  className="w-full h-8 px-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-[#181920]/80 text-[12px] font-medium text-slate-800 dark:text-slate-200 shadow-2xs"
                />
              </div>
            </div>
          </div>
        )}

        {state.mode === 'fy' && (
          <div className="mt-1.5 pt-2 px-1 space-y-2 border-t border-slate-200/70 dark:border-white/10">
            <div className="space-y-1">
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 px-0.5">
                Fiscal Year (Apr – Mar)
              </span>
              <div className="space-y-1">
                {fyOptions.map((fy) => {
                  const isSelected = state.fyStartYear === fy.startYear;
                  const fyWin = resolveSalonFyDateWindow(fy.startYear, state.fyQuarter);
                  const fyCount = getCountForWindow ? getCountForWindow(fyWin) : undefined;
                  return (
                    <button
                      key={fy.startYear}
                      type="button"
                      onClick={() => onChange({ ...state, fyStartYear: fy.startYear })}
                      className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                        isSelected
                          ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <span className="truncate">
                        {fy.label}
                        {fy.isCurrent ? ' (Current)' : ''}
                      </span>
                      {fyCount !== undefined && (
                        <span className="text-[11px] tabular-nums opacity-70">{fyCount}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1 pt-1">
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 px-0.5">
                Quarter Scope
              </span>
              <div className="grid grid-cols-5 gap-1">
                {QUARTER_OPTIONS.map((qOpt) => {
                  const isSelected = state.fyQuarter === qOpt.id;
                  return (
                    <button
                      key={qOpt.id}
                      type="button"
                      onClick={() => onChange({ ...state, fyQuarter: qOpt.id })}
                      className={`h-7 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                        isSelected
                          ? 'bg-white dark:bg-white/[0.14] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-white/[0.06]'
                      }`}
                      title={qOpt.title}
                    >
                      {qOpt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </SalonFilterDisclosureSection>
  );
};
