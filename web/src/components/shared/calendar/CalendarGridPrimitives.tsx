'use client';

import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { ArrowRight, CalendarOff, Plus, X } from 'lucide-react';
import {
  DURATION_PRESET_MINUTES,
  HOUR_ROW_HEIGHT_PX,
  QUARTER_OFFSETS,
  TimedEventLayout,
  computeTimedEventLayouts,
  formatCompactDurationLabel,
  formatMinutesToHHMM,
  formatTimeRangeFromMinutes,
  parseHHMMToMinutes
} from '@/lib/scheduleGrid';
import styles from './CalendarGridPrimitives.module.css';

const POPOVER_SPRING = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 36,
  mass: 0.8
};

export interface CalendarQuarterSlotState {
  disabled?: boolean;
  label?: string;
  availableCount?: number;
  isBusy?: boolean;
}

interface CalendarTimeAxisProps {
  hours: number[];
  hourHeightPx?: number;
  headerLabel?: string;
  showNowIndicator?: boolean;
  className?: string;
}

/**
 * Sticky left vertical time axis rendered with tabular numerals (zero monospaced fonts).
 * Optionally anchors the macOS/Apple Calendar live HH:MM capsule pill along the axis edge.
 */
const CalendarTimeAxisBase: React.FC<CalendarTimeAxisProps> = ({
  hours,
  hourHeightPx = HOUR_ROW_HEIGHT_PX,
  showNowIndicator = false,
  className = ''
}) => {
  const [nowMinutes, setNowMinutes] = useState<number>(() => {
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
  });

  useEffect(() => {
    if (!showNowIndicator) return;
    const timer = window.setInterval(() => {
      const now = new Date();
      setNowMinutes(now.getHours() * 60 + now.getMinutes());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [showNowIndicator]);

  const startHour = hours[0] ?? 8;
  const endHour = hours[hours.length - 1] ?? 19;
  const gridStartMin = startHour * 60;
  const gridEndMin = (endHour + 1) * 60;
  const showNowPill =
    showNowIndicator && nowMinutes >= gridStartMin && nowMinutes <= gridEndMin;
  const nowTopPx = ((nowMinutes - gridStartMin) / 60) * hourHeightPx;
  const nowLabel = `${String(Math.floor(nowMinutes / 60)).padStart(2, '0')}:${String(
    nowMinutes % 60
  ).padStart(2, '0')}`;

  return (
    <div
      className={`sticky left-0 z-20 w-[68px] shrink-0 border-r border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-[#121216] shadow-[4px_0_12px_-4px_rgba(15,23,42,0.08)] dark:shadow-[4px_0_12px_-4px_rgba(0,0,0,0.42)] select-none ${className}`}
    >
      {hours.map(hour => {
        const hh = String(hour).padStart(2, '0');
        return (
          <div
            key={hour}
            style={{ height: `${hourHeightPx}px` }}
            className="relative px-2 border-b border-slate-200/80 dark:border-white/10 flex flex-col justify-between py-1.5 text-right"
          >
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums leading-none">
              {hh}:00
            </span>
            <span className="text-[10.5px] font-medium text-slate-400/80 dark:text-slate-500 tabular-nums leading-none">
              :30
            </span>
            <span className="h-2" aria-hidden="true" />
          </div>
        );
      })}

      {showNowPill && (
        <div
          aria-hidden="true"
          style={{ top: `${nowTopPx}px` }}
          className="pointer-events-none absolute right-1 z-30 -translate-y-1/2 flex items-center"
        >
          <span className="px-1.5 py-0.5 rounded-full bg-[#80ef80] dark:bg-[#a8f5a8] text-slate-950 text-[10.5px] font-semibold tabular-nums leading-none ring-2 ring-slate-50 dark:ring-[#121216] shadow-[0_1px_4px_rgba(128,239,128,0.35)]">
            {nowLabel}
          </span>
        </div>
      )}
    </div>
  );
};

export const CalendarTimeAxis = memo(CalendarTimeAxisBase);

interface CalendarProportionalColumnProps<T> {
  hours: number[];
  hourHeightPx?: number;
  events: T[];
  getId: (item: T) => string;
  getStartMin: (item: T) => number;
  getDurationMin: (item: T) => number;
  onSelectQuarterSlot: (hour: number, minuteOffset: number, timeStr: string) => void;
  getQuarterSlotState?: (hour: number, minuteOffset: number) => CalendarQuarterSlotState;
  renderEvent: (layout: TimedEventLayout<T>) => React.ReactNode;
  isToday?: boolean;
  showNowDot?: boolean;
  isClosedOverlay?: React.ReactNode;
  closedTimeWindow?: { fromMin: number; toMin: number; label?: string };
  compactLabels?: boolean;
  className?: string;
}

/**
 * Single timeline column supporting 4 x 15-min interactive hover snap bands (:00/:15/:30/:45)
 * per hour row and Google Calendar sweep-line proportional event placement + parallel overlap lanes.
 */
function CalendarProportionalColumnBase<T>({
  hours,
  hourHeightPx = HOUR_ROW_HEIGHT_PX,
  events,
  getId,
  getStartMin,
  getDurationMin,
  onSelectQuarterSlot,
  getQuarterSlotState,
  renderEvent,
  isToday = false,
  showNowDot = false,
  isClosedOverlay,
  closedTimeWindow,
  compactLabels = false,
  className = ''
}: CalendarProportionalColumnProps<T>) {
  const startHour = hours[0] ?? 8;
  const endHour = hours[hours.length - 1] ?? 19;
  const totalHeightPx = hours.length * hourHeightPx;
  const quarterHeightPx = hourHeightPx / 4;

  const layouts = useMemo(
    () =>
      computeTimedEventLayouts(events, {
        getId,
        getStartMin,
        getDurationMin,
        startHour,
        endHour,
        hourHeightPx
      }),
    [events, getId, getStartMin, getDurationMin, startHour, endHour, hourHeightPx]
  );

  const hourHasEventsSet = useMemo(() => {
    const activeHours = new Set<number>();
    for (const l of layouts) {
      const startH = Math.floor(l.startMin / 60);
      const endH = Math.floor(Math.max(l.startMin, l.endMin - 1) / 60);
      for (let h = startH; h <= endH; h += 1) {
        activeHours.add(h);
      }
    }
    return activeHours;
  }, [layouts]);

  // Compute current minute indicator if isToday
  const [nowMinutes, setNowMinutes] = useState<number>(() => {
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
  });

  useEffect(() => {
    if (!isToday) return;
    const updateNow = () => {
      const now = new Date();
      setNowMinutes(now.getHours() * 60 + now.getMinutes());
    };
    const timer = window.setInterval(updateNow, 60_000);
    return () => window.clearInterval(timer);
  }, [isToday]);

  const gridStartMin = startHour * 60;
  const gridEndMin = (endHour + 1) * 60;
  const showNowNeedle = isToday && nowMinutes >= gridStartMin && nowMinutes <= gridEndMin;
  const nowTopPx = ((nowMinutes - gridStartMin) / 60) * hourHeightPx;
  const clampedClosedWindow = useMemo(() => {
    if (!closedTimeWindow) return null;
    const fromMin = Math.max(gridStartMin, closedTimeWindow.fromMin);
    const toMin = Math.min(gridEndMin, closedTimeWindow.toMin);
    if (toMin <= fromMin) return null;
    return {
      fromMin,
      toMin,
      topPx: ((fromMin - gridStartMin) / 60) * hourHeightPx,
      heightPx: ((toMin - fromMin) / 60) * hourHeightPx,
      label: closedTimeWindow.label || 'Half-Day Closed',
    };
  }, [closedTimeWindow, gridStartMin, gridEndMin, hourHeightPx]);

  return (
    <div
      style={{ height: `${totalHeightPx}px` }}
      className={`relative select-none overflow-hidden ${className}`}
    >
      {/* Background 15-min snap bands per hour row */}
      {hours.map(hour => {
        const hourStartMin = hour * 60;
        const hourHasEvents = hourHasEventsSet.has(hour);
        const needleNearTop =
          showNowNeedle && nowMinutes >= hourStartMin && nowMinutes < hourStartMin + 22;
        const hourStr = String(hour).padStart(2, '0');

        return (
          <div
            key={hour}
            style={{ height: `${hourHeightPx}px` }}
            className="relative border-b border-slate-200/80 dark:border-white/10 group/hour"
          >
            {!hourHasEvents && !isClosedOverlay && (
              <div
                aria-hidden="true"
                style={{
                  top: `${needleNearTop ? quarterHeightPx * 2 : 0}px`,
                  height: `${quarterHeightPx}px`,
                }}
                className="pointer-events-none absolute left-1 right-1 flex items-center justify-center opacity-100 group-hover/hour:opacity-0 transition-opacity duration-100"
              >
                <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 tabular-nums flex items-center gap-1 truncate max-w-full">
                  <Plus className="w-3 h-3 shrink-0" />
                  <span className="truncate">{compactLabels ? `${hourStr}:00` : `Book ${hourStr}:00`}</span>
                </span>
              </div>
            )}

            <div className="flex flex-col h-full">
              {QUARTER_OFFSETS.map((minuteOffset, idx) => {
                const timeStr = `${hourStr}:${String(minuteOffset).padStart(2, '0')}`;
                const slotMin = hour * 60 + minuteOffset;
                const slotInClosedWindow = Boolean(
                  clampedClosedWindow &&
                    slotMin >= clampedClosedWindow.fromMin &&
                    slotMin < clampedClosedWindow.toMin
                );
                const slotState = getQuarterSlotState?.(hour, minuteOffset) ?? {};
                const disabled = Boolean(slotState.disabled || isClosedOverlay || slotInClosedWindow);
                const dividerClass =
                  idx === 1
                    ? 'border-b border-dashed border-slate-200/75 dark:border-white/[0.08]'
                    : idx < 3
                    ? 'border-b border-slate-100/80 dark:border-white/[0.03]'
                    : '';

                return (
                  <button
                    key={minuteOffset}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      if (!disabled) onSelectQuarterSlot(hour, minuteOffset, timeStr);
                    }}
                    title={
                      slotState.label ||
                      (disabled ? `${timeStr} unavailable` : `Book at ${timeStr}`)
                    }
                    aria-label={`Schedule at ${timeStr}`}
                    style={{ height: `${quarterHeightPx}px` }}
                    className={`group/qslot relative w-full flex items-center justify-center px-1 touch-manipulation transition-colors ${dividerClass} ${
                      disabled
                        ? 'cursor-default opacity-50'
                        : 'cursor-pointer hover:bg-teal-500/[0.08] dark:hover:bg-teal-400/[0.12] focus-visible:bg-teal-500/[0.12] focus-visible:outline-none'
                    }`}
                  >
                    {!disabled && (
                      <span
                        className={`opacity-0 group-hover/qslot:opacity-100 group-focus-visible/qslot:opacity-100 ${
                          hourHasEvents && !slotState.isBusy ? styles.coarseQuarterReveal : ''
                        } transition-opacity duration-100 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white/95 dark:bg-[#1E1E24]/95 border border-teal-500/35 text-[11px] font-semibold text-teal-700 dark:text-teal-300 tabular-nums shadow-2xs truncate max-w-[calc(100%-8px)]`}
                      >
                        <Plus className="w-3 h-3 shrink-0" />
                        <span className="truncate">
                          {compactLabels ? timeStr : `Book ${timeStr}`}
                        </span>
                        {typeof slotState.availableCount === 'number' && slotState.availableCount > 0 && (
                          <span className="text-[10.5px] opacity-75 shrink-0">
                            · {slotState.availableCount}
                          </span>
                        )}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}

      {/* Current Time Indicator Needle */}
      {showNowNeedle && (
        <div
          aria-hidden="true"
          style={{ top: `${nowTopPx}px` }}
          className="pointer-events-none absolute left-0 right-0 z-[8] flex items-center -translate-y-1/2"
        >
          {showNowDot && (
            <span className="w-2 h-2 rounded-full bg-[#80ef80] dark:bg-[#a8f5a8] shrink-0 shadow-[0_0_0_1px_rgba(255,255,255,0.65)] dark:shadow-[0_0_0_1px_rgba(18,18,22,0.85)]" />
          )}
          <div className="h-[2px] flex-1 bg-[#80ef80] dark:bg-[#a8f5a8]/90" />
        </div>
      )}

      {/* Optional Half-Day Closed Window Band */}
      {!isClosedOverlay && clampedClosedWindow && (
        <div
          aria-hidden="true"
          style={{
            top: `${clampedClosedWindow.topPx}px`,
            height: `${clampedClosedWindow.heightPx}px`,
          }}
          className="pointer-events-none absolute left-0 right-0 z-[4] flex flex-col items-center justify-center px-2 text-center bg-slate-100/85 dark:bg-[#121216]/85 backdrop-blur-[1.5px] border-y border-slate-200/80 dark:border-white/10"
        >
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate max-w-full">
            {clampedClosedWindow.label} · Closed
          </span>
        </div>
      )}

      {/* Optional Closed/Holiday Overlay */}
      {isClosedOverlay && (
        <div className="absolute inset-0 z-[6] flex flex-col items-center justify-start pt-10 px-3 bg-slate-100/82 dark:bg-[#121216]/82 backdrop-blur-[1.5px]">
          {isClosedOverlay}
        </div>
      )}

      {/* Proportional Event Cards Overlay */}
      {layouts.map(layout => {
        const leftPct = (layout.laneIndex / layout.totalLanes) * 100;
        const widthPct = 100 / layout.totalLanes;
        // Leave a subtle 6px right gutter on narrow rightmost lanes so open intervals stay reachable
        const rightGap = layout.laneIndex === layout.totalLanes - 1 ? 6 : 4;

        return (
          <div
            key={layout.id}
            style={{
              top: `${layout.topPx}px`,
              height: `${layout.heightPx}px`,
              left: `calc(${leftPct}% + 3px)`,
              width: `calc(${widthPct}% - ${3 + rightGap}px)`
            }}
            className="absolute z-[5] min-w-0"
          >
            {renderEvent(layout)}
          </div>
        );
      })}
    </div>
  );
}

export const CalendarProportionalColumn = memo(
  CalendarProportionalColumnBase
) as typeof CalendarProportionalColumnBase;

export interface MonthCalendarDayItem<T> {
  iso: string;
  dayNumber: number;
  dateObj: Date;
  isCurrentMonth: boolean;
  isToday: boolean;
  isSelected?: boolean;
  holidayLabel?: string;
  halfDayLabel?: string;
  events: T[];
}

interface CalendarMonthGridProps<T> {
  days: Array<MonthCalendarDayItem<T>>;
  getId: (item: T) => string;
  getStartTimeLabel: (item: T) => string;
  getDurationMinutes: (item: T) => number;
  getTitle: (item: T) => string;
  getSubtitle?: (item: T) => string;
  getStripToneClass?: (item: T) => string;
  onSelectDay: (day: MonthCalendarDayItem<T>) => void;
  onQuickBookDay?: (day: MonthCalendarDayItem<T>) => void;
  onSelectEvent: (item: T) => void;
  maxVisibleEvents?: number;
}

interface CalendarMonthDayCellProps<T> {
  day: MonthCalendarDayItem<T>;
  maxVisibleEvents: number;
  getId: (item: T) => string;
  getStartTimeLabel: (item: T) => string;
  getDurationMinutes: (item: T) => number;
  getTitle: (item: T) => string;
  getStripToneClass?: (item: T) => string;
  onSelectDay: (day: MonthCalendarDayItem<T>) => void;
  onQuickBookDay?: (day: MonthCalendarDayItem<T>) => void;
  onSelectEvent: (item: T) => void;
  onOpenOverflow: (dayIso: string, rect: { top: number; left: number; right: number; bottom: number }) => void;
}

function CalendarMonthDayCellBase<T>({
  day,
  maxVisibleEvents,
  getId,
  getStartTimeLabel,
  getDurationMinutes,
  getTitle,
  getStripToneClass,
  onSelectDay,
  onQuickBookDay,
  onSelectEvent,
  onOpenOverflow
}: CalendarMonthDayCellProps<T>) {
  const visibleEvents = day.holidayLabel ? [] : day.events.slice(0, maxVisibleEvents);
  const hiddenCount = day.holidayLabel ? 0 : Math.max(0, day.events.length - maxVisibleEvents);

  return (
    <div
      onClick={() => onSelectDay(day)}
      className={`@container relative min-h-[120px] h-full min-w-0 p-1.5 sm:p-2 flex flex-col justify-between overflow-hidden transition-colors cursor-pointer group select-none ${
        day.holidayLabel
          ? 'bg-slate-100/95 dark:bg-white/[0.045] text-slate-400 dark:text-slate-500'
          : !day.isCurrentMonth
          ? 'bg-slate-50/50 dark:bg-[#18181D]/60 text-slate-400 dark:text-slate-600'
          : 'bg-white dark:bg-[#121216]'
      } ${
        day.isToday
          ? 'bg-teal-500/[0.06] dark:bg-teal-400/[0.08] ring-1 ring-inset ring-teal-500/35 dark:ring-teal-400/30'
          : day.isSelected
          ? 'ring-1 ring-inset ring-slate-400/50 dark:ring-white/25'
          : ''
      } hover:bg-slate-100/80 dark:hover:bg-white/[0.05]`}
    >
      {/* Header row inside cell */}
      <div className="flex items-center justify-between gap-1 shrink-0 min-w-0">
        <span
          className={`w-6 h-6 rounded-md flex items-center justify-center text-xs tabular-nums shrink-0 ${
            day.isToday
              ? 'bg-teal-600 text-white font-bold shadow-2xs'
              : day.holidayLabel
              ? 'font-medium text-slate-400 dark:text-slate-500'
              : day.isCurrentMonth
              ? 'font-semibold text-slate-800 dark:text-slate-200'
              : 'font-medium text-slate-400 dark:text-slate-600'
          }`}
        >
          {day.dayNumber}
        </span>

        <div className="flex items-center gap-1 min-w-0">
          {day.holidayLabel ? (
            <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate max-w-[84px]">
              {day.holidayLabel}
            </span>
          ) : day.halfDayLabel ? (
            <span className="text-[10px] font-medium text-amber-700 dark:text-amber-300 truncate max-w-[90px]">
              {day.halfDayLabel}
            </span>
          ) : (
            <div
              className={`flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-100 shrink-0 ${styles.coarseTouchReveal}`}
            >
              {onQuickBookDay && (
                <button
                  type="button"
                  onClick={e => {
                    e.stopPropagation();
                    onQuickBookDay(day);
                  }}
                  title={`Add appointment on ${day.iso}`}
                  aria-label={`Add appointment on ${day.iso}`}
                  className="tahoe-touch-target relative w-6 h-6 rounded-md flex items-center justify-center text-teal-700 dark:text-teal-300 hover:bg-teal-500/15 transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              )}
              <span
                aria-hidden="true"
                className="hidden @[128px]:flex text-[10.5px] font-semibold text-teal-700 dark:text-teal-300 px-1 py-0.5 items-center gap-0.5"
              >
                <span>Day</span>
                <ArrowRight className="w-2.5 h-2.5" />
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Body: Timed Event Strips (strictly contained & stack cleanly below @110px) */}
      <div className="mt-1.5 flex-1 min-h-0 overflow-hidden space-y-1">
        {day.holidayLabel ? (
          <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
            <CalendarOff className="w-3 h-3 shrink-0" />
            <span className="truncate">Closed</span>
          </div>
        ) : (
          visibleEvents.map(item => {
            const durationMin = getDurationMinutes(item);
            const tone =
              getStripToneClass?.(item) ||
              'bg-slate-100/90 dark:bg-white/[0.06] border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-slate-200';
            return (
              <button
                key={getId(item)}
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  onSelectEvent(item);
                }}
                title={`${getStartTimeLabel(item)} (${formatCompactDurationLabel(durationMin)}) · ${getTitle(item)}`}
                className={`w-full text-left px-1 @[72px]:px-1.5 py-0.5 rounded-md text-[10px] @[110px]:text-[11px] leading-tight border flex flex-col items-start gap-0 @[110px]:flex-row @[110px]:items-center @[110px]:gap-1 min-w-0 overflow-hidden transition hover:brightness-95 dark:hover:brightness-110 cursor-pointer ${tone}`}
              >
                <span className="font-semibold tabular-nums shrink-0 opacity-85 text-[9.5px] @[110px]:text-[11px]">
                  {getStartTimeLabel(item)}
                </span>
                <span className="font-semibold truncate w-full @[110px]:w-auto @[110px]:flex-1 min-w-0">
                  {getTitle(item)}
                </span>
                <span className="hidden @[135px]:inline text-[10px] tabular-nums opacity-70 shrink-0">
                  {formatCompactDurationLabel(durationMin)}
                </span>
              </button>
            );
          })
        )}
      </div>

      {/* Footer: +N more trigger (never clipped by adjacent rows) */}
      <div className="h-5 flex items-center justify-between gap-1 shrink-0 pt-0.5">
        {hiddenCount > 0 ? (
          <button
            type="button"
            onClick={e => {
              e.stopPropagation();
              const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
              onOpenOverflow(day.iso, {
                top: rect.top - 100,
                left: rect.left,
                right: rect.right,
                bottom: rect.bottom
              });
            }}
            className="tahoe-touch-target relative text-[10.5px] @[110px]:text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-500/12 px-1 @[110px]:px-1.5 py-0.5 rounded-md transition tabular-nums cursor-pointer truncate max-w-full"
          >
            +{hiddenCount} more
          </button>
        ) : (
          <span aria-hidden="true" />
        )}
      </div>
    </div>
  );
}

const CalendarMonthDayCell = memo(
  CalendarMonthDayCellBase
) as typeof CalendarMonthDayCellBase;

/**
 * Contained 5-or-6 row Google/Apple Calendar Month Grid.
 * Fixes row overflow/bleed cleanly with explicit track minimums and overflow-hidden cells,
 * plus an anchored macOS Tahoe Liquid Glass Day Agenda Popover for "+N more".
 */
function CalendarMonthGridBase<T>({
  days,
  getId,
  getStartTimeLabel,
  getDurationMinutes,
  getTitle,
  getSubtitle,
  getStripToneClass,
  onSelectDay,
  onQuickBookDay,
  onSelectEvent,
  maxVisibleEvents = 2
}: CalendarMonthGridProps<T>) {
  const rowCount = Math.max(5, Math.ceil(days.length / 7));
  const [expandedDayIso, setExpandedDayIso] = useState<string | null>(null);
  const [anchorRect, setAnchorRect] = useState<{
    top: number;
    left: number;
    right: number;
    bottom: number;
  } | null>(null);
  const [viewportRect, setViewportRect] = useState<{
    width: number;
    height: number;
    offsetLeft: number;
    offsetTop: number;
  } | null>(null);
  const [isDark, setIsDark] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  const expandedDay = useMemo(
    () => (expandedDayIso ? days.find(d => d.iso === expandedDayIso) || null : null),
    [days, expandedDayIso]
  );

  useEffect(() => {
    const updateTheme = () => {
      setIsDark(document.documentElement.classList.contains('dark'));
    };
    updateTheme();
    const obs = new MutationObserver(updateTheme);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!expandedDay) return;
    const syncViewport = () => {
      const vv = window.visualViewport;
      setViewportRect({
        width: vv?.width ?? window.innerWidth,
        height: vv?.height ?? window.innerHeight,
        offsetLeft: vv?.offsetLeft ?? 0,
        offsetTop: vv?.offsetTop ?? 0
      });
    };
    syncViewport();

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpandedDayIso(null);
    };
    const handlePointerDown = (e: PointerEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setExpandedDayIso(null);
      }
    };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('resize', syncViewport);
    window.visualViewport?.addEventListener('resize', syncViewport);
    window.visualViewport?.addEventListener('scroll', syncViewport);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', syncViewport);
      window.visualViewport?.removeEventListener('resize', syncViewport);
      window.visualViewport?.removeEventListener('scroll', syncViewport);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [expandedDay]);

  const popoverStyle = useMemo<React.CSSProperties>(() => {
    if (!anchorRect || typeof window === 'undefined') {
      return { top: '20%', left: '50%', transform: 'translateX(-50%)' };
    }
    const vvWidth = viewportRect?.width ?? window.visualViewport?.width ?? window.innerWidth;
    const vvHeight = viewportRect?.height ?? window.visualViewport?.height ?? window.innerHeight;
    const vvLeft = viewportRect?.offsetLeft ?? window.visualViewport?.offsetLeft ?? 0;
    const vvTop = viewportRect?.offsetTop ?? window.visualViewport?.offsetTop ?? 0;

    const pad = 12;
    const width = Math.min(336, Math.max(220, vvWidth - pad * 2));
    const maxHeight = Math.min(390, Math.max(180, vvHeight - pad * 2));
    const minLeft = vvLeft + pad;
    const maxLeft = Math.max(minLeft, vvLeft + vvWidth - width - pad);
    const left = Math.max(minLeft, Math.min(anchorRect.left, maxLeft));

    const spaceBelow = vvTop + vvHeight - anchorRect.bottom - pad;
    const minTop = vvTop + pad;
    const maxTop = Math.max(minTop, vvTop + vvHeight - maxHeight - pad);
    const preferredTop =
      spaceBelow >= 200
        ? Math.min(anchorRect.top, vvTop + vvHeight - Math.min(maxHeight, spaceBelow) - pad)
        : anchorRect.bottom - maxHeight;
    const top = Math.max(minTop, Math.min(preferredTop, maxTop));

    return {
      top: `${top}px`,
      left: `${left}px`,
      width: `${width}px`,
      maxHeight: `${maxHeight}px`
    };
  }, [anchorRect, viewportRect]);

  const handleOpenOverflow = React.useCallback(
    (dayIso: string, rect: { top: number; left: number; right: number; bottom: number }) => {
      setAnchorRect(rect);
      setExpandedDayIso(dayIso);
    },
    []
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <div className="grid grid-cols-7 border-b border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-[#121216] shrink-0 select-none">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(label => (
          <div
            key={label}
            className="py-2 text-center text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-400"
          >
            {label}
          </div>
        ))}
      </div>

      <div
        style={{ gridTemplateRows: `repeat(${rowCount}, minmax(120px, 1fr))` }}
        className="flex-1 min-h-0 grid grid-cols-7 border-b border-slate-200 dark:border-white/10 divide-x divide-y divide-slate-100 dark:divide-white/10 overflow-y-auto overscroll-contain scrollbar-none"
      >
        {days.map(day => (
          <CalendarMonthDayCell
            key={day.iso}
            day={day}
            maxVisibleEvents={maxVisibleEvents}
            getId={getId}
            getStartTimeLabel={getStartTimeLabel}
            getDurationMinutes={getDurationMinutes}
            getTitle={getTitle}
            getStripToneClass={getStripToneClass}
            onSelectDay={onSelectDay}
            onQuickBookDay={onQuickBookDay}
            onSelectEvent={onSelectEvent}
            onOpenOverflow={handleOpenOverflow}
          />
        ))}
      </div>

      {/* macOS Tahoe Day Agenda Overflow Popover (Zero backdrop dimming) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <MotionConfig reducedMotion="user">
            <AnimatePresence>
              {expandedDay && (
                <motion.div
                  ref={popoverRef}
                  role="dialog"
                  aria-label={`Schedule for ${expandedDay.iso}`}
                  initial={{ opacity: 0, scale: 0.96, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 4 }}
                  transition={POPOVER_SPRING}
                  style={popoverStyle}
                  className={`fixed z-50 rounded-[20px] p-3.5 flex flex-col gap-2.5 overflow-hidden ${
                    isDark ? styles.popoverSurfaceDark : styles.popoverSurfaceLight
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 shrink-0">
                    <div className="min-w-0">
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {expandedDay.dateObj.toLocaleDateString('en-US', {
                          weekday: 'long',
                          month: 'short',
                          day: 'numeric'
                        })}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {expandedDay.events.length}{' '}
                        {expandedDay.events.length === 1 ? 'appointment' : 'appointments'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setExpandedDayIso(null)}
                      aria-label="Close day schedule"
                      className="tahoe-touch-target relative w-8 h-8 md:w-7 md:h-7 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {onQuickBookDay && (
                      <button
                        type="button"
                        onClick={() => {
                          const target = expandedDay;
                          setExpandedDayIso(null);
                          onQuickBookDay(target);
                        }}
                        className="flex-1 min-h-[40px] sm:min-h-0 sm:h-8 px-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center justify-center gap-1 transition cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Booking</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const target = expandedDay;
                        setExpandedDayIso(null);
                        onSelectDay(target);
                      }}
                      className="min-h-[40px] sm:min-h-0 sm:h-8 px-3 rounded-xl border border-slate-200/80 dark:border-white/15 bg-white/70 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/12 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1 transition cursor-pointer"
                    >
                      <span>Open Day</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-1.5 pr-0.5 scrollbar-none">
                    {expandedDay.events.map(item => {
                      const durationMin = getDurationMinutes(item);
                      const tone =
                        getStripToneClass?.(item) ||
                        'bg-white/80 dark:bg-white/[0.05] border-slate-200/80 dark:border-white/10 text-slate-900 dark:text-white';
                      return (
                        <button
                          key={getId(item)}
                          type="button"
                          onClick={() => {
                            setExpandedDayIso(null);
                            onSelectEvent(item);
                          }}
                          className={`w-full min-h-[44px] sm:min-h-0 text-left px-2.5 py-2 rounded-xl border text-xs transition hover:brightness-95 dark:hover:brightness-110 cursor-pointer flex items-start justify-between gap-2 ${tone}`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold truncate">{getTitle(item)}</div>
                            {getSubtitle?.(item) && (
                              <div className="text-[11px] opacity-75 truncate mt-0.5">
                                {getSubtitle(item)}
                              </div>
                            )}
                          </div>
                          <div className="text-right shrink-0 tabular-nums">
                            <div className="text-[11px] font-semibold">
                              {getStartTimeLabel(item)}
                            </div>
                            <div className="text-[10.5px] opacity-75">
                              {formatCompactDurationLabel(durationMin)}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </MotionConfig>,
          document.body
        )}
    </div>
  );
}

export const CalendarMonthGrid = memo(
  CalendarMonthGridBase
) as typeof CalendarMonthGridBase;

export interface QuarterHourIntervalPickerProps {
  timeStr: string;
  durationMinutes: number;
  onChangeTime: (nextTimeStr: string) => void;
  isQuarterBusy?: (startMin: number, durationMinutes: number) => boolean;
}

/**
 * Single-row 15-minute (:00 / :15 / :30 / :45) quick-snap interval picker with
 * live range preview and overlap highlighting.
 */
export const QuarterHourIntervalPicker: React.FC<QuarterHourIntervalPickerProps> = memo(function QuarterHourIntervalPicker({
  timeStr,
  durationMinutes,
  onChangeTime,
  isQuarterBusy,
}) {
  const startMin = parseHHMMToMinutes(timeStr);
  const activeHour = Math.floor(startMin / 60);
  const activeMinute = startMin % 60;

  return (
    <div className="space-y-1.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
          Quarter-hour interval
        </span>
        <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
          {formatTimeRangeFromMinutes(startMin, durationMinutes)} (
          {formatCompactDurationLabel(durationMinutes)})
        </span>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {QUARTER_OFFSETS.map(qMin => {
          const candidateMin = activeHour * 60 + qMin;
          const candidateStr = formatMinutesToHHMM(candidateMin);
          const busy = isQuarterBusy?.(candidateMin, durationMinutes) ?? false;
          const selected = activeMinute === qMin;

          return (
            <button
              key={qMin}
              type="button"
              onClick={() => onChangeTime(candidateStr)}
              className={`min-h-[44px] sm:min-h-0 sm:h-8 rounded-lg text-[11px] font-semibold tabular-nums border transition cursor-pointer flex items-center justify-center gap-1 ${
                selected
                  ? 'bg-teal-600 text-white border-teal-600'
                  : busy
                  ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200/80 dark:border-rose-800/60 text-rose-700 dark:text-rose-300'
                  : 'bg-white dark:bg-[#1E1E24] border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:border-teal-500/60'
              }`}
              title={busy ? `${candidateStr} overlaps an existing booking` : `Set time to ${candidateStr}`}
            >
              <span>{candidateStr}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
});

export interface DurationPresetPickerProps {
  durationMinutes: number;
  onChangeDuration: (nextDuration: number) => void;
  inputClassName?: string;
}

/**
 * Modular appointment duration preset grid (10m–2h) with expandable custom minutes entry.
 */
export const DurationPresetPicker: React.FC<DurationPresetPickerProps> = memo(function DurationPresetPicker({
  durationMinutes,
  onChangeDuration,
  inputClassName = 'w-full h-10 sm:h-9 px-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1E1E24] text-base sm:text-xs text-slate-900 dark:text-white outline-none focus:border-teal-500',
}) {
  const isPresetDuration = (DURATION_PRESET_MINUTES as readonly number[]).includes(durationMinutes);
  const [showCustomDuration, setShowCustomDuration] = useState(!isPresetDuration);

  return (
    <div className="space-y-1.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
          Duration (10–240 mins)
        </span>
        <button
          type="button"
          onClick={() => setShowCustomDuration(prev => !prev)}
          className="tahoe-touch-target relative min-h-[28px] sm:min-h-0 inline-flex items-center text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
        >
          {showCustomDuration ? 'Hide custom' : 'Custom mins'}
        </button>
      </div>

      <div className="grid grid-cols-4 gap-1">
        {DURATION_PRESET_MINUTES.map(mins => {
          const selected = durationMinutes === mins;
          return (
            <button
              key={mins}
              type="button"
              onClick={() => {
                setShowCustomDuration(false);
                onChangeDuration(mins);
              }}
              className={`tahoe-touch-target relative min-h-[36px] sm:min-h-0 sm:h-7 px-1.5 sm:px-2 rounded-lg text-[11px] font-semibold tabular-nums border transition cursor-pointer ${
                selected
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-slate-900 dark:border-white'
                  : 'bg-slate-50 dark:bg-[#1E1E24] border-slate-200 dark:border-white/12 text-slate-700 dark:text-slate-300 hover:border-slate-400'
              }`}
            >
              {formatCompactDurationLabel(mins)}
            </button>
          );
        })}
      </div>

      {(showCustomDuration || !isPresetDuration) && (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <input
            type="number"
            min={10}
            max={240}
            step={5}
            value={durationMinutes}
            onChange={e => {
              const val = Number(e.target.value);
              if (Number.isFinite(val)) {
                onChangeDuration(Math.min(240, Math.max(10, Math.round(val))));
              }
            }}
            aria-label="Custom duration in minutes"
            className={`${inputClassName} tabular-nums w-28 text-base sm:text-xs`}
          />
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            minutes (10–240)
          </span>
        </div>
      )}
    </div>
  );
});

interface SubHourTimeSnapControlsProps {
  timeStr: string;
  durationMinutes: number;
  onChangeTime: (nextTimeStr: string) => void;
  onChangeDuration: (nextDuration: number) => void;
  isQuarterBusy?: (startMin: number, durationMinutes: number) => boolean;
  inputClassName?: string;
}

/**
 * Reusable sub-hour Start Time (:00/:15/:30/:45 quick-snap + exact HH:MM input)
 * and Duration (10-240m presets + Custom numeric field) controls for both OS drawers.
 */
export const SubHourScheduleControls: React.FC<SubHourTimeSnapControlsProps> = memo(function SubHourScheduleControls({
  timeStr,
  durationMinutes,
  onChangeTime,
  onChangeDuration,
  isQuarterBusy,
  inputClassName = 'w-full h-10 sm:h-9 px-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1E1E24] text-base sm:text-xs text-slate-900 dark:text-white outline-none focus:border-teal-500'
}) {
  return (
    <div className="space-y-2.5 text-xs">
      <QuarterHourIntervalPicker
        timeStr={timeStr}
        durationMinutes={durationMinutes}
        onChangeTime={onChangeTime}
        isQuarterBusy={isQuarterBusy}
      />
      <DurationPresetPicker
        durationMinutes={durationMinutes}
        onChangeDuration={onChangeDuration}
        inputClassName={inputClassName}
      />
    </div>
  );
});
