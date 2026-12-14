export type WidgetTimeScope = 'day' | 'week' | 'month' | 'quarter' | 'year';

export const IST_OFFSET_MS = 330 * 60 * 1000;
const MONTH_SHORT_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export interface IstDateComponents {
  year: number;
  month: number; // 0-indexed (0..11)
  day: number; // 1..31
  dayOfWeek: number; // 0=Sun..6=Sat
  hours: number; // 0..23
  minutes: number; // 0..59
  isoDate: string; // YYYY-MM-DD
}

export function getIstComponents(date: Date = new Date()): IstDateComponents {
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth();
  const day = shifted.getUTCDate();
  return {
    year,
    month,
    day,
    dayOfWeek: shifted.getUTCDay(),
    hours: shifted.getUTCHours(),
    minutes: shifted.getUTCMinutes(),
    isoDate: `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
  };
}

export function makeIstDate(
  year: number,
  month: number,
  day: number,
  hour: number = 0,
  minute: number = 0,
  second: number = 0,
  ms: number = 0
): Date {
  return new Date(Date.UTC(year, month, day, hour, minute, second, ms) - IST_OFFSET_MS);
}

export interface TimeBucket {
  label: string;
  subLabel: string;
  start: Date;
  end: Date;
}

export interface TimeScopeWindow {
  scope: WidgetTimeScope;
  scopeStart: Date;
  scopeEnd: Date;
  prevStart: Date;
  prevEnd: Date;
  buckets: TimeBucket[];
}

export function normalizeWidgetTimeScope(
  raw?: unknown,
  fallback: WidgetTimeScope = 'week'
): WidgetTimeScope {
  const s = typeof raw === 'string' ? raw.toLowerCase().trim() : '';
  if (s === 'day' || s === 'week' || s === 'month' || s === 'quarter' || s === 'year') {
    return s;
  }
  return fallback;
}

export function isDateInRange(
  raw: Date | string | number | undefined | null,
  start: Date,
  end: Date
): boolean {
  if (!raw) return false;
  const ts = raw instanceof Date ? raw.getTime() : new Date(raw).getTime();
  if (Number.isNaN(ts)) return false;
  return ts >= start.getTime() && ts <= end.getTime();
}

export function buildTimeScopeWindow(
  scope: WidgetTimeScope,
  now: Date = new Date()
): TimeScopeWindow {
  const { year, month, day, dayOfWeek } = getIstComponents(now);

  if (scope === 'day') {
    const scopeStart = makeIstDate(year, month, day, 0, 0, 0, 0);
    const scopeEnd = makeIstDate(year, month, day, 23, 59, 59, 999);
    const prevStart = makeIstDate(year, month, day - 1, 0, 0, 0, 0);
    const prevEnd = makeIstDate(year, month, day - 1, 23, 59, 59, 999);
    const windows = [
      { label: '9 AM', subLabel: '09–11', h1: 9, h2: 10 },
      { label: '11 AM', subLabel: '11–01', h1: 11, h2: 12 },
      { label: '1 PM', subLabel: '01–03', h1: 13, h2: 14 },
      { label: '3 PM', subLabel: '03–05', h1: 15, h2: 16 },
      { label: '5 PM', subLabel: '05–07', h1: 17, h2: 18 },
      { label: '7 PM', subLabel: '07–10', h1: 19, h2: 22 }
    ];
    const buckets: TimeBucket[] = windows.map((w) => ({
      label: w.label,
      subLabel: w.subLabel,
      start: makeIstDate(year, month, day, w.h1, 0, 0, 0),
      end: makeIstDate(year, month, day, w.h2, 59, 59, 999)
    }));
    return { scope, scopeStart, scopeEnd, prevStart, prevEnd, buckets };
  }

  if (scope === 'month') {
    const scopeStart = makeIstDate(year, month, 1, 0, 0, 0, 0);
    const scopeEnd = makeIstDate(year, month + 1, 0, 23, 59, 59, 999);
    const prevStart = makeIstDate(year, month - 1, 1, 0, 0, 0, 0);
    const prevEnd = makeIstDate(year, month, 0, 23, 59, 59, 999);
    const lastDay = getIstComponents(scopeEnd).day;
    const weekRanges: Array<[number, number]> = [
      [1, 7],
      [8, 14],
      [15, 21],
      [22, lastDay]
    ];
    const buckets: TimeBucket[] = weekRanges.map(([d1, d2], idx) => ({
      label: `Wk ${idx + 1}`,
      subLabel: `Days ${d1}-${d2}`,
      start: makeIstDate(year, month, d1, 0, 0, 0, 0),
      end: makeIstDate(year, month, d2, 23, 59, 59, 999)
    }));
    return { scope, scopeStart, scopeEnd, prevStart, prevEnd, buckets };
  }

  if (scope === 'quarter') {
    const qtr = Math.floor(month / 3);
    const qMonths = [qtr * 3, qtr * 3 + 1, qtr * 3 + 2];
    const scopeStart = makeIstDate(year, qMonths[0], 1, 0, 0, 0, 0);
    const scopeEnd = makeIstDate(year, qMonths[2] + 1, 0, 23, 59, 59, 999);
    const prevStart = makeIstDate(year, qMonths[0] - 3, 1, 0, 0, 0, 0);
    const prevEnd = makeIstDate(year, qMonths[0], 0, 23, 59, 59, 999);
    const buckets: TimeBucket[] = qMonths.map((mIdx, idx) => {
      const mStart = makeIstDate(year, mIdx, 1, 0, 0, 0, 0);
      const mEnd = makeIstDate(year, mIdx + 1, 0, 23, 59, 59, 999);
      return {
        label: MONTH_SHORT_NAMES[mIdx % 12],
        subLabel: `Month ${idx + 1}`,
        start: mStart,
        end: mEnd
      };
    });
    return { scope, scopeStart, scopeEnd, prevStart, prevEnd, buckets };
  }

  if (scope === 'year') {
    const scopeStart = makeIstDate(year, 0, 1, 0, 0, 0, 0);
    const scopeEnd = makeIstDate(year, 11, 31, 23, 59, 59, 999);
    const prevStart = makeIstDate(year - 1, 0, 1, 0, 0, 0, 0);
    const prevEnd = makeIstDate(year - 1, 11, 31, 23, 59, 59, 999);
    const buckets: TimeBucket[] = MONTH_SHORT_NAMES.map((name, mIdx) => ({
      label: name,
      subLabel: `M${mIdx + 1}`,
      start: makeIstDate(year, mIdx, 1, 0, 0, 0, 0),
      end: makeIstDate(year, mIdx + 1, 0, 23, 59, 59, 999)
    }));
    return { scope, scopeStart, scopeEnd, prevStart, prevEnd, buckets };
  }

  // Default: 'week' (Mon - Sun in Asia/Kolkata)
  const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const scopeStart = makeIstDate(year, month, day + diffToMon, 0, 0, 0, 0);
  const scopeEnd = new Date(scopeStart.getTime() + 7 * 86400000 - 1);
  const prevStart = new Date(scopeStart.getTime() - 7 * 86400000);
  const prevEnd = new Date(scopeStart.getTime() - 1);
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const buckets: TimeBucket[] = days.map((label, idx) => {
    const dStart = new Date(scopeStart.getTime() + idx * 86400000);
    const dEnd = new Date(dStart.getTime() + 86400000 - 1);
    const dIst = getIstComponents(dStart);
    return {
      label,
      subLabel: `${dIst.day} ${MONTH_SHORT_NAMES[dIst.month]}`,
      start: dStart,
      end: dEnd
    };
  });
  return { scope: 'week', scopeStart, scopeEnd, prevStart, prevEnd, buckets };
}
