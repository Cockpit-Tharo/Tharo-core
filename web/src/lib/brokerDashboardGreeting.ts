export type BrokerActorRoleScope =
  | 'principal_broker'
  | 'sales_director'
  | 'advisor';

export type BrokerWorkStyleTag =
  | 'high_velocity'
  | 'mandate_closer'
  | 'pipeline_architect'
  | 'balanced_flow'
  | 'ready_desk';

export type BrokerGreetingPhase =
  | 'opening'
  | 'morning'
  | 'afternoon'
  | 'evening'
  | 'closing'
  | 'leaving'
  | 'scoped';

export interface BrokerHolidayGreetingStatus {
  isHoliday: boolean;
  isFullDay: boolean;
  isWeeklyOff?: boolean;
  isOverrideOpen?: boolean;
  name: string;
  dayName?: string;
  closedFrom?: string;
  closedTo?: string;
}

export interface BrokerGreetingBenchmarksPayload {
  roleScope: BrokerActorRoleScope;
  branchId: string;
  branchName: string;
  currency: 'INR' | 'AED';
  holidayStatus?: BrokerHolidayGreetingStatus | null;
  selectedDateHolidayStatus?: BrokerHolidayGreetingStatus | null;
  personContext: {
    staffId?: string;
    staffName?: string;
    deskLabel?: string;
    specialtyFocus?: string;
    shiftStart: string;
    shiftEnd: string;
    workedMinutesToday: number;
    workStyleTag: BrokerWorkStyleTag;
  };
  today: {
    completedVisitsCount: number;
    scheduledVisitsCount: number;
    totalVisitsCount: number;
    activeLeadsCount: number;
    hotLeadsCount: number;
    activeDealsCount: number;
    tokenedDealsCount: number;
    closedDealsCount: number;
    activeMandatesCount: number;
    mandateUnitsAvailable: number;
    grossBrokerageAmount: number;
    clearedBrokerageAmount: number;
    overdueBrokerageAmount: number;
    overdueTranchesCount: number;
    openSnagsCount: number;
    expiringLeasesCount: number;
  };
  scopeStats: {
    scope: string;
    completedVisitsCount: number;
    totalVisitsCount: number;
    activeDealsCount: number;
    closedDealsCount: number;
    prevClosedDealsCount: number;
    grossBrokerageAmount: number;
    clearedBrokerageAmount: number;
    pipelineValueAmount: number;
    revGrowthPct: number;
  };
  selectedDateStats?: {
    dateIso: string;
    isPast: boolean;
    isFuture: boolean;
    completedVisitsCount: number;
    totalVisitsCount: number;
    dealsCount: number;
    grossBrokerageAmount?: number;
  };
  benchmarks: {
    yesterdayVisitsByNow: number;
    yesterdayTotalVisits: number;
    last30DaysAvgDailyVisits: number;
    last30DaysAvgDailyBrokerage: number;
    paceDeltaSameHourVsYesterday: number;
    paceDeltaVsMonthlyDailyAvg: number;
  };
}

export interface AuthBrokerOperatorProfile {
  name?: string;
  displayName?: string;
  email?: string;
  role?: string;
}

export interface ResolvedBrokerIdentity {
  fullName: string;
  firstName: string;
  sirOrName: string;
  email?: string;
  roleId?: string;
  personaRole: string;
  roleScope: BrokerActorRoleScope;
  staffId?: string;
  branchId: string;
  currency: 'INR' | 'AED';
  isolationKey: string;
}

export interface BrokerGreetingSlide {
  id: string;
  headline: string;
  subtitle: string;
}

const FEMALE_NAMES = new Set([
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
  'ritu',
]);

const SYNTHETIC_DEV_USER_RE = /^(dev\s*super\s*admin|system\s*admin|demo\s*admin|admin)$/i;
export const BROKER_GREETING_WINDOW_MS = 30 * 60 * 1000;

function countNoun(count: number, singular: string, plural?: string): string {
  const safeCount = Math.round(Number(count || 0));
  const label = safeCount === 1 ? singular : plural || `${singular}s`;
  return `${safeCount} ${label}`;
}

function sanitizeHeadline(text: string): string {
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

function formatFirstName(rawName: string): string {
  const cleaned = (rawName || '').trim();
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

function formatBrokerMoney(amount?: number, currency: 'INR' | 'AED' = 'INR'): string {
  const safe = Math.round(Number(amount || 0));
  if (currency === 'AED') {
    if (safe >= 1_000_000) return `AED ${(safe / 1_000_000).toFixed(2)}M`;
    return `AED ${safe.toLocaleString('en-US')}`;
  }
  if (safe >= 10_000_000) return `₹${(safe / 10_000_000).toFixed(2)} Cr`;
  if (safe >= 100_000) return `₹${(safe / 100_000).toFixed(2)} L`;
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
  if (mins === null) return hhmm || '8:00 PM';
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

export function inferBrokerRoleScope(roleHint: string, jwtRole?: string): BrokerActorRoleScope {
  const normalizedJwt = String(jwtRole || '').toUpperCase();
  const isRestrictedJwt = normalizedJwt === 'AGENT' || normalizedJwt === 'VIEWER';
  const lower = (roleHint || '').toLowerCase();

  if (
    /role_senior_agent|consultant|advisor|sub[\s_-]?broker|relationship[\s_-]?manager|sales[\s_-]?exec/.test(
      lower
    )
  ) {
    return 'advisor';
  }
  if (
    !isRestrictedJwt &&
    /principal[\s_-]?broker|managing[\s_-]?partner|super[\s_-]?admin|tenant[\s_-]?admin|owner|founder|role_super_admin|role_principal_broker/.test(
      lower
    )
  ) {
    return 'principal_broker';
  }
  if (
    /territory|director|branch[\s_-]?manager|desk[\s_-]?head|role_branch_manager_broker|role_branch_manager|ops/.test(
      lower
    )
  ) {
    return 'sales_director';
  }
  return !isRestrictedJwt && (normalizedJwt === 'SUPER_ADMIN' || normalizedJwt === 'TENANT_ADMIN')
    ? 'principal_broker'
    : 'advisor';
}

export function resolveBrokerActorIdentity(params: {
  tenantId?: string;
  branch?: {
    id?: string;
    branchId?: string;
    name?: string;
    country?: string;
    branchManager?: string;
    workingHours?: string;
  } | null;
  selectedPersona: { id: string; name: string; role: string; designation?: string };
  staffList: Array<{
    id?: string;
    staffId?: string;
    name: string;
    email?: string;
    roleId?: string;
    roleName?: string;
    branchId?: string;
  }>;
  authUser?: AuthBrokerOperatorProfile | null;
}): ResolvedBrokerIdentity {
  const { tenantId = 'tharo-demo', branch, selectedPersona, staffList, authUser } = params;
  const branchId = branch?.id || branch?.branchId || 'branch_brk_mumbai';
  const branchNameLower = String(branch?.name || '').toLowerCase();
  const branchCountry = String(branch?.country || '').toUpperCase();
  const currency: 'INR' | 'AED' =
    branchId === 'branch_brk_dubai' ||
    branchCountry === 'AE' ||
    branchCountry === 'UAE' ||
    branchNameLower.includes('dubai')
      ? 'AED'
      : 'INR';

  const jwtRoleUpper = String(authUser?.role || '').toUpperCase();
  const isRestrictedJwt = jwtRoleUpper === 'AGENT' || jwtRoleUpper === 'VIEWER';

  const authRawName = (authUser?.displayName || authUser?.name || '').trim();
  const hasGenuineAuthName = Boolean(authRawName && !SYNTHETIC_DEV_USER_RE.test(authRawName));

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
              s.name.trim().toLowerCase() === authRawName.toLowerCase()
          );
        })
      : undefined;

  const personaStaffMatch = branchScopedStaff.find((s) => {
    const pName = selectedPersona.name.trim().toLowerCase();
    const sName = s.name.trim().toLowerCase();
    return Boolean(pName && sName && sName === pName);
  });

  const useAuthIdentity =
    isRestrictedJwt || (selectedPersona.id === 'super_admin' && hasGenuineAuthName);

  const fullName = useAuthIdentity
    ? authRawName || selectedPersona.name
    : selectedPersona.name;

  const matchedStaff = useAuthIdentity ? authStaffMatch : personaStaffMatch;
  const firstName = formatFirstName(fullName);
  const firstLower = firstName.toLowerCase();
  const sirOrName = FEMALE_NAMES.has(firstLower) ? firstName : 'Sir';

  const roleHint = useAuthIdentity
    ? `${matchedStaff?.roleId || ''} ${matchedStaff?.roleName || ''} ${authUser?.role || selectedPersona.role}`
    : `${matchedStaff?.roleId || ''} ${matchedStaff?.roleName || ''} ${selectedPersona.role} ${selectedPersona.designation || ''}`;

  const roleScope = inferBrokerRoleScope(roleHint, authUser?.role);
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
    currency,
    isolationKey: `${tenantId}::${branchId}::${roleScope}::${String(actorId).toLowerCase()}`,
  };
}

export function getBrokerIsolatedUsageStorageKey(isolationKey: string, todayIso: string): string {
  return `tharo_broker_usage::${isolationKey}::${todayIso}`;
}

export function getBrokerPhaseArrivalStorageKey(
  isolationKey: string,
  todayIso: string,
  phase: BrokerGreetingPhase
): string {
  return `tharo_broker_phase_arrival::${isolationKey}::${todayIso}::${phase}`;
}

export function computeBrokerClockPhase(params: {
  now: Date;
  shiftEnd?: string;
  completedVisitsCount: number;
  scheduledVisitsCount: number;
}): 'opening' | 'morning' | 'afternoon' | 'evening' | 'closing' | 'leaving' {
  const { now, shiftEnd, completedVisitsCount, scheduledVisitsCount } = params;
  const minsOfDay = now.getHours() * 60 + now.getMinutes();
  const shiftEndMins = parseClockMinutes(shiftEnd);
  const closingThresholdMins =
    shiftEndMins !== null ? Math.max(19 * 60 + 30, shiftEndMins) : 20 * 60;

  const isAllDoneEvening =
    minsOfDay >= 19 * 60 + 30 && completedVisitsCount > 0 && scheduledVisitsCount === 0;
  const isLeavingHours = minsOfDay >= closingThresholdMins || minsOfDay < 5 * 60;

  if (isLeavingHours || isAllDoneEvening) return 'leaving';
  if (minsOfDay < 9 * 60 + 30) return 'opening';
  if (minsOfDay < 12 * 60) return 'morning';
  if (minsOfDay < 17 * 60) return 'afternoon';
  if (minsOfDay < 19 * 60) return 'evening';
  return 'closing';
}

export function buildBrokerGreetingSequence(params: {
  now: Date;
  identity: ResolvedBrokerIdentity;
  benchmarks: BrokerGreetingBenchmarksPayload;
  timeScope: string;
  selectedDate: string;
  localTodayIso: string;
  localUsageMinutes: number;
  phaseElapsedMs?: number;
}): {
  phase: BrokerGreetingPhase;
  isGreetingWindowActive: boolean;
  slides: BrokerGreetingSlide[];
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
    identity.sirOrName !== name && !FEMALE_NAMES.has(name.toLowerCase())
      ? identity.sirOrName
      : name;
  const currency = data.currency || identity.currency || 'INR';
  const minsOfDay = now.getHours() * 60 + now.getMinutes();
  const effectiveWorkedMins = Math.max(
    data.personContext.workedMinutesToday || 0,
    localUsageMinutes || 0
  );
  const workedLabel = formatDurationCompact(effectiveWorkedMins);
  const shiftStartFmt = format12HourClock(data.personContext.shiftStart);
  const shiftEndFmt = format12HourClock(data.personContext.shiftEnd);

  const {
    completedVisitsCount,
    scheduledVisitsCount,
    totalVisitsCount,
    activeLeadsCount,
    hotLeadsCount,
    activeDealsCount,
    tokenedDealsCount,
    closedDealsCount,
    activeMandatesCount,
    mandateUnitsAvailable,
    grossBrokerageAmount,
    clearedBrokerageAmount,
    overdueBrokerageAmount,
    overdueTranchesCount,
    openSnagsCount,
    expiringLeasesCount,
  } = data.today;

  const {
    yesterdayVisitsByNow,
    yesterdayTotalVisits,
    last30DaysAvgDailyVisits,
    paceDeltaSameHourVsYesterday,
    paceDeltaVsMonthlyDailyAvg,
  } = data.benchmarks;

  const deskLabel = data.personContext.deskLabel || 'Channel Partner Desk';
  const specialty = data.personContext.specialtyFocus || 'buyer mandates & closings';
  const isFinancialAllowed =
    data.roleScope === 'principal_broker' || data.roleScope === 'sales_director';
  const isWithinHalfHourGreeting = phaseElapsedMs < BROKER_GREETING_WINDOW_MS;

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
        ? `Special desk hours open on ${dateLabel}`
        : sel.isPast
          ? sel.totalVisitsCount > 0 || sel.dealsCount > 0
            ? `${countNoun(sel.completedVisitsCount, 'site visit')} and ${countNoun(sel.dealsCount, 'deal')} logged on ${dateLabel}`
            : `No site visits logged on ${dateLabel}`
          : sel.totalVisitsCount > 0
            ? `${countNoun(sel.totalVisitsCount, 'site visit')} lined up for ${dateLabel}`
            : `Walkthrough calendar is open on ${dateLabel}`;

    const detailText = selHoliday?.isHoliday
      ? selHoliday.isFullDay
        ? `No regular site tours are scheduled for this day`
        : `Closure window from ${format12HourClock(selHoliday.closedFrom)} to ${format12HourClock(selHoliday.closedTo)}`
      : selHoliday?.isOverrideOpen
        ? `${countNoun(sel.totalVisitsCount, 'site visit')} scheduled on override`
        : sel.isPast &&
            isFinancialAllowed &&
            typeof sel.grossBrokerageAmount === 'number' &&
            sel.grossBrokerageAmount > 0
          ? `${formatBrokerMoney(sel.grossBrokerageAmount, currency)} brokerage invoiced across mandates`
          : `${workedLabel} active on your ${deskLabel} today`;

    return {
      phase: 'scoped',
      isGreetingWindowActive: true,
      slides: [
        {
          id: 'broker-date-overview',
          headline: sanitizeHeadline(isWithinHalfHourGreeting ? timeHeadline : leadText),
          subtitle: sanitizeSubtitle(
            isWithinHalfHourGreeting ? `${leadText}. ${detailText}` : `${leadText}, ${detailText}`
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
      sc.activeDealsCount > 0 || sc.totalVisitsCount > 0
        ? `${countNoun(sc.activeDealsCount, 'active deal')} and ${countNoun(sc.totalVisitsCount, 'site visit')} ${scopeLabel}`
        : `No site visits or deals logged ${scopeLabel} yet`;

    const clearancePct =
      sc.grossBrokerageAmount > 0
        ? Math.round((sc.clearedBrokerageAmount / sc.grossBrokerageAmount) * 100)
        : 0;

    const detailText =
      sc.activeDealsCount > 0 || sc.grossBrokerageAmount > 0
        ? isFinancialAllowed
          ? `${formatBrokerMoney(sc.grossBrokerageAmount, currency)} gross brokerage (${clearancePct}% cleared) across ${formatBrokerMoney(sc.pipelineValueAmount, currency)} pipeline`
          : `${countNoun(sc.completedVisitsCount, 'walkthrough')} completed and ${countNoun(sc.closedDealsCount, 'deal')} closed vs ${sc.prevClosedDealsCount} previously`
        : `${workedLabel} active at ${deskLabel} today`;

    return {
      phase: 'scoped',
      isGreetingWindowActive: isWithinHalfHourGreeting,
      slides: [
        {
          id: `broker-scope-${timeScope}`,
          headline: sanitizeHeadline(isWithinHalfHourGreeting ? timeHeadline : leadText),
          subtitle: sanitizeSubtitle(
            isWithinHalfHourGreeting ? `${leadText}, ${detailText}` : detailText
          ),
        },
      ],
    };
  }

  // 3. Today Lifecycle Phase
  const phase = computeBrokerClockPhase({
    now,
    shiftEnd: data.personContext.shiftEnd,
    completedVisitsCount,
    scheduledVisitsCount,
  });

  if (phase === 'leaving') {
    const endDetail =
      completedVisitsCount > 0 || closedDealsCount > 0
        ? data.roleScope === 'advisor'
          ? `Let's meet tomorrow! Logged ${countNoun(completedVisitsCount, 'site visit')} and ${countNoun(activeDealsCount, 'active deal')} across ${workedLabel} today`
          : `Let's meet tomorrow! Wrapped ${countNoun(completedVisitsCount, 'site tour')} and ${countNoun(activeDealsCount, 'deal')} across ${workedLabel}${
              isFinancialAllowed && grossBrokerageAmount > 0
                ? ` with ${formatBrokerMoney(clearedBrokerageAmount, currency)} cleared`
                : ''
            }`
        : `Let's meet tomorrow! Desk operations are winding down after ${workedLabel} active today`;

    const slides: BrokerGreetingSlide[] = [
      {
        id: 'broker-leaving-primary',
        headline: sanitizeHeadline(`Have a great time, ${respectful}!`),
        subtitle: sanitizeSubtitle(endDetail),
      },
    ];

    if (completedVisitsCount > 0) {
      slides.push({
        id: 'broker-leaving-summary',
        headline: sanitizeHeadline(`Have a great evening, ${name}!`),
        subtitle: sanitizeSubtitle(
          yesterdayTotalVisits > 0
            ? `See you tomorrow! Completed ${countNoun(completedVisitsCount, 'site tour')} today vs ${yesterdayTotalVisits} yesterday`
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
  const slides: BrokerGreetingSlide[] = [];
  const isZeroState =
    totalVisitsCount === 0 &&
    activeDealsCount === 0 &&
    activeLeadsCount === 0 &&
    grossBrokerageAmount === 0;
  const holiday = data.holidayStatus;

  if (holiday?.isHoliday && holiday.isFullDay) {
    const dayLabel =
      holiday.dayName ||
      ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][now.getDay()];

    if (holiday.isWeeklyOff) {
      slides.push({
        id: `broker-weekly-off-${phase}`,
        headline: sanitizeHeadline(
          isWithinHalfHourGreeting ? greetingHeadline : `Enjoy your ${dayLabel} holiday, ${name}!`
        ),
        subtitle: sanitizeSubtitle(
          isWithinHalfHourGreeting
            ? `Today is your ${dayLabel} weekly off, regular desk schedules resume tomorrow`
            : `All site tour desks are closed for today's weekly off`
        ),
      });
    } else {
      slides.push({
        id: `broker-holiday-${phase}`,
        headline: sanitizeHeadline(
          isWithinHalfHourGreeting ? greetingHeadline : `Happy ${holiday.name}, ${name}!`
        ),
        subtitle: sanitizeSubtitle(
          `Closed today for ${holiday.name}, regular mandates and site visits resume tomorrow`
        ),
      });
    }

    return {
      phase,
      isGreetingWindowActive: isWithinHalfHourGreeting,
      slides,
    };
  }

  if (isZeroState) {
    const readyLeadByRole: Record<BrokerActorRoleScope, string> = {
      advisor: `Your buyer pipeline and viewing calendar are open today`,
      sales_director: `${countNoun(activeMandatesCount, 'mandate')} ready across ${deskLabel}`,
      principal_broker: `${countNoun(mandateUnitsAvailable, 'mandate unit')} ready across ${deskLabel}`,
    };

    const readyDetailByRole: Record<BrokerActorRoleScope, string> = {
      advisor: `${workedLabel} active on ${specialty} through ${shiftEndFmt}`,
      sales_director: `${workedLabel} active today, ready for inbound buyer calls and site tours`,
      principal_broker: `${workedLabel} active today with builder mandates and commission ledgers ready`,
    };

    if (isWithinHalfHourGreeting) {
      slides.push({
        id: `broker-zero-1-${phase}`,
        headline: sanitizeHeadline(greetingHeadline),
        subtitle: sanitizeSubtitle(readyLeadByRole[data.roleScope]),
      });
      slides.push({
        id: `broker-zero-2-${phase}`,
        headline: sanitizeHeadline(`Hi ${name}!`),
        subtitle: sanitizeSubtitle(`How is today's buyer pipeline looking?`),
      });
      slides.push({
        id: `broker-zero-3-${phase}`,
        headline: sanitizeHeadline(`Hello ${respectful}!`),
        subtitle: sanitizeSubtitle(readyDetailByRole[data.roleScope]),
      });
    } else {
      slides.push({
        id: 'broker-zero-active-1',
        headline: sanitizeHeadline(readyLeadByRole[data.roleScope]),
        subtitle: sanitizeSubtitle(readyDetailByRole[data.roleScope]),
      });
    }

    return {
      phase,
      isGreetingWindowActive: isWithinHalfHourGreeting,
      slides,
    };
  }

  // Live Active Data Slides
  let taskHeadlineAfterHalfHour = '';
  let taskLead = '';
  let taskDetail = '';

  if (data.roleScope === 'advisor') {
    taskHeadlineAfterHalfHour = `${countNoun(scheduledVisitsCount, 'site visit')} lined up and ${countNoun(activeDealsCount, 'deal')} in progress`;
    taskLead = `${countNoun(hotLeadsCount, 'hot buyer')} active with ${countNoun(scheduledVisitsCount, 'scheduled site visit')} today`;
    taskDetail = `${countNoun(tokenedDealsCount, 'tokened deal')} in closing and ${countNoun(mandateUnitsAvailable, 'mandate unit')} available to pitch`;
  } else if (data.roleScope === 'sales_director') {
    taskHeadlineAfterHalfHour = `${countNoun(activeDealsCount, 'active deal')} and ${countNoun(scheduledVisitsCount, 'site visit')} across ${deskLabel}`;
    taskLead = `${countNoun(activeLeadsCount, 'buyer inquiry')} (${hotLeadsCount} hot) with ${countNoun(activeMandatesCount, 'active mandate')}`;
    taskDetail = `${formatBrokerMoney(grossBrokerageAmount, currency)} brokerage billed, ${countNoun(openSnagsCount, 'open handover snag')} tracked`;
  } else {
    taskHeadlineAfterHalfHour = `${countNoun(activeDealsCount, 'active deal')} and ${formatBrokerMoney(grossBrokerageAmount, currency)} brokerage on desk`;
    taskLead = `${countNoun(mandateUnitsAvailable, 'mandate unit')} open across ${countNoun(activeMandatesCount, 'mandate')} with ${countNoun(scheduledVisitsCount, 'site visit')} ahead`;
    taskDetail =
      overdueTranchesCount > 0
        ? `${formatBrokerMoney(clearedBrokerageAmount, currency)} cleared and ${countNoun(overdueTranchesCount, 'overdue builder tranche')} (${formatBrokerMoney(overdueBrokerageAmount, currency)})`
        : `${formatBrokerMoney(clearedBrokerageAmount, currency)} cleared with ${countNoun(expiringLeasesCount, 'lease renewal')} upcoming`;
  }

  // Slide 1: Time Salutation (first 30m) + Domain Task Focus
  slides.push({
    id: `broker-tasks-${data.roleScope}`,
    headline: sanitizeHeadline(isWithinHalfHourGreeting ? greetingHeadline : taskHeadlineAfterHalfHour),
    subtitle: sanitizeSubtitle(taskLead),
  });

  // Slide 2: Site Visit & Mandate Pace Comparison
  if (totalVisitsCount > 0 || activeDealsCount > 0) {
    let paceHeadline = '';
    let paceSubtitle = '';

    if (paceDeltaSameHourVsYesterday > 0) {
      paceHeadline = `${countNoun(paceDeltaSameHourVsYesterday, 'more site tour', 'more site tours')} logged than yesterday!`;
      paceSubtitle = `${completedVisitsCount} completed today vs ${yesterdayVisitsByNow} by now yesterday and ${last30DaysAvgDailyVisits} daily avg`;
    } else if (paceDeltaVsMonthlyDailyAvg > 0) {
      paceHeadline = `Ahead of your 30-day viewing pace!`;
      paceSubtitle = `${countNoun(totalVisitsCount, 'site visit')} today vs ${last30DaysAvgDailyVisits} daily over the last 30 days`;
    } else if (tokenedDealsCount > 0 || overdueTranchesCount > 0) {
      paceHeadline =
        overdueTranchesCount > 0 && isFinancialAllowed
          ? `${countNoun(overdueTranchesCount, 'developer tranche')} overdue for follow-up!`
          : `${countNoun(tokenedDealsCount, 'deal')} at token & agreement stage!`;
      paceSubtitle =
        overdueTranchesCount > 0 && isFinancialAllowed
          ? `${formatBrokerMoney(overdueBrokerageAmount, currency)} pending developer payout clearance`
          : `${countNoun(activeLeadsCount, 'qualified buyer')} matched against ${countNoun(mandateUnitsAvailable, 'mandate unit')}`;
    }

    if (paceHeadline) {
      slides.push({
        id: 'broker-pace-comparison',
        headline: sanitizeHeadline(isWithinHalfHourGreeting ? `Hi ${name}!` : paceHeadline),
        subtitle: sanitizeSubtitle(
          isWithinHalfHourGreeting ? `${paceHeadline.replace(/!$/, '')} (${paceSubtitle})` : paceSubtitle
        ),
      });
    }
  }

  // Slide 3: Personal Desk Activity & Working Hours
  const styleDetailMap: Record<BrokerWorkStyleTag, string> = {
    high_velocity: `${workedLabel} active today at ${deskLabel} driving fast buyer conversions`,
    mandate_closer: `${workedLabel} active on ${specialty} with ${countNoun(tokenedDealsCount, 'deal')} nearing closure`,
    pipeline_architect: `${workedLabel} logged today nurturing ${countNoun(hotLeadsCount, 'high-intent buyer')}`,
    balanced_flow: `${workedLabel} logged today across your ${shiftStartFmt} to ${shiftEndFmt} desk hours`,
    ready_desk: `${workedLabel} active at ${deskLabel} preparing for ${specialty}`,
  };

  slides.push({
    id: 'broker-shift-working-style',
    headline: sanitizeHeadline(
      isWithinHalfHourGreeting
        ? `Hello ${respectful}!`
        : effectiveWorkedMins >= 15
          ? `${workedLabel} active on desk today!`
          : `${shiftStartFmt} to ${shiftEndFmt} desk hours underway!`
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

export function buildFallbackBrokerGreetingBenchmarks(params: {
  identity: ResolvedBrokerIdentity;
  timeScope: string;
  allowDemoFallback: boolean;
  workedMinutesToday: number;
  activeMandatesCount?: number;
  mandateUnitsAvailable?: number;
  activeLeadsCount?: number;
  hotLeadsCount?: number;
  activeDealsCount?: number;
  scheduledVisitsCount?: number;
  grossBrokerageAmount?: number;
  clearedBrokerageAmount?: number;
  overdueBrokerageAmount?: number;
  overdueTranchesCount?: number;
  openSnagsCount?: number;
  expiringLeasesCount?: number;
}): BrokerGreetingBenchmarksPayload {
  const {
    identity,
    timeScope,
    allowDemoFallback,
    workedMinutesToday,
    activeMandatesCount = 0,
    mandateUnitsAvailable = 0,
    activeLeadsCount = 0,
    hotLeadsCount = 0,
    activeDealsCount = 0,
    scheduledVisitsCount = 0,
    grossBrokerageAmount = 0,
    clearedBrokerageAmount = 0,
    overdueBrokerageAmount = 0,
    overdueTranchesCount = 0,
    openSnagsCount = 0,
    expiringLeasesCount = 0,
  } = params;

  const isFinancialAllowed =
    identity.roleScope === 'principal_broker' || identity.roleScope === 'sales_director';

  return {
    roleScope: identity.roleScope,
    branchId: identity.branchId,
    branchName: '',
    currency: identity.currency,
    personContext: {
      staffId: identity.staffId,
      staffName: identity.fullName,
      deskLabel:
        identity.branchId === 'branch_brk_dubai'
          ? 'Dubai DIFC Desk'
          : 'Channel Partner Desk',
      specialtyFocus:
        identity.roleScope === 'advisor' ? 'buyer tours & closings' : 'mandates & brokerage payouts',
      shiftStart: '09:30',
      shiftEnd: '20:00',
      workedMinutesToday,
      workStyleTag: activeDealsCount > 0 ? 'mandate_closer' : 'ready_desk',
    },
    today: {
      completedVisitsCount: 0,
      scheduledVisitsCount: allowDemoFallback ? scheduledVisitsCount : 0,
      totalVisitsCount: allowDemoFallback ? scheduledVisitsCount : 0,
      activeLeadsCount: allowDemoFallback ? activeLeadsCount : 0,
      hotLeadsCount: allowDemoFallback ? hotLeadsCount : 0,
      activeDealsCount: allowDemoFallback ? activeDealsCount : 0,
      tokenedDealsCount: 0,
      closedDealsCount: 0,
      activeMandatesCount: allowDemoFallback ? activeMandatesCount : 0,
      mandateUnitsAvailable: allowDemoFallback ? mandateUnitsAvailable : 0,
      grossBrokerageAmount: allowDemoFallback && isFinancialAllowed ? grossBrokerageAmount : 0,
      clearedBrokerageAmount: allowDemoFallback && isFinancialAllowed ? clearedBrokerageAmount : 0,
      overdueBrokerageAmount: allowDemoFallback && isFinancialAllowed ? overdueBrokerageAmount : 0,
      overdueTranchesCount: allowDemoFallback && isFinancialAllowed ? overdueTranchesCount : 0,
      openSnagsCount: allowDemoFallback ? openSnagsCount : 0,
      expiringLeasesCount: allowDemoFallback ? expiringLeasesCount : 0,
    },
    scopeStats: {
      scope: timeScope,
      completedVisitsCount: 0,
      totalVisitsCount: allowDemoFallback ? scheduledVisitsCount : 0,
      activeDealsCount: allowDemoFallback ? activeDealsCount : 0,
      closedDealsCount: 0,
      prevClosedDealsCount: 0,
      grossBrokerageAmount: allowDemoFallback && isFinancialAllowed ? grossBrokerageAmount : 0,
      clearedBrokerageAmount: allowDemoFallback && isFinancialAllowed ? clearedBrokerageAmount : 0,
      pipelineValueAmount: 0,
      revGrowthPct: 0,
    },
    benchmarks: {
      yesterdayVisitsByNow: 0,
      yesterdayTotalVisits: 0,
      last30DaysAvgDailyVisits: 0,
      last30DaysAvgDailyBrokerage: 0,
      paceDeltaSameHourVsYesterday: 0,
      paceDeltaVsMonthlyDailyAvg: 0,
    },
  };
}
