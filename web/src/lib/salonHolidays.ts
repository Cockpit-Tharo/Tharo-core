import { parseHHMMToMinutes } from '@/lib/scheduleGrid';

export interface SalonHoliday {
  date: string; // "YYYY-MM-DD"
  name: string;
  isFullDay?: boolean;
  closedFrom?: string; // "HH:mm"
  closedTo?: string;   // "HH:mm"
}

export interface EvaluatedHolidayStatus {
  isHoliday: boolean;
  isFullDay: boolean;
  isWeeklyOff?: boolean;
  name: string;
  closedFrom?: string;
  closedTo?: string;
}

/**
 * Evaluates whether a YYYY-MM-DD date has a configured full-day holiday,
 * half-day / custom closure window, or recurring weekly off day.
 */
export function evaluateSalonHolidayOnDate(
  dateIso: string,
  holidays: SalonHoliday[],
  weeklyOffDays: number[],
  holidayExceptions: string[] = []
): EvaluatedHolidayStatus | null {
  if (!dateIso) return null;

  const specific = holidays.find((h) => h.date === dateIso);
  if (specific) {
    if (holidayExceptions.includes(dateIso)) return null;
    const isFullDay = specific.isFullDay !== false;
    return {
      isHoliday: true,
      isFullDay,
      name: specific.name || 'Salon Holiday',
      closedFrom: !isFullDay ? specific.closedFrom : undefined,
      closedTo: !isFullDay ? specific.closedTo : undefined,
    };
  }

  if (holidayExceptions.includes(dateIso)) return null;

  const [y, m, d] = dateIso.split('-').map(Number);
  if (Number.isNaN(y) || Number.isNaN(m) || Number.isNaN(d)) return null;
  const dayOfWeek = new Date(y, m - 1, d).getDay();
  if (weeklyOffDays.includes(dayOfWeek)) {
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return {
      isHoliday: true,
      isFullDay: true,
      isWeeklyOff: true,
      name: `Weekly Off (${dayNames[dayOfWeek]})`,
    };
  }

  return null;
}

/**
 * Returns true when an appointment interval [startMin, startMin + durationMin)
 * falls inside a full-day closure or overlaps a half-day closure window.
 */
export function isIntervalBlockedByHoliday(
  startMin: number,
  durationMin: number,
  status: EvaluatedHolidayStatus | null
): boolean {
  if (!status || !status.isHoliday) return false;
  if (status.isFullDay) return true;
  if (!status.closedFrom || !status.closedTo) return false;

  const closedStart = parseHHMMToMinutes(status.closedFrom);
  const closedEnd = parseHHMMToMinutes(status.closedTo);
  if (closedEnd <= closedStart) return false;

  const apptEnd = startMin + Math.max(10, Number(durationMin) || 30);
  return startMin < closedEnd && apptEnd > closedStart;
}

export function formatHolidayTimingBadge(holiday: Pick<SalonHoliday, 'isFullDay' | 'closedFrom' | 'closedTo'>): string {
  if (holiday.isFullDay === false && holiday.closedFrom && holiday.closedTo) {
    return `Half Day · ${holiday.closedFrom}–${holiday.closedTo}`;
  }
  return 'Full Day';
}
