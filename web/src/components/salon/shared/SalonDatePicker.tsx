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
  showIcon?: boolean;
  leadingIcon?: React.ReactNode;
  align?: 'left' | 'center' | 'right';
  id?: string;
  name?: string;
  title?: string;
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
  return `${needsFlex ? 'inline-flex ' : ''}items-center justify-between gap-2 text-left select-none tabular-nums ${base} ${focusClasses}`.trim();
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
  showIcon = true,
  leadingIcon,
  align = 'left',
  id,
  name,
  title,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
}) => {
  const [internalValue, setInternalValue] = useState<string>(defaultValue);
  const activeValue = value !== undefined ? value : internalValue;
  const parsedValue = useMemo(() => parseIsoDate(activeValue), [activeValue]);
  const todayIso = useMemo(() => getTodayIso(), []);
  const todayParsed = useMemo(() => parseIsoDate(todayIso)!, [todayIso]);

  const [isOpen, setIsOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'days' | 'months'>('days');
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
  } | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const updatePopoverPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const popWidth = Math.min(276, window.innerWidth - 24);
    const estHeight = 296;
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;

    let rawLeft = rect.left;
    if (align === 'right') {
      rawLeft = rect.right - popWidth;
    } else if (align === 'center') {
      rawLeft = rect.left + rect.width / 2 - popWidth / 2;
    }

    const left = Math.min(
      Math.max(12, rawLeft),
      Math.max(12, window.innerWidth - popWidth - 12)
    );

    if (spaceBelow < estHeight && spaceAbove > spaceBelow) {
      setPopoverPosition({
        bottom: window.innerHeight - rect.top + 6,
        left,
      });
    } else {
      setPopoverPosition({
        top: rect.bottom + 6,
        left,
      });
    }
  }, [align]);

  const openPopover = useCallback(() => {
    if (disabled) return;
    const target = parsedValue ?? todayParsed;
    setViewYear(target.year);
    setViewMonth(target.month);
    setViewMode('days');
    updatePopoverPosition();
    setIsOpen(true);
  }, [disabled, parsedValue, todayParsed, updatePopoverPosition]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePopoverPosition();
  }, [isOpen, viewMode, viewMonth, viewYear, updatePopoverPosition]);

  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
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

    document.addEventListener('mousedown', handleOutsideClick, true);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick, true);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, updatePopoverPosition]);

  const selectDate = useCallback(
    (iso: string) => {
      if (min && iso < min) return;
      if (max && iso > max) return;
      if (value === undefined) {
        setInternalValue(iso);
      }
      onChange?.({ target: { value: iso } });
      onValueChange?.(iso);
      setIsOpen(false);
      triggerRef.current?.focus();
    },
    [value, min, max, onChange, onValueChange]
  );

  const shiftMonth = (delta: number) => {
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
      <div
        ref={popoverRef}
        role="dialog"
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
          width: 'min(276px, calc(100vw - 24px))',
        }}
        className={`z-[220] rounded-[18px] p-3.5 salon-liquid-glass text-slate-900 dark:text-white select-none ${popoverClassName}`}
      >
        {/* Popover Header: Month Year >  < > */}
        <div className="flex items-center justify-between gap-2 pb-2.5">
          <button
            type="button"
            onClick={() => setViewMode((m) => (m === 'days' ? 'months' : 'days'))}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 min-h-[28px] rounded-lg text-[14px] font-semibold tracking-tight text-slate-900 dark:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/12 transition cursor-pointer"
          >
            <span>
              {viewMode === 'days'
                ? `${MONTH_NAMES[viewMonth]} ${viewYear}`
                : `${viewYear}`}
            </span>
            {viewMode === 'days' ? (
              <ChevronRight className="w-3.5 h-3.5 text-[#007aff] dark:text-[#3898ff] stroke-[2.4]" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-[#007aff] dark:text-[#3898ff] stroke-[2.4]" />
            )}
          </button>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label={viewMode === 'days' ? 'Previous month' : 'Previous year'}
              className="w-8 h-8 flex items-center justify-center rounded-full text-[#007aff] dark:text-[#3898ff] hover:bg-slate-900/[0.06] dark:hover:bg-white/12 transition cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4 stroke-[2.2]" />
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label={viewMode === 'days' ? 'Next month' : 'Next year'}
              className="w-8 h-8 flex items-center justify-center rounded-full text-[#007aff] dark:text-[#3898ff] hover:bg-slate-900/[0.06] dark:hover:bg-white/12 transition cursor-pointer"
            >
              <ChevronRight className="w-4 h-4 stroke-[2.2]" />
            </button>
          </div>
        </div>

        {viewMode === 'months' ? (
          <div className="grid grid-cols-3 gap-1.5 py-1">
            {SHORT_MONTHS.map((mLabel, mIdx) => {
              const isCurrentMonth =
                mIdx === viewMonth &&
                (!parsedValue || parsedValue.year === viewYear);
              return (
                <button
                  key={mLabel}
                  type="button"
                  onClick={() => {
                    setViewMonth(mIdx);
                    setViewMode('days');
                  }}
                  className={`h-9 rounded-xl text-[13px] font-medium transition cursor-pointer ${
                    isCurrentMonth
                      ? 'bg-[#007aff]/14 dark:bg-white/16 text-[#007aff] dark:text-[#3898ff] font-semibold shadow-[inset_0_0_0_1px_rgba(0,122,255,0.2)] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.16)]'
                      : 'text-slate-800 dark:text-white/90 hover:bg-slate-900/[0.06] dark:hover:bg-white/12'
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
                  className="text-center text-[10.5px] font-semibold uppercase tracking-wide text-slate-500 dark:text-white/50"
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
                const isDisabled =
                  Boolean(min && cell.iso < min) ||
                  Boolean(max && cell.iso > max);

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => selectDate(cell.iso!)}
                    aria-label={formatDisplayDate(cell.iso)}
                    aria-pressed={isSelected}
                    className={`w-8 h-8 mx-auto rounded-full flex items-center justify-center text-[14px] tabular-nums transition-colors ${
                      isDisabled
                        ? 'text-slate-300 dark:text-white/25 cursor-not-allowed'
                        : isSelected
                        ? 'bg-[#007aff]/14 dark:bg-white/16 text-[#007aff] dark:text-[#3898ff] font-semibold shadow-[inset_0_0_0_1px_rgba(0,122,255,0.2)] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.16)] cursor-pointer'
                        : isToday
                        ? 'text-[#007aff] dark:text-[#3898ff] font-semibold hover:bg-slate-900/[0.06] dark:hover:bg-white/12 cursor-pointer'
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
      </div>,
      document.body
    );

  if (required) {
    return (
      <div className="relative w-full">
        <input
          tabIndex={-1}
          aria-hidden="true"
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
