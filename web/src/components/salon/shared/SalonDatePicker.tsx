'use client';

import React, {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  useMemo,
  useCallback,
} from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { TAHOE_GLASS_MENU_SURFACE } from '@/components/shared/ToolbarCompactContext';

export interface SalonDatePickerProps {
  value?: string;
  defaultValue?: string;
  onChange?: (e: { target: { value: string } }) => void;
  onValueChange?: (value: string) => void;
  className?: string;
  popoverClassName?: string;
  placeholder?: string;
  min?: string;
  max?: string;
  disabled?: boolean;
  required?: boolean;
  allowClear?: boolean;
  showIcon?: boolean;
  leadingIcon?: React.ReactNode;
  align?: 'left' | 'center' | 'right';
  id?: string;
  name?: string;
  title?: string;
  getDateStatus?: (dateIso: string) => { isClosed?: boolean; isHalfDay?: boolean; label?: string } | null;
  disableClosedDates?: boolean;
  'aria-label'?: string;
  'aria-labelledby'?: string;
}

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;
const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

function parseIsoDate(iso?: string): { year: number; month: number; day: number } | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { year: y, month: m - 1, day: d };
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function formatDisplayDate(iso?: string, placeholder = 'dd-mm-yyyy'): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) return placeholder;
  return `${String(parsed.day).padStart(2, '0')}-${String(parsed.month + 1).padStart(2, '0')}-${parsed.year}`;
}

function getTodayIso(): string {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

function normalizeTriggerClass(cls?: string, isOpen = false): string {
  const base = (cls || '')
    .replace(/\b(md:|sm:|lg:|xl:)?block\b/g, (m, prefix) =>
      prefix ? `${prefix}flex` : 'flex'
    )
    .replace(
      /\b(?:dark:)?focus:(?:outline-none|ring-(?:0|1|2|indigo-\d+|sky-\d+|slate-\d+|teal-\d+(?:\/\d+)?|emerald-\d+|\[#008069\]|\[#00a884\])|border-(?:indigo-\d+|sky-\d+|slate-\d+|teal-\d+|emerald-\d+|\[#008069\]|\[#00a884\]))\b/g,
      ''
    )
    .replace(/\s+/g, ' ')
    .trim();
  const needsFlex = !/\b(inline-)?flex\b/.test(base);
  const focusClasses = isOpen
    ? 'ring-1 ring-slate-400 dark:ring-slate-500'
    : 'focus:outline-none focus:ring-1 focus:ring-slate-400 dark:focus:ring-slate-500';
  return `${needsFlex ? 'inline-flex ' : ''}items-center justify-between gap-2 text-left select-none tabular-nums [@media(pointer:coarse)]:min-h-[44px] ${base} ${focusClasses}`.trim();
}

export const SalonDatePicker: React.FC<SalonDatePickerProps> = ({
  value,
  defaultValue = '',
  onChange,
  onValueChange,
  className = '',
  popoverClassName = '',
  placeholder = 'dd-mm-yyyy',
  min,
  max,
  disabled = false,
  required = false,
  allowClear = true,
  showIcon = true,
  leadingIcon,
  align = 'left',
  id,
  name,
  title,
  getDateStatus,
  disableClosedDates = false,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
}) => {
  const [internalValue, setInternalValue] = useState<string>(defaultValue);
  const activeValue = value !== undefined ? value : internalValue;
  const parsedValue = useMemo(() => parseIsoDate(activeValue), [activeValue]);
  const todayIso = useMemo(() => getTodayIso(), []);
  const todayParsed = useMemo(() => parseIsoDate(todayIso)!, [todayIso]);
  const minParsed = useMemo(() => parseIsoDate(min), [min]);
  const maxParsed = useMemo(() => parseIsoDate(max), [max]);

  const [isOpen, setIsOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [viewMode, setViewMode] = useState<'days' | 'months' | 'years'>('days');
  const [viewYear, setViewYear] = useState<number>(
    () => parsedValue?.year ?? todayParsed.year
  );
  const [viewMonth, setViewMonth] = useState<number>(
    () => parsedValue?.month ?? todayParsed.month
  );
  const [popoverPosition, setPopoverPosition] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    maxHeight: number;
  } | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const updatePopoverPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vvW = window.visualViewport?.width || window.innerWidth;
    const vvH = window.visualViewport?.height || window.innerHeight;
    const vvOffsetTop = window.visualViewport?.offsetTop || 0;
    const popWidth = Math.min(282, vvW - 24);
    const estHeight = 336;
    const spaceBelow = vvH + vvOffsetTop - rect.bottom - 12;
    const spaceAbove = rect.top - vvOffsetTop - 12;

    let rawLeft = rect.left;
    if (align === 'right') {
      rawLeft = rect.right - popWidth;
    } else if (align === 'center') {
      rawLeft = rect.left + rect.width / 2 - popWidth / 2;
    }

    const left = Math.min(
      Math.max(12, rawLeft),
      Math.max(12, vvW - popWidth - 12)
    );

    if (spaceBelow < estHeight && spaceAbove > spaceBelow) {
      setPopoverPosition({
        bottom: window.innerHeight - rect.top + 6,
        left,
        maxHeight: Math.max(180, spaceAbove),
      });
    } else {
      setPopoverPosition({
        top: rect.bottom + 6,
        left,
        maxHeight: Math.max(180, spaceBelow),
      });
    }
  }, [align]);

  const openPopover = useCallback(() => {
    if (disabled) return;
    const preferredTarget =
      parsedValue &&
      (!min || activeValue >= min) &&
      (!max || activeValue <= max)
        ? parsedValue
        : parsedValue && min && activeValue < min && minParsed
        ? minParsed
        : parsedValue && max && activeValue > max && maxParsed
        ? maxParsed
        : min && todayIso < min && minParsed
        ? minParsed
        : max && todayIso > max && maxParsed
        ? maxParsed
        : todayParsed;
    setIsDark(
      Boolean(
        triggerRef.current?.closest('.dark') ||
          (typeof document !== 'undefined' && document.documentElement.classList.contains('dark'))
      )
    );
    setViewYear(preferredTarget.year);
    setViewMonth(preferredTarget.month);
    setViewMode('days');
    updatePopoverPosition();
    setIsOpen(true);
  }, [
    disabled,
    parsedValue,
    min,
    max,
    activeValue,
    todayIso,
    minParsed,
    maxParsed,
    todayParsed,
    updatePopoverPosition,
  ]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePopoverPosition();
  }, [isOpen, viewMode, viewMonth, viewYear, updatePopoverPosition]);

  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideClick = (event: MouseEvent | PointerEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };

    const handleScrollOrResize = (event: Event) => {
      if (
        popoverRef.current &&
        event.target instanceof Node &&
        popoverRef.current.contains(event.target)
      ) {
        return;
      }
      updatePopoverPosition();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handleOutsideClick, true);
    document.addEventListener('touchstart', handleOutsideClick, { capture: true, passive: true });
    document.addEventListener('mousedown', handleOutsideClick, true);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.visualViewport?.addEventListener('resize', handleScrollOrResize);
    window.visualViewport?.addEventListener('scroll', handleScrollOrResize);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handleOutsideClick, true);
      document.removeEventListener('touchstart', handleOutsideClick, true);
      document.removeEventListener('mousedown', handleOutsideClick, true);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.visualViewport?.removeEventListener('resize', handleScrollOrResize);
      window.visualViewport?.removeEventListener('scroll', handleScrollOrResize);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, updatePopoverPosition]);

  const selectDate = useCallback(
    (iso: string) => {
      if (iso) {
        if (min && iso < min) return;
        if (max && iso > max) return;
        if (disableClosedDates && getDateStatus?.(iso)?.isClosed) return;
      }
      if (value === undefined) {
        setInternalValue(iso);
      }
      onChange?.({ target: { value: iso } });
      onValueChange?.(iso);
      setIsOpen(false);
      triggerRef.current?.focus();
    },
    [value, min, max, disableClosedDates, getDateStatus, onChange, onValueChange]
  );

  const yearGridStart = Math.floor(viewYear / 12) * 12;

  const canGoPrev = useMemo(() => {
    if (!minParsed) return true;
    if (viewMode === 'years') return yearGridStart > minParsed.year;
    if (viewMode === 'months') return viewYear > minParsed.year;
    return viewYear > minParsed.year || (viewYear === minParsed.year && viewMonth > minParsed.month);
  }, [minParsed, viewMode, viewYear, viewMonth, yearGridStart]);

  const canGoNext = useMemo(() => {
    if (!maxParsed) return true;
    if (viewMode === 'years') return yearGridStart + 11 < maxParsed.year;
    if (viewMode === 'months') return viewYear < maxParsed.year;
    return viewYear < maxParsed.year || (viewYear === maxParsed.year && viewMonth < maxParsed.month);
  }, [maxParsed, viewMode, viewYear, viewMonth, yearGridStart]);

  const isTodayDisabled =
    Boolean(min && todayIso < min) ||
    Boolean(max && todayIso > max) ||
    Boolean(disableClosedDates && getDateStatus?.(todayIso)?.isClosed);

  const shiftMonth = (delta: number) => {
    if (viewMode === 'years') {
      setViewYear((y) => y + delta * 12);
      return;
    }
    if (viewMode === 'months') {
      setViewYear((y) => y + delta);
      return;
    }
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const dayCells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; iso?: string }> = [];

    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ day: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, iso: toIsoDate(viewYear, viewMonth, d) });
    }
    const trailing = (7 - (cells.length % 7)) % 7;
    for (let i = 0; i < trailing; i++) {
      cells.push({ day: null });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const displayText = formatDisplayDate(activeValue, placeholder);
  const isEmpty = !parsedValue;

  const triggerButton = (
    <button
      ref={triggerRef}
      id={id}
      name={name}
      type="button"
      data-salon-select="true"
      data-date-picker-trigger="true"
      disabled={disabled}
      title={title || (isEmpty ? undefined : displayText)}
      aria-label={ariaLabel || 'Choose date'}
      aria-labelledby={ariaLabelledBy}
      aria-haspopup="dialog"
      aria-expanded={isOpen}
      onClick={() => (isOpen ? setIsOpen(false) : openPopover())}
      className={normalizeTriggerClass(className, isOpen)}
    >
      <span className="inline-flex items-center gap-1.5 min-w-0">
        {leadingIcon}
        <span className={`truncate min-w-0 text-left ${isEmpty ? 'opacity-55' : ''}`}>
          {displayText}
        </span>
      </span>
      {showIcon && (
        <Calendar className="w-3.5 h-3.5 shrink-0 opacity-65 pointer-events-none" />
      )}
    </button>
  );

  const portalPopover =
    isOpen &&
    popoverPosition &&
    typeof document !== 'undefined' &&
    createPortal(
      <div className={isDark ? 'dark' : ''}>
        <div
          ref={popoverRef}
          role="dialog"
          data-tahoe-popover-child="true"
          aria-label={`Calendar, ${MONTH_NAMES[viewMonth]} ${viewYear}`}
          style={{
            position: 'fixed',
            ...(popoverPosition.top !== undefined
              ? { top: `${popoverPosition.top}px` }
              : {}),
            ...(popoverPosition.bottom !== undefined
              ? { bottom: `${popoverPosition.bottom}px` }
              : {}),
            left: `${popoverPosition.left}px`,
            width: 'min(282px, calc(100vw - 24px))',
            maxHeight: `${popoverPosition.maxHeight}px`,
          }}
          className={`z-[260] rounded-2xl p-3.5 overflow-y-auto overscroll-contain ${TAHOE_GLASS_MENU_SURFACE} text-slate-900 dark:text-white select-none animate-in fade-in zoom-in-95 duration-100 ${popoverClassName}`}
        >
          {/* Popover Header: Month Year >  < > */}
          <div className="flex items-center justify-between gap-2 pb-2.5">
            <button
              type="button"
              data-calendar-mode-toggle="true"
              onClick={() =>
                setViewMode((m) =>
                  m === 'days' ? 'months' : m === 'months' ? 'years' : 'days'
                )
              }
              className="inline-flex items-center gap-1 px-2 py-1 min-h-[28px] rounded-xl text-[13.5px] font-semibold text-slate-900 dark:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/12 transition cursor-pointer"
            >
              <span>
                {viewMode === 'days'
                  ? `${MONTH_NAMES[viewMonth]} ${viewYear}`
                  : viewMode === 'months'
                  ? `${viewYear}`
                  : `${yearGridStart}–${yearGridStart + 11}`}
              </span>
              {viewMode === 'years' ? (
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 stroke-[2.2]" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 stroke-[2.2]" />
              )}
            </button>

            <div className="flex items-center gap-0.5">
              <button
                type="button"
                disabled={!canGoPrev}
                onClick={() => shiftMonth(-1)}
                aria-label={
                  viewMode === 'days'
                    ? 'Previous month'
                    : viewMode === 'months'
                    ? 'Previous year'
                    : 'Previous 12 years'
                }
                className="tahoe-touch-target relative w-7 h-7 flex items-center justify-center rounded-full text-slate-700 dark:text-zinc-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/12 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4 stroke-[2.2]" />
              </button>
              <button
                type="button"
                disabled={!canGoNext}
                onClick={() => shiftMonth(1)}
                aria-label={
                  viewMode === 'days'
                    ? 'Next month'
                    : viewMode === 'months'
                    ? 'Next year'
                    : 'Next 12 years'
                }
                className="tahoe-touch-target relative w-7 h-7 flex items-center justify-center rounded-full text-slate-700 dark:text-zinc-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/12 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
              >
                <ChevronRight className="w-4 h-4 stroke-[2.2]" />
              </button>
            </div>
          </div>

          {viewMode === 'years' ? (
            <div className="grid grid-cols-3 gap-1.5 py-1">
              {Array.from({ length: 12 }, (_, idx) => yearGridStart + idx).map((yr) => {
                const isSelectedYear = yr === viewYear;
                const isYearDisabled =
                  Boolean(minParsed && yr < minParsed.year) ||
                  Boolean(maxParsed && yr > maxParsed.year);
                return (
                  <button
                    key={yr}
                    type="button"
                    disabled={isYearDisabled}
                    onClick={() => {
                      setViewYear(yr);
                      setViewMode('months');
                    }}
                    className={`h-9 rounded-xl text-[13px] font-medium tabular-nums transition ${
                      isYearDisabled
                        ? 'text-slate-300 dark:text-white/25 cursor-not-allowed'
                        : isSelectedYear
                        ? 'bg-[#0f766e] dark:bg-teal-500 text-white font-semibold shadow-2xs cursor-pointer'
                        : 'text-slate-800 dark:text-white/90 hover:bg-slate-900/[0.06] dark:hover:bg-white/12 cursor-pointer'
                    }`}
                  >
                    {yr}
                  </button>
                );
              })}
            </div>
          ) : viewMode === 'months' ? (
            <div className="grid grid-cols-3 gap-1.5 py-1">
              {SHORT_MONTHS.map((mLabel, mIdx) => {
                const isCurrentMonth =
                  mIdx === viewMonth &&
                  (!parsedValue || parsedValue.year === viewYear);
                const isMonthDisabled =
                  Boolean(
                    minParsed &&
                      (viewYear < minParsed.year ||
                        (viewYear === minParsed.year && mIdx < minParsed.month))
                  ) ||
                  Boolean(
                    maxParsed &&
                      (viewYear > maxParsed.year ||
                        (viewYear === maxParsed.year && mIdx > maxParsed.month))
                  );
                return (
                  <button
                    key={mLabel}
                    type="button"
                    disabled={isMonthDisabled}
                    onClick={() => {
                      setViewMonth(mIdx);
                      setViewMode('days');
                    }}
                    className={`h-9 rounded-xl text-[13px] font-medium transition ${
                      isMonthDisabled
                        ? 'text-slate-300 dark:text-white/25 cursor-not-allowed'
                        : isCurrentMonth
                        ? 'bg-[#0f766e] dark:bg-teal-500 text-white font-semibold shadow-2xs cursor-pointer'
                        : 'text-slate-800 dark:text-white/90 hover:bg-slate-900/[0.06] dark:hover:bg-white/12 cursor-pointer'
                    }`}
                  >
                    {mLabel}
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              {/* Weekday Strip */}
              <div className="grid grid-cols-7 pb-1.5">
                {WEEKDAYS.map((dayName) => (
                  <div
                    key={dayName}
                    className="text-center text-[10px] font-semibold tracking-wider text-slate-500 dark:text-white/50"
                  >
                    {dayName}
                  </div>
                ))}
              </div>

              {/* Day Grid */}
              <div className="grid grid-cols-7 gap-y-0.5">
                {dayCells.map((cell, idx) => {
                  if (!cell.day || !cell.iso) {
                    return <div key={`empty-${idx}`} className="h-8" />;
                  }

                  const isSelected = cell.iso === activeValue;
                  const isToday = cell.iso === todayIso;
                  const dateStatus = getDateStatus?.(cell.iso) ?? null;
                  const isClosed = Boolean(dateStatus?.isClosed);
                  const isHalfDay = Boolean(dateStatus?.isHalfDay);
                  const isOutOfRange =
                    Boolean(min && cell.iso < min) ||
                    Boolean(max && cell.iso > max);
                  const isDisabled = isOutOfRange || (disableClosedDates && isClosed);

                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      disabled={isDisabled}
                      onClick={() => selectDate(cell.iso!)}
                      title={
                        isOutOfRange
                          ? 'Unavailable date'
                          : dateStatus?.label
                      }
                      aria-label={
                        dateStatus?.label
                          ? `${formatDisplayDate(cell.iso)} (${dateStatus.label})`
                          : formatDisplayDate(cell.iso)
                      }
                      aria-pressed={isSelected}
                      className={`w-9 h-9 sm:w-8 sm:h-8 mx-auto rounded-full flex items-center justify-center text-[13px] tabular-nums transition-colors ${
                        isOutOfRange
                          ? 'text-slate-300 dark:text-white/25 cursor-not-allowed'
                          : isClosed && disableClosedDates
                          ? 'bg-slate-200/75 dark:bg-white/[0.08] text-slate-400 dark:text-zinc-500 cursor-not-allowed'
                          : isSelected
                          ? 'bg-[#0f766e] dark:bg-teal-500 text-white font-semibold shadow-2xs cursor-pointer'
                          : isClosed
                          ? 'bg-slate-200/75 dark:bg-white/[0.08] text-slate-400 dark:text-zinc-500 hover:bg-slate-200 dark:hover:bg-white/[0.14] cursor-pointer'
                          : isHalfDay
                          ? 'bg-amber-500/12 dark:bg-amber-400/15 text-amber-800 dark:text-amber-200 hover:bg-amber-500/20 cursor-pointer'
                          : isToday
                          ? 'text-[#0f766e] dark:text-teal-300 font-semibold ring-1 ring-[#0f766e]/35 dark:ring-teal-400/40 hover:bg-slate-900/[0.06] dark:hover:bg-white/12 cursor-pointer'
                          : 'text-slate-900 dark:text-white/95 font-normal hover:bg-slate-900/[0.06] dark:hover:bg-white/12 cursor-pointer'
                      }`}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* Tahoe Footer Action Row: Today & Optional Clear */}
          <div className="mt-2.5 pt-2 border-t border-slate-200/75 dark:border-white/10 flex items-center justify-between gap-2 text-[11.5px]">
            <button
              type="button"
              disabled={isTodayDisabled}
              onClick={() => selectDate(todayIso)}
              className="tahoe-touch-target relative px-2 py-1 rounded-lg font-semibold text-[#0f766e] dark:text-teal-300 hover:bg-slate-900/[0.05] dark:hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
            >
              Today
            </button>
            {!required && allowClear && activeValue ? (
              <button
                type="button"
                onClick={() => selectDate('')}
                className="tahoe-touch-target relative px-2 py-1 rounded-lg font-medium text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-900/[0.05] dark:hover:bg-white/10 transition cursor-pointer"
              >
                Clear
              </button>
            ) : (
              <span className="text-[11px] text-slate-400 dark:text-zinc-500 tabular-nums pr-1">
                {formatDisplayDate(todayIso)}
              </span>
            )}
          </div>
        </div>
      </div>,
      document.body
    );

  if (required) {
    return (
      <div className="relative w-full">
        <input
          tabIndex={-1}
          data-salon-proxy-input="true"
          data-field-label={ariaLabel}
          required
          value={activeValue}
          onChange={() => {}}
          className="opacity-0 pointer-events-none absolute inset-0 w-full h-full -z-10"
        />
        {triggerButton}
        {portalPopover}
      </div>
    );
  }

  return (
    <>
      {triggerButton}
      {portalPopover}
    </>
  );
};

export default SalonDatePicker;
