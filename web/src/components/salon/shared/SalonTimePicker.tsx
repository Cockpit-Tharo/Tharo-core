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
import { Clock } from 'lucide-react';
import { TAHOE_GLASS_MENU_SURFACE } from '@/components/shared/ToolbarCompactContext';

export interface SalonTimePickerProps {
  value?: string;
  defaultValue?: string;
  onChange?: (e: { target: { value: string } }) => void;
  onValueChange?: (value: string) => void;
  step?: number;
  isTimeDisabled?: (time24: string) => boolean;
  className?: string;
  popoverClassName?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  align?: 'left' | 'right' | 'center';
  id?: string;
  name?: string;
  title?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
}

function parseTime24(raw?: string): { hour12: number; minute: number; period: 'AM' | 'PM' } {
  const match = raw?.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return { hour12: 10, minute: 0, period: 'AM' };
  const h24 = Math.min(23, Math.max(0, Number(match[1])));
  const minute = Math.min(59, Math.max(0, Number(match[2])));
  const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { hour12, minute, period };
}

function toTime24(hour12: number, minute: number, period: 'AM' | 'PM'): string {
  let h24 = hour12 % 12;
  if (period === 'PM') h24 += 12;
  return `${String(h24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function formatDisplayTime(raw?: string, placeholder = '--:-- --'): string {
  if (!raw || !/^\d{1,2}:\d{2}$/.test(raw.trim())) return placeholder;
  const { hour12, minute, period } = parseTime24(raw);
  return `${String(hour12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${period}`;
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
  return `${needsFlex ? 'inline-flex ' : ''}flex-nowrap items-center justify-between gap-2 overflow-hidden text-left select-none tabular-nums [@media(pointer:coarse)]:min-h-[44px] ${base} ${focusClasses}`.trim();
}

const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

/**
 * Custom Tahoe frosted-glass 12-hour time picker (Hours / Minutes / AM-PM)
 * matching SalonSelect and SalonDatePicker aesthetics.
 */
export const SalonTimePicker: React.FC<SalonTimePickerProps> = ({
  value,
  defaultValue = '10:00',
  onChange,
  onValueChange,
  step = 300,
  isTimeDisabled,
  className = '',
  popoverClassName = '',
  placeholder = '--:-- --',
  disabled = false,
  required = false,
  align = 'left',
  id,
  name,
  title,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
}) => {
  const [internalValue, setInternalValue] = useState<string>(defaultValue);
  const activeValue = value !== undefined ? value : internalValue;
  const parsed = useMemo(() => parseTime24(activeValue), [activeValue]);

  const minuteStep = useMemo(() => {
    const mins = Math.round((step || 300) / 60);
    return mins >= 1 && 60 % mins === 0 ? mins : 5;
  }, [step]);

  const minuteOptions = useMemo(() => {
    const list: number[] = [];
    for (let m = 0; m < 60; m += minuteStep) {
      list.push(m);
    }
    if (!list.includes(parsed.minute)) {
      list.push(parsed.minute);
      list.sort((a, b) => a - b);
    }
    return list;
  }, [minuteStep, parsed.minute]);

  const disabledHours = useMemo(() => {
    const set = new Set<number>();
    if (!isTimeDisabled) return set;
    for (const h of HOURS_12) {
      if (minuteOptions.every((m) => isTimeDisabled(toTime24(h, m, parsed.period)))) {
        set.add(h);
      }
    }
    return set;
  }, [isTimeDisabled, minuteOptions, parsed.period]);

  const disabledPeriods = useMemo(() => {
    const set = new Set<'AM' | 'PM'>();
    if (!isTimeDisabled) return set;
    for (const p of ['AM', 'PM'] as const) {
      if (HOURS_12.every((h) => minuteOptions.every((m) => isTimeDisabled(toTime24(h, m, p))))) {
        set.add(p);
      }
    }
    return set;
  }, [isTimeDisabled, minuteOptions]);

  const [isOpen, setIsOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [popoverPosition, setPopoverPosition] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    maxHeight: number;
  } | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const hourListRef = useRef<HTMLDivElement>(null);
  const minListRef = useRef<HTMLDivElement>(null);

  const updatePopoverPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vvW = window.visualViewport?.width || window.innerWidth;
    const vvH = window.visualViewport?.height || window.innerHeight;
    const vvOffsetTop = window.visualViewport?.offsetTop || 0;
    const popWidth = Math.min(212, vvW - 24);
    const estHeight = 236;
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
        maxHeight: Math.max(150, spaceAbove),
      });
    } else {
      setPopoverPosition({
        top: rect.bottom + 6,
        left,
        maxHeight: Math.max(150, spaceBelow),
      });
    }
  }, [align]);

  const openPopover = () => {
    if (disabled) return;
    const rootIsDark =
      Boolean(triggerRef.current?.closest('.dark')) ||
      document.documentElement.classList.contains('dark');
    setIsDark(rootIsDark);
    updatePopoverPosition();
    setIsOpen(true);
  };

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePopoverPosition();
    const scrollSelected = (container: HTMLDivElement | null, attr: string) => {
      const target = container?.querySelector(`[${attr}="true"]`) as HTMLElement | null;
      if (target && container) {
        container.scrollTop = Math.max(0, target.offsetTop - container.clientHeight / 2 + target.offsetHeight / 2);
      }
    };
    scrollSelected(hourListRef.current, 'data-selected-hour');
    scrollSelected(minListRef.current, 'data-selected-min');
  }, [isOpen, updatePopoverPosition]);

  const commitTime = useCallback(
    (hour12: number, minute: number, period: 'AM' | 'PM') => {
      const next = toTime24(hour12, minute, period);
      if (value === undefined) {
        setInternalValue(next);
      }
      onChange?.({ target: { value: next } });
      onValueChange?.(next);
    },
    [value, onChange, onValueChange]
  );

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
        event.type === 'scroll' &&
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
      } else if (event.key === 'Enter') {
        const targetEl = event.target as HTMLElement | null;
        if (popoverRef.current?.contains(targetEl) && targetEl?.tagName === 'BUTTON') {
          // Let focused option button's click fire if needed, or confirm current selection if on period/container
          return;
        }
        event.preventDefault();
        const candidate24 = toTime24(parsed.hour12, parsed.minute, parsed.period);
        if (!isTimeDisabled?.(candidate24)) {
          commitTime(parsed.hour12, parsed.minute, parsed.period);
        }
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
  }, [isOpen, updatePopoverPosition, commitTime, parsed.hour12, parsed.minute, parsed.period, isTimeDisabled]);

  const displayText = formatDisplayTime(activeValue, placeholder);
  const isEmpty = !activeValue || !/^\d{1,2}:\d{2}$/.test(activeValue.trim());

  const optionBtnClass = (selected: boolean, itemDisabled = false) =>
    `w-full [@media(pointer:coarse)]:min-h-[40px] py-1.5 rounded-xl text-xs text-center tabular-nums transition-colors select-none ${
      itemDisabled
        ? 'text-slate-300 dark:text-zinc-600 line-through opacity-55 cursor-not-allowed'
        : selected
        ? 'bg-slate-900/[0.08] dark:bg-white/[0.14] text-slate-950 dark:text-white font-semibold cursor-pointer'
        : 'text-slate-700 dark:text-zinc-200 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06] font-medium cursor-pointer'
    }`;

  const triggerButton = (
    <button
      ref={triggerRef}
      id={id}
      name={name}
      type="button"
      data-salon-select="true"
      data-time-picker-trigger="true"
      disabled={disabled}
      title={title || (isEmpty ? undefined : displayText)}
      aria-label={ariaLabel || 'Choose time'}
      aria-labelledby={ariaLabelledBy}
      aria-haspopup="dialog"
      aria-expanded={isOpen}
      onClick={() => (isOpen ? setIsOpen(false) : openPopover())}
      className={normalizeTriggerClass(className, isOpen)}
    >
      <span className={`truncate min-w-0 text-left ${isEmpty ? 'opacity-55' : ''}`}>
        {displayText}
      </span>
      <Clock className="w-3.5 h-3.5 shrink-0 opacity-65 pointer-events-none" />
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
          aria-label="Time picker"
          style={{
            position: 'fixed',
            ...(popoverPosition.top !== undefined ? { top: `${popoverPosition.top}px` } : {}),
            ...(popoverPosition.bottom !== undefined ? { bottom: `${popoverPosition.bottom}px` } : {}),
            left: `${popoverPosition.left}px`,
            width: 'min(212px, calc(100vw - 24px))',
            maxHeight: `${popoverPosition.maxHeight}px`,
          }}
          className={`z-[260] rounded-2xl p-1.5 overflow-y-auto overscroll-contain ${TAHOE_GLASS_MENU_SURFACE} text-slate-900 dark:text-white select-none animate-in fade-in zoom-in-95 duration-100 ${popoverClassName}`}
        >
          <div className="grid grid-cols-3 gap-1">
            <div
              ref={hourListRef}
              aria-label="Hour"
              className="max-h-[212px] overflow-y-auto overscroll-contain scrollbar-none space-y-0.5"
            >
              {HOURS_12.map((h) => {
                const selected = parsed.hour12 === h;
                const hourDisabled = disabledHours.has(h);
                return (
                  <button
                    key={h}
                    type="button"
                    disabled={hourDisabled}
                    data-selected-hour={selected || undefined}
                    onClick={() => {
                      if (hourDisabled) return;
                      const chosenMin =
                        isTimeDisabled && isTimeDisabled(toTime24(h, parsed.minute, parsed.period))
                          ? minuteOptions.find((m) => !isTimeDisabled(toTime24(h, m, parsed.period))) ?? parsed.minute
                          : parsed.minute;
                      commitTime(h, chosenMin, parsed.period);
                    }}
                    className={optionBtnClass(selected, hourDisabled)}
                  >
                    {String(h).padStart(2, '0')}
                  </button>
                );
              })}
            </div>

            <div
              ref={minListRef}
              aria-label="Minute"
              className="max-h-[212px] overflow-y-auto overscroll-contain scrollbar-none space-y-0.5"
            >
              {minuteOptions.map((m) => {
                const selected = parsed.minute === m;
                const minDisabled = Boolean(isTimeDisabled?.(toTime24(parsed.hour12, m, parsed.period)));
                return (
                  <button
                    key={m}
                    type="button"
                    disabled={minDisabled}
                    data-selected-min={selected || undefined}
                    onClick={() => !minDisabled && commitTime(parsed.hour12, m, parsed.period)}
                    className={optionBtnClass(selected, minDisabled)}
                  >
                    {String(m).padStart(2, '0')}
                  </button>
                );
              })}
            </div>

            <div aria-label="AM or PM" className="space-y-0.5">
              {(['AM', 'PM'] as const).map((p) => {
                const selected = parsed.period === p;
                const periodDisabled = disabledPeriods.has(p);
                return (
                  <button
                    key={p}
                    type="button"
                    disabled={periodDisabled}
                    onClick={() => {
                      if (periodDisabled) return;
                      let nextHour = parsed.hour12;
                      let nextMin = parsed.minute;
                      if (isTimeDisabled?.(toTime24(nextHour, nextMin, p))) {
                        const firstHour = HOURS_12.find((h) =>
                          minuteOptions.some((m) => !isTimeDisabled(toTime24(h, m, p)))
                        );
                        if (firstHour !== undefined) {
                          nextHour = firstHour;
                          nextMin =
                            minuteOptions.find((m) => !isTimeDisabled(toTime24(firstHour, m, p))) ?? nextMin;
                        }
                      }
                      commitTime(nextHour, nextMin, p);
                      setIsOpen(false);
                    }}
                    className={optionBtnClass(selected, periodDisabled)}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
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
          data-field-label={ariaLabel || undefined}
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

export default SalonTimePicker;
