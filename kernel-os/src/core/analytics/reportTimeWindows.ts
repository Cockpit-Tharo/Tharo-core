import { ReportScope } from './reportTypes';

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface ReportBucket {
  label: string;
  start: Date;
  end: Date;
}

export interface RollingReportWindow {
  scope: ReportScope;
  anchorDate: string; // YYYY-MM-DD in IST
  periodLabel: string;
  previousPeriodLabel: string;
  currentStart: Date;
  currentEnd: Date;
  prevStart: Date;
  prevEnd: Date;
  buckets: ReportBucket[];
}

export function normalizeReportScope(raw?: unknown): ReportScope | null {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (s === 'week' || s === 'month' || s === 'quarter' || s === 'year') {
    return s;
  }
  return null;
}

function getIstCalendarParts(date: Date): { year: number; month: number; day: number } {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  return {
    year: ist.getUTCFullYear(),
    month: ist.getUTCMonth(),
    day: ist.getUTCDate(),
  };
}

function formatIstIso(year: number, monthZeroBased: number, day: number): string {
  const d = new Date(Date.UTC(year, monthZeroBased, day, 12, 0, 0, 0));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

function formatIstDisplay(utcMidday: Date): string {
  const ist = new Date(utcMidday.getTime() + IST_OFFSET_MS);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dd = String(ist.getUTCDate()).padStart(2, '0');
  const mon = months[ist.getUTCMonth()] || 'Jan';
  const yyyy = ist.getUTCFullYear();
  return `${dd} ${mon} ${yyyy}`;
}

function formatBucketDay(date: Date): string {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${String(ist.getUTCDate()).padStart(2, '0')} ${months[ist.getUTCMonth()]}`;
}

function istDayStart(year: number, monthZeroBased: number, day: number): Date {
  return new Date(Date.UTC(year, monthZeroBased, day, 0, 0, 0, 0) - IST_OFFSET_MS);
}

function istDayEnd(year: number, monthZeroBased: number, day: number): Date {
  return new Date(Date.UTC(year, monthZeroBased, day, 23, 59, 59, 999) - IST_OFFSET_MS);
}

/**
 * Builds strict trailing windows ending at `min(requestedAnchorDate, yesterday)` in IST.
 * Never includes incomplete Today data so reports remain consistent and comparable.
 */
export function buildRollingReportWindow(
  scope: ReportScope,
  rawAnchorDate?: unknown,
  wallNow: Date = new Date()
): RollingReportWindow {
  const nowParts = getIstCalendarParts(wallNow);
  // Yesterday in IST
  const yesterdayMidUtc = new Date(Date.UTC(nowParts.year, nowParts.month, nowParts.day - 1, 12, 0, 0, 0));
  const yParts = {
    year: yesterdayMidUtc.getUTCFullYear(),
    month: yesterdayMidUtc.getUTCMonth(),
    day: yesterdayMidUtc.getUTCDate(),
  };

  let anchorMidUtc = yesterdayMidUtc;
  if (typeof rawAnchorDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawAnchorDate.trim())) {
    const [ry, rm, rd] = rawAnchorDate.trim().split('-').map(Number);
    const parsedUtc = new Date(Date.UTC(ry, rm - 1, rd, 12, 0, 0, 0));
    if (!Number.isNaN(parsedUtc.getTime()) && parsedUtc.getTime() < yesterdayMidUtc.getTime()) {
      anchorMidUtc = parsedUtc;
    }
  }

  const aYear = anchorMidUtc.getUTCFullYear();
  const aMonth = anchorMidUtc.getUTCMonth();
  const aDay = anchorMidUtc.getUTCDate();
  const anchorDate = formatIstIso(aYear, aMonth, aDay);

  const windowDays =
    scope === 'week' ? 7 : scope === 'month' ? 30 : scope === 'quarter' ? 90 : 365;

  const currentEnd = istDayEnd(aYear, aMonth, aDay);
  const currentStart = istDayStart(aYear, aMonth, aDay - (windowDays - 1));

  const prevEnd = new Date(currentStart.getTime() - 1);
  const prevStart = new Date(currentStart.getTime() - windowDays * DAY_MS);

  const buckets: ReportBucket[] = [];
  if (scope === 'week') {
    for (let i = 0; i < 7; i += 1) {
      const start = new Date(currentStart.getTime() + i * DAY_MS);
      const end = new Date(start.getTime() + DAY_MS - 1);
      buckets.push({ label: formatBucketDay(start), start, end });
    }
  } else if (scope === 'month') {
    for (let i = 0; i < 5; i += 1) {
      const start = new Date(currentStart.getTime() + i * 6 * DAY_MS);
      const end = i === 4 ? currentEnd : new Date(start.getTime() + 6 * DAY_MS - 1);
      buckets.push({
        label: `${formatBucketDay(start)} - ${formatBucketDay(end)}`,
        start,
        end,
      });
    }
  } else if (scope === 'quarter') {
    for (let i = 0; i < 3; i += 1) {
      const start = new Date(currentStart.getTime() + i * 30 * DAY_MS);
      const end = i === 2 ? currentEnd : new Date(start.getTime() + 30 * DAY_MS - 1);
      buckets.push({
        label: `${formatBucketDay(start)} - ${formatBucketDay(end)}`,
        start,
        end,
      });
    }
  } else {
    // Year: 12 segments spanning the 365 days ending at anchorDate
    const stepDays = Math.floor(365 / 12);
    for (let i = 0; i < 12; i += 1) {
      const start = new Date(currentStart.getTime() + i * stepDays * DAY_MS);
      const end = i === 11 ? currentEnd : new Date(start.getTime() + stepDays * DAY_MS - 1);
      buckets.push({ label: formatBucketDay(start), start, end });
    }
  }

  return {
    scope,
    anchorDate: anchorDate || formatIstIso(yParts.year, yParts.month, yParts.day),
    periodLabel: `${formatIstDisplay(currentStart)} - ${formatIstDisplay(currentEnd)}`,
    previousPeriodLabel: `${formatIstDisplay(prevStart)} - ${formatIstDisplay(prevEnd)}`,
    currentStart,
    currentEnd,
    prevStart,
    prevEnd,
    buckets,
  };
}
