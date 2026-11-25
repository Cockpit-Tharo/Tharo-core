export type SalonActorRoleScope =
  | 'super_admin'
  | 'branch_manager'
  | 'stylist'
  | 'frontdesk'
  | 'finance';

export type SalonWorkStyleTag =
  | 'high_velocity'
  | 'specialty_precision'
  | 'queue_optimizer'
  | 'balanced_flow'
  | 'ready_shift';

export type SalonGreetingPhase =
  | 'opening'
  | 'morning'
  | 'afternoon'
  | 'evening'
  | 'closing'
  | 'leaving'
  | 'scoped';

export interface SalonHolidayGreetingStatus {
  isHoliday: boolean;
  isFullDay: boolean;
  isWeeklyOff?: boolean;
  isOverrideOpen?: boolean;
  name: string;
  dayName?: string;
  closedFrom?: string;
  closedTo?: string;
}

export interface SalonGreetingBenchmarksPayload {
  roleScope: SalonActorRoleScope;
  branchId: string;
  branchName: string;
  holidayStatus?: SalonHolidayGreetingStatus | null;
  selectedDateHolidayStatus?: SalonHolidayGreetingStatus | null;
  personContext: {
    staffId?: string;
    staffName?: string;
    stationLabel?: string;
    specialtyFocus?: string;
    shiftStart: string;
    shiftEnd: string;
    workedMinutesToday: number;
    clockInIso?: string;
    clockOutIso?: string;
    workStyleTag: SalonWorkStyleTag;
  };
  today: {
    completedCount: number;
    inChairCount: number;
    pendingCount: number;
    remainingCount: number;
    totalCount: number;
    cancelledCount: number;
    waitlistCount: number;
    avgWaitMins: number;
    avgTurnaroundMins: number;
    activeStylistsCount?: number;
    inUseStations?: number;
    totalStations?: number;
    settledBillsCount?: number;
    grossAmount?: number;
    expensesAmount?: number;
    netProfitAmount?: number;
    marginPct?: number;
    lowStockCount?: number;
  };
  scopeStats: {
    scope: string;
    completedCount: number;
    remainingCount: number;
    totalCount: number;
    avgWaitMins: number;
    prevCompletedCount: number;
    settledBillsCount?: number;
    grossAmount?: number;
    revGrowthPct?: number;
  };
  selectedDateStats?: {
    dateIso: string;
    isPast: boolean;
    isFuture: boolean;
    completedCount: number;
    totalCount: number;
    grossAmount?: number;
  };
  benchmarks: {
    yesterdayCompletedByNow: number;
    yesterdayTotalCompleted: number;
    yesterdayAvgTurnaroundMins: number;
    last30DaysAvgDailyCompleted: number;
    last30DaysAvgTurnaroundMins: number;
    last30DaysAvgDailyGross?: number;
    avgMinutesSavedVsYesterday: number;
    avgMinutesSavedVsMonth: number;
    paceDeltaSameHourVsYesterday: number;
    paceDeltaVsMonthlyDailyAvg: number;
  };
}

export interface AuthOperatorProfile {
  name?: string;
  displayName?: string;
  email?: string;
  role?: string;
}

export interface ResolvedSalonIdentity {
  fullName: string;
  firstName: string;
  sirOrName: string;
  email?: string;
  roleId?: string;
  personaRole: string;
  roleScope: SalonActorRoleScope;
  staffId?: string;
  branchId: string;
  isolationKey: string;
}

export interface SalonGreetingSlide {
  id: string;
  headline: string;
  subtitle: string;
}

const FEMALE_SALON_NAMES = new Set([
  'zoya',
  'ananya',
  'natasha',
  'sarah',
  'priya',
  'simran',
  'meera',
  'kavita',
  'aisha',
  'riya',
  'neha',
  'pooja',
  'shreya',
  'divya',
]);

const SYNTHETIC_DEV_USER_RE = /^(dev\s*super\s*admin|system\s*admin|demo\s*admin|admin)$/i;
export const GREETING_WINDOW_MS = 30 * 60 * 1000;

function countNoun(count: number, singular: string, plural?: string): string {
  const safeCount = Math.round(Number(count || 0));
  const label = safeCount === 1 ? singular : plural || `${singular}s`;
  return `${safeCount} ${label}`;
}

function sanitizeHeadline(text: string): string {
  // Permanent UI design rules: no trailing period at the end of headings, no em-dashes.
  return text
    .replace(/[—–]+/g, ',')
    .replace(/\.\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeSubtitle(text: string): string {
  return text
    .replace(/[—–]+/g, ',')
    .replace(/\.\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatFirstName(rawName: string, isSalonContext = true): string {
  const cleaned = (rawName || '')
    .trim()
    .replace(isSalonContext ? /^dr\.?\s+/i : /^$/, '')
    .trim();
  if (!cleaned) return 'there';
  const token = cleaned.split(/\s+/)[0] || '';
  if (!token) return 'there';
  return token.charAt(0).toUpperCase() + token.slice(1);
}

function formatDurationCompact(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  if (mins < 60) return countNoun(mins, 'min', 'mins');
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : countNoun(hrs, 'hr', 'hrs');
}

function formatInr(amount?: number): string {
  const safe = Math.round(Number(amount || 0));
  return `₹${safe.toLocaleString('en-IN')}`;
}

function parseClockMinutes(hhmm?: string): number | null {
  if (!hhmm) return null;
  const match = hhmm.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) return null;
  let hh = Number(match[1]);
  const mm = Number(match[2]);
  const meridiem = match[3]?.toUpperCase();
  if (meridiem === 'PM' && hh < 12) hh += 12;
  if (meridiem === 'AM' && hh === 12) hh = 0;
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

function format12HourClock(hhmm?: string): string {
  const mins = parseClockMinutes(hhmm);
  if (mins === null) return hhmm || '7:30 PM';
  const hh24 = Math.floor(mins / 60);
  const mm = mins % 60;
  const suffix = hh24 >= 12 ? 'PM' : 'AM';
  const hh12 = hh24 % 12 === 0 ? 12 : hh24 % 12;
  return `${hh12}:${String(mm).padStart(2, '0')} ${suffix}`;
}

function formatHumanDate(isoDate: string): string {
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return isoDate;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function inferSalonRoleScope(roleHint: string, jwtRole?: string): SalonActorRoleScope {
  const normalizedJwt = String(jwtRole || '').toUpperCase();
  const isRestrictedJwt = normalizedJwt === 'AGENT' || normalizedJwt === 'VIEWER';
  const lower = (roleHint || '').toLowerCase();

  if (/front[\s_-]?desk|reception|guest[\s_-]?relations/.test(lower)) return 'frontdesk';
  if (/finance|accountant|inventory[\s_-]?accountant|stock/.test(lower)) return 'finance';
  if (/stylist|esthetician|colorist|therapist|barber|role_master_stylist|role_dentist/.test(lower)) {
    return 'stylist';
  }
  if (!isRestrictedJwt && /super[\s_-]?admin|tenant[\s_-]?admin|owner|founder|role_super_admin/.test(lower)) {
    return 'super_admin';
  }
  if (/branch[\s_-]?manager|director|spa[\s_-]?manager|floor[\s_-]?manager|role_salon_director|role_branch_manager|ops/.test(lower)) {
    return 'branch_manager';
  }
  return !isRestrictedJwt && (normalizedJwt === 'SUPER_ADMIN' || normalizedJwt === 'TENANT_ADMIN')
    ? 'super_admin'
    : 'stylist';
}

export function resolveSalonActorIdentity(params: {
  tenantId?: string;
  branch?: { id?: string; branchId?: string; name?: string; branchManager?: string; workingHours?: string } | null;
  selectedPersona: { id: string; name: string; role: string; designation?: string };
  staffList: Array<{ id?: string; staffId?: string; name: string; email?: string; roleId?: string; roleName?: string; branchId?: string }>;
  authUser?: AuthOperatorProfile | null;
}): ResolvedSalonIdentity {
  const { tenantId = 'tharo-demo', branch, selectedPersona, staffList, authUser } = params;
  const branchId = branch?.id || branch?.branchId || 'main';
  const jwtRoleUpper = String(authUser?.role || '').toUpperCase();
  const isRestrictedJwt = jwtRoleUpper === 'AGENT' || jwtRoleUpper === 'VIEWER';

  const authRawName = (authUser?.displayName || authUser?.name || '').trim();
  const hasGenuineAuthName = Boolean(authRawName && !SYNTHETIC_DEV_USER_RE.test(authRawName));

  // Branch-scoped staff lookup (strictly inside active branch or 'all').
  const branchScopedStaff = staffList.filter(
    (s) => !s.branchId || s.branchId === 'all' || s.branchId === branchId
  );

  const authStaffMatch =
    hasGenuineAuthName || authUser?.email
      ? branchScopedStaff.find((s) => {
          if (authUser?.email && s.email && s.email.toLowerCase() === authUser.email.toLowerCase()) {
            return true;
          }
          return Boolean(
            authRawName &&
              s.name.trim().toLowerCase().replace(/^dr\.?\s+/, '') ===
                authRawName.toLowerCase().replace(/^dr\.?\s+/, '')
          );
        })
      : undefined;

  const personaStaffMatch = branchScopedStaff.find((s) => {
    const pName = selectedPersona.name.trim().toLowerCase().replace(/^dr\.?\s+/, '');
    const sName = s.name.trim().toLowerCase().replace(/^dr\.?\s+/, '');
    return Boolean(pName && sName && sName === pName);
  });

  // If signed in with non-admin staff credentials, always honor their authenticated identity.
  const useAuthIdentity =
    isRestrictedJwt || (selectedPersona.id === 'super_admin' && hasGenuineAuthName);

  const fullName = useAuthIdentity
    ? authRawName || selectedPersona.name
    : selectedPersona.name;

  const matchedStaff = useAuthIdentity ? authStaffMatch : personaStaffMatch;
  const firstName = formatFirstName(fullName, true);
  const firstLower = firstName.toLowerCase();
  const sirOrName = FEMALE_SALON_NAMES.has(firstLower) ? firstName : 'Sir';

  const roleHint = useAuthIdentity
    ? `${matchedStaff?.roleId || ''} ${matchedStaff?.roleName || ''} ${authUser?.role || selectedPersona.role}`
    : `${matchedStaff?.roleId || ''} ${matchedStaff?.roleName || ''} ${selectedPersona.role} ${selectedPersona.designation || ''}`;

  const roleScope = inferSalonRoleScope(roleHint, authUser?.role);
  const actorId =
    matchedStaff?.staffId ||
    matchedStaff?.id ||
    (useAuthIdentity ? authUser?.email : selectedPersona.id) ||
    firstLower;

  return {
    fullName,
    firstName,
    sirOrName,
    email: matchedStaff?.email || (useAuthIdentity ? authUser?.email : undefined),
    roleId: matchedStaff?.roleId,
    personaRole: matchedStaff?.roleName || selectedPersona.role,
    roleScope,
    staffId: matchedStaff?.staffId || matchedStaff?.id,
    branchId,
    isolationKey: `${tenantId}::${branchId}::${roleScope}::${String(actorId).toLowerCase()}`,
  };
}

export function getIsolatedUsageStorageKey(isolationKey: string, todayIso: string): string {
  return `tharo_salon_usage::${isolationKey}::${todayIso}`;
}

export function getPhaseArrivalStorageKey(
  isolationKey: string,
  todayIso: string,
  phase: SalonGreetingPhase
): string {
  return `tharo_salon_phase_arrival::${isolationKey}::${todayIso}::${phase}`;
}

export function computeSalonClockPhase(params: {
  now: Date;
  shiftEnd?: string;
  completedCount: number;
  remainingCount: number;
  inChairCount: number;
}): 'opening' | 'morning' | 'afternoon' | 'evening' | 'closing' | 'leaving' {
  const { now, shiftEnd, completedCount, remainingCount, inChairCount } = params;
  const minsOfDay = now.getHours() * 60 + now.getMinutes();
  const shiftEndMins = parseClockMinutes(shiftEnd);
  const closingThresholdMins =
    shiftEndMins !== null ? Math.max(19 * 60 + 30, shiftEndMins) : 20 * 60 + 30;

  const isAllDoneEvening =
    minsOfDay >= 19 * 60 + 30 && completedCount > 0 && remainingCount === 0 && inChairCount === 0;
  const isLeavingHours = minsOfDay >= closingThresholdMins || minsOfDay < 5 * 60;

  if (isLeavingHours || isAllDoneEvening) return 'leaving';
  if (minsOfDay < 9 * 60 + 30) return 'opening';
  if (minsOfDay < 12 * 60) return 'morning';
  if (minsOfDay < 17 * 60) return 'afternoon';
  if (minsOfDay < 19 * 60 + 30) return 'evening';
  return 'closing';
}

export function buildSalonGreetingSequence(params: {
  now: Date;
  identity: ResolvedSalonIdentity;
  benchmarks: SalonGreetingBenchmarksPayload;
  timeScope: string;
  selectedDate: string;
  localTodayIso: string;
  localUsageMinutes: number;
  phaseElapsedMs?: number;
}): {
  phase: SalonGreetingPhase;
  isGreetingWindowActive: boolean;
  slides: SalonGreetingSlide[];
} {
  const {
    now,
    identity,
    benchmarks: data,
    timeScope,
    selectedDate,
    localTodayIso,
    localUsageMinutes,
    phaseElapsedMs = 0,
  } = params;

  const name = identity.firstName === 'there' ? identity.sirOrName : identity.firstName;
  const respectful =
    identity.sirOrName !== name && !FEMALE_SALON_NAMES.has(name.toLowerCase())
      ? identity.sirOrName
      : name;
  const minsOfDay = now.getHours() * 60 + now.getMinutes();
  const effectiveWorkedMins = Math.max(
    data.personContext.workedMinutesToday || 0,
    localUsageMinutes || 0
  );
  const workedLabel = formatDurationCompact(effectiveWorkedMins);
  const shiftStartFmt = format12HourClock(data.personContext.shiftStart);
  const shiftEndFmt = format12HourClock(data.personContext.shiftEnd);

  const {
    completedCount,
    inChairCount,
    pendingCount,
    remainingCount,
    totalCount,
    waitlistCount,
    avgWaitMins,
    avgTurnaroundMins,
    activeStylistsCount,
    inUseStations,
    totalStations,
    settledBillsCount,
    grossAmount,
    expensesAmount,
    lowStockCount,
  } = data.today;

  const {
    yesterdayCompletedByNow,
    yesterdayTotalCompleted,
    yesterdayAvgTurnaroundMins,
    last30DaysAvgDailyCompleted,
    last30DaysAvgTurnaroundMins,
    avgMinutesSavedVsYesterday,
    avgMinutesSavedVsMonth,
    paceDeltaSameHourVsYesterday,
    paceDeltaVsMonthlyDailyAvg,
  } = data.benchmarks;

  const stationLabel = data.personContext.stationLabel || 'your station';
  const specialty = data.personContext.specialtyFocus || 'client treatments';
  const safeTotalStations = Math.max(1, totalStations ?? 6);
  const isFinancialAllowed =
    data.roleScope === 'super_admin' ||
    data.roleScope === 'branch_manager' ||
    data.roleScope === 'finance';

  // Keep time greeting ("Good morning / Good afternoon / Good evening") active for the first 30 minutes of each shift phase.
  const isWithinHalfHourGreeting = phaseElapsedMs < GREETING_WINDOW_MS;

  const getTimeSalutationHeadline = (
    p: 'opening' | 'morning' | 'afternoon' | 'evening' | 'closing'
  ): string => {
    if (p === 'opening' || p === 'morning') return `Good morning, ${name}!`;
    if (p === 'afternoon') return `Good afternoon, ${name}!`;
    if (p === 'evening') return `Good evening, ${name}!`;
    return `Almost closing time, ${name}!`;
  };

  // 1. Non-Today Date View
  if (selectedDate !== localTodayIso && data.selectedDateStats) {
    const sel = data.selectedDateStats;
    const dateLabel = formatHumanDate(sel.dateIso);
    const selHoliday = data.selectedDateHolidayStatus;
    const timeHeadline =
      minsOfDay < 12 * 60
        ? `Good morning, ${name}!`
        : minsOfDay < 17 * 60
          ? `Good afternoon, ${name}!`
          : `Good evening, ${name}!`;

    const leadText = selHoliday?.isHoliday
      ? selHoliday.isFullDay
        ? selHoliday.isWeeklyOff
          ? `${dateLabel} is a ${selHoliday.dayName || 'weekly'} holiday`
          : `Closed on ${dateLabel} for ${selHoliday.name}`
        : `Half-day closure on ${dateLabel} for ${selHoliday.name}`
      : selHoliday?.isOverrideOpen
        ? `Special working day open on ${dateLabel}`
        : sel.isPast
          ? sel.totalCount > 0
            ? `${countNoun(sel.completedCount, 'visit')} completed on ${dateLabel}`
            : `No visits logged on ${dateLabel}`
          : sel.totalCount > 0
            ? `${countNoun(sel.totalCount, 'booking')} lined up for ${dateLabel}`
            : `Schedule is open on ${dateLabel}`;

    const detailText = selHoliday?.isHoliday
      ? selHoliday.isFullDay
        ? `No regular floor shifts are scheduled for this day`
        : `Closure window from ${format12HourClock(selHoliday.closedFrom)} to ${format12HourClock(selHoliday.closedTo)}`
      : selHoliday?.isOverrideOpen
        ? `${countNoun(sel.totalCount, 'booking')} scheduled despite regular holiday settings`
        : sel.isPast && isFinancialAllowed && typeof sel.grossAmount === 'number' && sel.totalCount > 0
          ? `${formatInr(sel.grossAmount)} settled across completed appointments`
          : `${workedLabel} active in your cockpit today`;

    return {
      phase: 'scoped',
      isGreetingWindowActive: true,
      slides: [
        {
          id: 'date-overview',
          headline: sanitizeHeadline(isWithinHalfHourGreeting ? timeHeadline : leadText),
          subtitle: sanitizeSubtitle(
            isWithinHalfHourGreeting
              ? `${leadText}. ${detailText}`
              : `${leadText} — ${detailText}`.replace(/[—–]+/g, ',')
          ),
        },
      ],
    };
  }

  // 2. Multi-Day Horizon (Week / Month / Quarter / Year)
  if (timeScope !== 'day') {
    const scopeNameMap: Record<string, string> = {
      week: 'this week',
      month: 'this month',
      quarter: 'this quarter',
      year: 'this year',
    };
    const scopeLabel = scopeNameMap[timeScope] || `this ${timeScope}`;
    const sc = data.scopeStats;
    const timeHeadline =
      minsOfDay < 12 * 60
        ? `Good morning, ${name}!`
        : minsOfDay < 17 * 60
          ? `Good afternoon, ${name}!`
          : `Good evening, ${name}!`;

    const leadText =
      sc.totalCount > 0
        ? `${countNoun(sc.completedCount, 'visit')} completed ${scopeLabel}`
        : `No visits logged ${scopeLabel} yet`;

    const detailText =
      sc.totalCount > 0
        ? isFinancialAllowed && typeof sc.grossAmount === 'number'
          ? `${formatInr(sc.grossAmount)} settled with ${countNoun(sc.remainingCount, 'visit')} remaining vs ${sc.prevCompletedCount} previously`
          : `${countNoun(sc.remainingCount, 'upcoming booking', 'upcoming bookings')} ahead vs ${sc.prevCompletedCount} finished previously`
        : `${workedLabel} active in your cockpit today`;

    return {
      phase: 'scoped',
      isGreetingWindowActive: isWithinHalfHourGreeting,
      slides: [
        {
          id: `scope-${timeScope}`,
          headline: sanitizeHeadline(isWithinHalfHourGreeting ? timeHeadline : leadText),
          subtitle: sanitizeSubtitle(
            isWithinHalfHourGreeting ? `${leadText}, ${detailText}` : detailText
          ),
        },
      ],
    };
  }

  // 3. Today Lifecycle Phase
  const phase = computeSalonClockPhase({
    now,
    shiftEnd: data.personContext.shiftEnd,
    completedCount,
    remainingCount,
    inChairCount,
  });

  if (phase === 'leaving') {
    const endDetail =
      completedCount > 0
        ? data.roleScope === 'stylist'
          ? `Let's meet tomorrow! Finished ${countNoun(completedCount, 'session')} across ${workedLabel} today${
              avgMinutesSavedVsYesterday > 0
                ? `, ${countNoun(avgMinutesSavedVsYesterday, 'min')} faster than yesterday`
                : ''
            }`
          : `Let's meet tomorrow! Wrapped ${countNoun(completedCount, 'completed visit')} across ${workedLabel}${
              isFinancialAllowed && typeof grossAmount === 'number' && grossAmount > 0
                ? ` with ${formatInr(grossAmount)} settled`
                : ''
            }`
        : `Let's meet tomorrow! Stations are winding down after ${workedLabel} active today`;

    const slides: SalonGreetingSlide[] = [
      {
        id: 'leaving-primary',
        headline: sanitizeHeadline(`Have a great time, ${respectful}!`),
        subtitle: sanitizeSubtitle(endDetail),
      },
    ];

    if (completedCount > 0) {
      slides.push({
        id: 'leaving-summary',
        headline: sanitizeHeadline(`Have a great evening, ${name}!`),
        subtitle: sanitizeSubtitle(
          yesterdayTotalCompleted > 0
            ? `See you tomorrow! Completed ${countNoun(completedCount, 'visit')} today vs ${yesterdayTotalCompleted} yesterday`
            : endDetail
        ),
      });
    }

    return {
      phase,
      isGreetingWindowActive: true,
      slides,
    };
  }

  const greetingHeadline = getTimeSalutationHeadline(phase);
  const slides: SalonGreetingSlide[] = [];
  const isZeroState = totalCount === 0 && completedCount === 0 && (settledBillsCount || 0) === 0;
  const holiday = data.holidayStatus;

  // Full-Day Holiday or Weekly Off (e.g. Wednesday set as holiday in Salon settings)
  if (holiday?.isHoliday && holiday.isFullDay) {
    const dayLabel =
      holiday.dayName ||
      ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][now.getDay()];

    if (holiday.isWeeklyOff) {
      if (isWithinHalfHourGreeting) {
        slides.push({
          id: `weekly-off-1-${phase}`,
          headline: sanitizeHeadline(greetingHeadline),
          subtitle: sanitizeSubtitle(`Today is your ${dayLabel} holiday, all stations are closed`),
        });
        slides.push({
          id: `weekly-off-2-${phase}`,
          headline: sanitizeHeadline(`Hi ${name}!`),
          subtitle: sanitizeSubtitle(`Enjoy your ${dayLabel} off! Bookings resume on your next working day`),
        });
        slides.push({
          id: `weekly-off-3-${phase}`,
          headline: sanitizeHeadline(`Hello ${respectful}!`),
          subtitle: sanitizeSubtitle(`No regular floor shifts scheduled during today's ${dayLabel} holiday`),
        });
      } else {
        slides.push({
          id: 'weekly-off-active',
          headline: sanitizeHeadline(`Enjoy your ${dayLabel} holiday, ${name}!`),
          subtitle: sanitizeSubtitle(`All stations are closed for today's weekly off`),
        });
      }
    } else {
      if (isWithinHalfHourGreeting) {
        slides.push({
          id: `holiday-1-${phase}`,
          headline: sanitizeHeadline(greetingHeadline),
          subtitle: sanitizeSubtitle(`Closed today for ${holiday.name}, wishing you a relaxing holiday!`),
        });
        slides.push({
          id: `holiday-2-${phase}`,
          headline: sanitizeHeadline(`Happy ${holiday.name}, ${name}!`),
          subtitle: sanitizeSubtitle(`Enjoy your day off! Regular bookings resume tomorrow`),
        });
      } else {
        slides.push({
          id: 'holiday-active',
          headline: sanitizeHeadline(`Happy ${holiday.name}, ${name}!`),
          subtitle: sanitizeSubtitle(`The studio is closed today and regular appointments resume tomorrow`),
        });
      }
    }

    return {
      phase,
      isGreetingWindowActive: isWithinHalfHourGreeting,
      slides,
    };
  }

  // Half-Day Holiday Window (partial closure hours today)
  const halfDayInfo = (() => {
    if (!holiday?.isHoliday || holiday.isFullDay || !holiday.closedFrom || !holiday.closedTo) {
      return null;
    }
    const fromMins = parseClockMinutes(holiday.closedFrom);
    const toMins = parseClockMinutes(holiday.closedTo);
    const fromFmt = format12HourClock(holiday.closedFrom);
    const toFmt = format12HourClock(holiday.closedTo);
    if (fromMins !== null && toMins !== null) {
      if (minsOfDay < fromMins) {
        return {
          lead: `Half-day holiday today for ${holiday.name}`,
          detail: `Studio closes at ${fromFmt} (${workedLabel} active today)`,
        };
      }
      if (minsOfDay < toMins) {
        return {
          lead: `Closed now for ${holiday.name}!`,
          detail: `Closure runs from ${fromFmt} to ${toFmt}, enjoy the rest of your day`,
        };
      }
      return {
        lead: `${holiday.name} closure has wrapped up`,
        detail: `Holiday window ran from ${fromFmt} to ${toFmt}`,
      };
    }
    return {
      lead: `Half-day holiday today for ${holiday.name}`,
      detail: `Closure scheduled from ${fromFmt} to ${toFmt}`,
    };
  })();

  if (isZeroState) {
    // Authentic Zero-Data Day: 3 separated tiers (Greeting -> Operational Focus -> Live Shift Details)
    const readyLeadByRole: Record<SalonActorRoleScope, string> = {
      stylist: `Your ${stationLabel} schedule is open today`,
      frontdesk: `Reception desk is clear and ready`,
      finance:
        (lowStockCount ?? 0) > 0
          ? `${countNoun(lowStockCount ?? 0, 'low-stock item')} need attention`
          : `Billing registers and stock checks are clear`,
      branch_manager: `${countNoun(safeTotalStations, 'station')} ${safeTotalStations === 1 ? 'is' : 'are'} ready for guests`,
      super_admin: `${countNoun(safeTotalStations, 'station')} ${safeTotalStations === 1 ? 'is' : 'are'} ready for guests`,
    };

    const readyDetailByRole: Record<SalonActorRoleScope, string> = {
      stylist: `${workedLabel} active on shift focusing on ${specialty} through ${shiftEndFmt}`,
      frontdesk: `${workedLabel} active at the desk, open for walk-ins or advance check-ins`,
      finance:
        (lowStockCount ?? 0) > 0
          ? `${workedLabel} active while registers await today's first bill`
          : `${workedLabel} active today with healthy inventory across all shelves`,
      branch_manager: `${workedLabel} active with open floor slots through ${shiftEndFmt}`,
      super_admin: `${workedLabel} active today with open walk-in and booking slots`,
    };

    if (isWithinHalfHourGreeting) {
      slides.push({
        id: `zero-greet-1-${phase}`,
        headline: sanitizeHeadline(greetingHeadline),
        subtitle: sanitizeSubtitle(
          halfDayInfo
            ? `${halfDayInfo.lead}, ${halfDayInfo.detail}`
            : holiday?.isOverrideOpen
              ? `Special working day open today across ${countNoun(safeTotalStations, 'station')}`
              : readyLeadByRole[data.roleScope]
        ),
      });

      slides.push({
        id: `zero-greet-2-${phase}`,
        headline: sanitizeHeadline(`Hi ${name}!`),
        subtitle: sanitizeSubtitle(`How is today looking?`),
      });

      slides.push({
        id: `zero-greet-3-${phase}`,
        headline: sanitizeHeadline(`Hello ${respectful}!`),
        subtitle: sanitizeSubtitle(
          data.roleScope === 'finance'
            ? `Everything is balanced and ready!`
            : `Ready whenever guests arrive!`
        ),
      });

      slides.push({
        id: `zero-greet-4-${phase}`,
        headline: sanitizeHeadline(greetingHeadline),
        subtitle: sanitizeSubtitle(readyDetailByRole[data.roleScope]),
      });
    } else {
      slides.push({
        id: 'zero-active-1',
        headline: sanitizeHeadline(
          halfDayInfo
            ? halfDayInfo.lead
            : data.roleScope === 'stylist'
              ? `Your ${stationLabel} schedule is ready, ${name}!`
              : `${countNoun(safeTotalStations, 'station')} ${safeTotalStations === 1 ? 'is' : 'are'} ready for guests!`
        ),
        subtitle: sanitizeSubtitle(
          halfDayInfo ? halfDayInfo.detail : readyDetailByRole[data.roleScope]
        ),
      });

      slides.push({
        id: 'zero-active-2',
        headline: sanitizeHeadline(
          effectiveWorkedMins >= 15
            ? `${workedLabel} active on shift today, ${name}!`
            : `${shiftStartFmt} to ${shiftEndFmt} shift is clear!`
        ),
        subtitle: sanitizeSubtitle(readyLeadByRole[data.roleScope]),
      });
    }

    return {
      phase,
      isGreetingWindowActive: isWithinHalfHourGreeting,
      slides,
    };
  }

  // Live Active Data Slides: clean 2-line hierarchy (Greeting -> Focused Status)
  let taskHeadlineAfterHalfHour = '';
  let taskLead = '';
  let taskDetail = '';

  if (data.roleScope === 'stylist') {
    taskHeadlineAfterHalfHour =
      remainingCount === 0
        ? `All ${countNoun(completedCount, 'session')} completed today!`
        : `${countNoun(completedCount, 'session')} done, ${countNoun(remainingCount, 'remaining')} today`;
    taskLead =
      remainingCount === 0
        ? `You completed all ${countNoun(completedCount, 'session')} at ${stationLabel}`
        : `${countNoun(completedCount, 'session')} finished and ${countNoun(remainingCount, 'remaining')} at ${stationLabel}`;
    taskDetail = `${countNoun(inChairCount, 'client')} in chair now and ${countNoun(pendingCount, 'upcoming visit', 'upcoming visits')} before ${shiftEndFmt}`;
  } else if (data.roleScope === 'frontdesk') {
    taskHeadlineAfterHalfHour = `${countNoun(completedCount, 'check-in')} completed and ${countNoun(pendingCount, 'arrival')} ahead!`;
    taskLead = `${countNoun(completedCount, 'guest visit')} checked in with ${countNoun(pendingCount, 'arrival')} ahead`;
    taskDetail = `${countNoun(waitlistCount, 'guest')} waiting in the lobby averaging ${countNoun(avgWaitMins, 'min')} across ${inUseStations ?? 0} of ${safeTotalStations} stations`;
  } else if (data.roleScope === 'finance') {
    taskHeadlineAfterHalfHour = `${formatInr(grossAmount)} settled across ${countNoun(settledBillsCount ?? 0, 'bill')}!`;
    taskLead = `${formatInr(grossAmount)} collected across ${countNoun(settledBillsCount ?? 0, 'bill')} today`;
    taskDetail = `${formatInr(expensesAmount)} in operating spend${
      (lowStockCount ?? 0) > 0
        ? ` and ${countNoun(lowStockCount ?? 0, 'low-stock item')} needing reorder`
        : ' with all stock levels healthy'
    }`;
  } else if (data.roleScope === 'branch_manager') {
    taskHeadlineAfterHalfHour = `${countNoun(completedCount, 'visit')} completed, ${countNoun(remainingCount, 'remaining')} today`;
    taskLead = `${countNoun(completedCount, 'visit')} done with ${countNoun(remainingCount, 'remaining')} on the floor`;
    taskDetail = `${countNoun(inChairCount, 'client')} in chair across ${inUseStations ?? 0} of ${safeTotalStations} stations with ${countNoun(activeStylistsCount ?? 0, 'stylist')} active`;
  } else {
    taskHeadlineAfterHalfHour = `${countNoun(completedCount, 'visit')} completed and ${countNoun(remainingCount, 'remaining')} today!`;
    taskLead = `${countNoun(completedCount, 'visit')} completed with ${countNoun(remainingCount, 'remaining')} on today's schedule`;
    taskDetail = `${formatInr(grossAmount)} settled across ${countNoun(settledBillsCount ?? 0, 'bill')} with ${countNoun(waitlistCount, 'guest')} waiting in lobby`;
  }

  // Slide 1: Big Greeting (30m) + Clean Task Focus below
  slides.push({
    id: `tasks-${data.roleScope}`,
    headline: sanitizeHeadline(isWithinHalfHourGreeting ? greetingHeadline : taskHeadlineAfterHalfHour),
    subtitle: sanitizeSubtitle(halfDayInfo ? halfDayInfo.lead : taskLead),
  });

  // Slide 2: Yesterday Same-Hour & Trailing 30-Day Pace Comparison
  if (completedCount > 0) {
    let paceHeadline = '';
    let paceSubtitle = '';

    if (avgMinutesSavedVsYesterday >= 2) {
      paceHeadline = `${countNoun(completedCount, 'client')} completed faster than yesterday!`;
      paceSubtitle = `Averaging ${countNoun(avgTurnaroundMins, 'min')} per session vs ${yesterdayAvgTurnaroundMins} mins yesterday`;
    } else if (avgMinutesSavedVsMonth >= 2) {
      paceHeadline = `Moving ${countNoun(avgMinutesSavedVsMonth, 'min')} faster than last month!`;
      paceSubtitle = `Averaging ${countNoun(avgTurnaroundMins, 'min')} today vs ${last30DaysAvgTurnaroundMins} mins over the last 30 days`;
    } else if (paceDeltaSameHourVsYesterday > 0) {
      paceHeadline = `${countNoun(paceDeltaSameHourVsYesterday, 'more visit', 'more visits')} done by now than yesterday!`;
      paceSubtitle = `${completedCount} finished so far vs ${yesterdayCompletedByNow} by now yesterday and ${last30DaysAvgDailyCompleted} monthly daily average`;
    } else if (paceDeltaVsMonthlyDailyAvg > 0) {
      paceHeadline = `Ahead of your 30-day daily average!`;
      paceSubtitle = `${countNoun(completedCount, 'visit')} finished today vs ${last30DaysAvgDailyCompleted} daily over the last 30 days`;
    } else if (yesterdayTotalCompleted > 0 || last30DaysAvgDailyCompleted > 0) {
      paceHeadline = `${countNoun(completedCount, 'visit')} completed at a steady pace!`;
      paceSubtitle = `Yesterday closed with ${countNoun(yesterdayTotalCompleted, 'visit')} and your 30-day average stands at ${last30DaysAvgDailyCompleted} daily`;
    }

    if (paceHeadline) {
      slides.push({
        id: 'pace-comparison',
        headline: sanitizeHeadline(isWithinHalfHourGreeting ? `Hi ${name}!` : paceHeadline),
        subtitle: sanitizeSubtitle(
          isWithinHalfHourGreeting ? `${paceHeadline.replace(/!$/, '')} (${paceSubtitle})` : paceSubtitle
        ),
      });
    }
  }

  // Slide 3: Personal Working Hours & Working Style
  const styleDetailMap: Record<SalonWorkStyleTag, string> = {
    high_velocity:
      data.roleScope === 'stylist'
        ? `${workedLabel} active today at ${stationLabel} ahead of booked slots`
        : `${workedLabel} active today with high-velocity floor throughput`,
    specialty_precision:
      data.roleScope === 'stylist'
        ? `${workedLabel} on shift at ${stationLabel} keeping specialty care on time`
        : `${workedLabel} logged today keeping extended treatments right on schedule`,
    queue_optimizer: `${workedLabel} on desk holding average wait times at ${countNoun(avgWaitMins, 'min')}`,
    balanced_flow:
      data.roleScope === 'stylist'
        ? `${workedLabel} active on ${specialty} at ${stationLabel} through ${shiftEndFmt}`
        : `${workedLabel} logged today across your ${shiftStartFmt} to ${shiftEndFmt} shift`,
    ready_shift: `${workedLabel} active at ${stationLabel} preparing for ${specialty}`,
  };

  slides.push({
    id: 'shift-working-style',
    headline: sanitizeHeadline(
      isWithinHalfHourGreeting
        ? `Hello ${respectful}!`
        : effectiveWorkedMins >= 15
          ? `${workedLabel} active on your shift today!`
          : `${shiftStartFmt} to ${shiftEndFmt} shift underway!`
    ),
    subtitle: sanitizeSubtitle(
      isWithinHalfHourGreeting ? styleDetailMap[data.personContext.workStyleTag] : taskDetail
    ),
  });

  return {
    phase,
    isGreetingWindowActive: isWithinHalfHourGreeting,
    slides,
  };
}

/**
 * Builds an offline/loading fallback benchmark snapshot that preserves the exact same
 * role & branch isolation rules when telemetry has not yet arrived from the API.
 */
export function buildFallbackGreetingBenchmarks(params: {
  identity: ResolvedSalonIdentity;
  timeScope: string;
  allowDemoFallback: boolean;
  totalStations: number;
  lowStockCount: number;
  bookingsTotal: number;
  doneCount: number;
  inChairCount: number;
  pendingCount: number;
  waitlistCount: number;
  avgWaitMins: number;
  activeStylistsCount: number;
  grossAmount: number;
  expensesAmount: number;
  workedMinutesToday: number;
}): SalonGreetingBenchmarksPayload {
  const {
    identity,
    timeScope,
    allowDemoFallback,
    totalStations,
    lowStockCount,
    bookingsTotal,
    doneCount,
    inChairCount,
    pendingCount,
    waitlistCount,
    avgWaitMins,
    activeStylistsCount,
    grossAmount,
    expensesAmount,
    workedMinutesToday,
  } = params;

  const isFinancialAllowed =
    identity.roleScope === 'super_admin' ||
    identity.roleScope === 'branch_manager' ||
    identity.roleScope === 'finance';

  if (!allowDemoFallback) {
    return {
      roleScope: identity.roleScope,
      branchId: identity.branchId,
      branchName: '',
      personContext: {
        staffId: identity.staffId,
        staffName: identity.fullName,
        stationLabel:
          identity.roleScope === 'frontdesk'
            ? 'Reception Desk'
            : identity.roleScope === 'finance'
              ? 'Accounts & Inventory'
              : 'Station 1',
        shiftStart: '09:30',
        shiftEnd:
          identity.roleScope === 'super_admin' || identity.roleScope === 'branch_manager'
            ? '21:00'
            : '19:30',
        workedMinutesToday,
        workStyleTag: 'ready_shift',
      },
      today: {
        completedCount: 0,
        inChairCount: 0,
        pendingCount: 0,
        remainingCount: 0,
        totalCount: 0,
        cancelledCount: 0,
        waitlistCount: 0,
        avgWaitMins: 0,
        avgTurnaroundMins: 0,
        ...(identity.roleScope === 'super_admin' || identity.roleScope === 'branch_manager'
          ? { activeStylistsCount: 0, inUseStations: 0, totalStations }
          : identity.roleScope === 'frontdesk'
            ? { inUseStations: 0, totalStations }
            : {}),
        ...(isFinancialAllowed
          ? {
              settledBillsCount: 0,
              grossAmount: 0,
              expensesAmount: 0,
              netProfitAmount: 0,
              marginPct: 0,
              lowStockCount,
            }
          : {}),
      },
      scopeStats: {
        scope: timeScope,
        completedCount: 0,
        remainingCount: 0,
        totalCount: 0,
        avgWaitMins: 0,
        prevCompletedCount: 0,
        ...(isFinancialAllowed ? { settledBillsCount: 0, grossAmount: 0, revGrowthPct: 0 } : {}),
      },
      benchmarks: {
        yesterdayCompletedByNow: 0,
        yesterdayTotalCompleted: 0,
        yesterdayAvgTurnaroundMins: 0,
        last30DaysAvgDailyCompleted: 0,
        last30DaysAvgTurnaroundMins: 0,
        ...(isFinancialAllowed ? { last30DaysAvgDailyGross: 0 } : {}),
        avgMinutesSavedVsYesterday: 0,
        avgMinutesSavedVsMonth: 0,
        paceDeltaSameHourVsYesterday: 0,
        paceDeltaVsMonthlyDailyAvg: 0,
      },
    };
  }

  // Keep offline demo fallback strictly isolated by role.
  const safeCompleted = identity.roleScope === 'stylist' ? 0 : doneCount;
  const safeInChair = identity.roleScope === 'stylist' ? 0 : inChairCount;
  const safePending = identity.roleScope === 'stylist' ? 0 : pendingCount;
  const safeTotal = identity.roleScope === 'stylist' ? 0 : bookingsTotal;

  return {
    roleScope: identity.roleScope,
    branchId: identity.branchId,
    branchName: '',
    personContext: {
      staffId: identity.staffId,
      staffName: identity.fullName,
      stationLabel:
        identity.roleScope === 'frontdesk'
          ? 'Reception Desk'
          : identity.roleScope === 'finance'
            ? 'Accounts & Inventory'
            : 'Station 1',
      shiftStart: '09:30',
      shiftEnd:
        identity.roleScope === 'super_admin' || identity.roleScope === 'branch_manager'
          ? '21:00'
          : '19:30',
      workedMinutesToday,
      workStyleTag: safeTotal > 0 ? 'balanced_flow' : 'ready_shift',
    },
    today: {
      completedCount: safeCompleted,
      inChairCount: safeInChair,
      pendingCount: safePending,
      remainingCount: safeInChair + safePending,
      totalCount: safeTotal,
      cancelledCount: 0,
      waitlistCount: identity.roleScope === 'stylist' ? 0 : waitlistCount,
      avgWaitMins: identity.roleScope === 'stylist' ? 0 : avgWaitMins,
      avgTurnaroundMins: safeCompleted > 0 ? 42 : 0,
      ...(identity.roleScope === 'super_admin' || identity.roleScope === 'branch_manager'
        ? { activeStylistsCount, inUseStations: safeInChair, totalStations }
        : identity.roleScope === 'frontdesk'
          ? { inUseStations: safeInChair, totalStations }
          : {}),
      ...(isFinancialAllowed
        ? {
            settledBillsCount: safeCompleted,
            grossAmount,
            expensesAmount,
            netProfitAmount: Math.max(0, grossAmount - expensesAmount),
            marginPct:
              grossAmount > 0 ? Math.round(((grossAmount - expensesAmount) / grossAmount) * 100) : 0,
            lowStockCount,
          }
        : {}),
    },
    scopeStats: {
      scope: timeScope,
      completedCount: safeCompleted,
      remainingCount: safeInChair + safePending,
      totalCount: safeTotal,
      avgWaitMins: identity.roleScope === 'stylist' ? 0 : avgWaitMins,
      prevCompletedCount: 0,
      ...(isFinancialAllowed
        ? { settledBillsCount: safeCompleted, grossAmount, revGrowthPct: 0 }
        : {}),
    },
    benchmarks: {
      yesterdayCompletedByNow: 0,
      yesterdayTotalCompleted: 0,
      yesterdayAvgTurnaroundMins: 0,
      last30DaysAvgDailyCompleted: 0,
      last30DaysAvgTurnaroundMins: 0,
      ...(isFinancialAllowed ? { last30DaysAvgDailyGross: 0 } : {}),
      avgMinutesSavedVsYesterday: 0,
      avgMinutesSavedVsMonth: 0,
      paceDeltaSameHourVsYesterday: 0,
      paceDeltaVsMonthlyDailyAvg: 0,
    },
  };
}
