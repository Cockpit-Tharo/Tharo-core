import { isDateInRange } from '../analytics/timeScopeBuckets';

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

export interface SalonGreetingBenchmarks {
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

export interface BuildSalonGreetingBenchmarksInput {
  now: Date;
  timeScope: string;
  scopeStart: Date;
  scopeEnd: Date;
  prevStart: Date;
  prevEnd: Date;
  branchId: string;
  branchName: string;
  selectedDateRaw?: unknown;
  jwtUser?: {
    userId?: string;
    role?: string;
    email?: string;
    name?: string;
  };
  requestedRoleId?: string;
  requestedPersonaRole?: string;
  requestedStaffId?: string;
  requestedStaffName?: string;
  requestedStaffEmail?: string;
  appointments: any[];
  validInvoices: any[];
  expenses: any[];
  staffDocs: any[];
  attendanceDocs: any[];
  waitlistDocs: any[];
  lowStockProducts: any[];
  avgWaitMins: number;
  inUseStations: number;
  totalStations: number;
  holidays?: Array<{
    date: string;
    name: string;
    isFullDay?: boolean;
    closedFrom?: string;
    closedTo?: string;
  }>;
  weeklyOffDays?: number[];
  holidayWorkOverrides?: string[];
}

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

function evaluateSalonHolidayStatusForIso(
  dateIso: string,
  holidays: BuildSalonGreetingBenchmarksInput['holidays'] = [],
  weeklyOffDays: number[] = [],
  holidayWorkOverrides: string[] = []
): SalonHolidayGreetingStatus | null {
  const m = dateIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const dayName = WEEKDAY_NAMES[d.getDay()] || '';

  if (holidayWorkOverrides.includes(dateIso)) {
    const specificOverride = holidays.find((h) => h.date === dateIso);
    return {
      isHoliday: false,
      isFullDay: false,
      isOverrideOpen: true,
      name: specificOverride?.name || `${dayName} Working Override`,
      dayName,
    };
  }

  const specific = holidays.find((h) => h.date === dateIso);
  if (specific) {
    const isFullDay = specific.isFullDay !== false;
    return {
      isHoliday: true,
      isFullDay,
      name: specific.name || 'Salon Holiday',
      dayName,
      closedFrom: !isFullDay ? specific.closedFrom : undefined,
      closedTo: !isFullDay ? specific.closedTo : undefined,
    };
  }

  if (weeklyOffDays.includes(d.getDay())) {
    return {
      isHoliday: true,
      isFullDay: true,
      isWeeklyOff: true,
      name: `${dayName} Holiday`,
      dayName,
    };
  }

  return null;
}

const YYYY_MM_DD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function normalizePersonText(value?: string): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function stripTitlePrefix(value: string): string {
  return normalizePersonText(value).replace(/^dr\.?\s+/, '');
}

function formatLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isCompletedAppt(appt: any): boolean {
  return String(appt?.status || '').toLowerCase() === 'completed';
}

function isInChairAppt(appt: any): boolean {
  return String(appt?.status || '').toLowerCase() === 'in_chair';
}

function isPendingAppt(appt: any): boolean {
  const st = String(appt?.status || '').toLowerCase();
  return st === 'confirmed' || st === 'pending' || st === 'booked' || st === 'checked_in';
}

function isCancelledAppt(appt: any): boolean {
  const st = String(appt?.status || '').toLowerCase();
  return st === 'cancelled' || st === 'no_show';
}

function getEffectiveCompletionDate(appt: any): Date | null {
  const raw = appt?.completedAt || appt?.scheduledTime;
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

function getAppointmentTurnaroundMins(appt: any): number {
  if (appt?.chairStartedAt && appt?.completedAt) {
    const startMs = new Date(appt.chairStartedAt).getTime();
    const endMs = new Date(appt.completedAt).getTime();
    const diff = Math.round((endMs - startMs) / 60000);
    if (diff >= 5 && diff <= 360) return diff;
  }
  const booked = Number(appt?.durationMinutes || 0);
  return booked > 0 && booked <= 360 ? Math.round(booked) : 0;
}

function computeAverageTurnaroundMins(appts: any[]): number {
  const durations = appts
    .filter(isCompletedAppt)
    .map(getAppointmentTurnaroundMins)
    .filter((m) => m > 0);
  if (durations.length === 0) return 0;
  return Math.round(durations.reduce((acc, m) => acc + m, 0) / durations.length);
}

function resolveActorRoleScope(params: {
  jwtRole?: string;
  requestedRoleId?: string;
  requestedPersonaRole?: string;
  matchedStaffRole?: string;
}): SalonActorRoleScope {
  const jwtRole = String(params.jwtRole || '').toUpperCase();
  const isNonAdminJwt = jwtRole === 'AGENT' || jwtRole === 'VIEWER';

  // For authenticated non-admin accounts, never honor client-requested admin role elevation.
  const roleHint = isNonAdminJwt
    ? `${params.matchedStaffRole || ''}`
    : `${params.requestedRoleId || ''} ${params.requestedPersonaRole || ''} ${params.matchedStaffRole || ''}`;

  const lower = roleHint.toLowerCase();

  if (/front[\s_-]?desk|reception|guest[\s_-]?relations/.test(lower)) {
    return 'frontdesk';
  }
  if (/finance|accountant|inventory[\s_-]?accountant|stock/.test(lower)) {
    return 'finance';
  }
  if (/stylist|esthetician|colorist|therapist|barber|role_master_stylist|role_dentist/.test(lower)) {
    return 'stylist';
  }
  if (!isNonAdminJwt && /super[\s_-]?admin|tenant[\s_-]?admin|owner|founder|role_super_admin/.test(lower)) {
    return 'super_admin';
  }
  if (/branch[\s_-]?manager|director|spa[\s_-]?manager|floor[\s_-]?manager|role_salon_director|role_branch_manager|ops/.test(lower)) {
    return 'branch_manager';
  }

  return !isNonAdminJwt && (jwtRole === 'SUPER_ADMIN' || jwtRole === 'TENANT_ADMIN')
    ? 'super_admin'
    : 'stylist';
}

function findMatchingBranchStaff(params: {
  staffDocs: any[];
  staffId?: string;
  staffEmail?: string;
  staffName?: string;
}): any | null {
  const { staffDocs, staffId, staffEmail, staffName } = params;
  if (!Array.isArray(staffDocs) || staffDocs.length === 0) return null;

  if (staffId) {
    const byId = staffDocs.find((s) => String(s._id) === staffId);
    if (byId) return byId;
  }

  const emailNorm = normalizePersonText(staffEmail);
  if (emailNorm) {
    const byEmail = staffDocs.find((s) => normalizePersonText(s.email) === emailNorm);
    if (byEmail) return byEmail;
  }

  const nameNorm = stripTitlePrefix(staffName || '');
  if (nameNorm) {
    const byExactName = staffDocs.find((s) => stripTitlePrefix(s.name || '') === nameNorm);
    if (byExactName) return byExactName;

    // Match by unique first token only when unambiguous inside this branch to prevent cross-staff leaks.
    const firstToken = nameNorm.split(' ')[0];
    if (firstToken && firstToken.length >= 3) {
      const firstTokenMatches = staffDocs.filter(
        (s) => stripTitlePrefix(s.name || '').split(' ')[0] === firstToken
      );
      if (firstTokenMatches.length === 1) {
        return firstTokenMatches[0];
      }
    }
  }

  return null;
}

function appointmentBelongsToStaff(
  appt: any,
  matchedStaffId: string | null,
  candidateNames: string[]
): boolean {
  if (matchedStaffId && String(appt?.stylistId || '') === matchedStaffId) {
    return true;
  }
  const apptStylist = stripTitlePrefix(appt?.stylistName || '');
  if (!apptStylist || candidateNames.length === 0) return false;
  return candidateNames.some((candidate) => candidate === apptStylist);
}

/**
 * Computes strictly isolated, role-redacted, branch-scoped performance & pace benchmarks
 * for the Salon Dashboard greeting engine.
 */
export function buildSalonGreetingBenchmarks(
  input: BuildSalonGreetingBenchmarksInput
): SalonGreetingBenchmarks {
  const {
    now,
    timeScope,
    scopeStart,
    scopeEnd,
    prevStart,
    prevEnd,
    branchId,
    branchName,
    selectedDateRaw,
    jwtUser,
    requestedRoleId,
    requestedPersonaRole,
    requestedStaffId,
    requestedStaffName,
    requestedStaffEmail,
    appointments,
    validInvoices,
    expenses,
    staffDocs,
    attendanceDocs,
    waitlistDocs,
    lowStockProducts,
    avgWaitMins,
    inUseStations,
    totalStations,
  } = input;

  const isNonAdminJwt = jwtUser?.role === 'AGENT' || jwtUser?.role === 'VIEWER';
  const effectiveStaffEmail = isNonAdminJwt
    ? jwtUser?.email
    : requestedStaffEmail || jwtUser?.email;
  const effectiveStaffName = isNonAdminJwt
    ? jwtUser?.name
    : requestedStaffName || jwtUser?.name;

  const matchedStaff = findMatchingBranchStaff({
    staffDocs,
    staffId: isNonAdminJwt ? undefined : requestedStaffId,
    staffEmail: effectiveStaffEmail,
    staffName: effectiveStaffName,
  });

  const roleScope = resolveActorRoleScope({
    jwtRole: jwtUser?.role,
    requestedRoleId,
    requestedPersonaRole,
    matchedStaffRole: matchedStaff?.role,
  });

  const isFinancialAllowed =
    roleScope === 'super_admin' ||
    roleScope === 'branch_manager' ||
    roleScope === 'finance';

  // Stylists only ever see their own assigned appointments & waitlist entries inside the branch.
  const staffCandidateNames = Array.from(
    new Set(
      [matchedStaff?.name, effectiveStaffName]
        .map((n) => stripTitlePrefix(n || ''))
        .filter(Boolean)
    )
  );
  const matchedStaffId = matchedStaff?._id ? String(matchedStaff._id) : null;

  const scopedAppointmentsAll =
    roleScope === 'stylist'
      ? appointments.filter((a) => appointmentBelongsToStaff(a, matchedStaffId, staffCandidateNames))
      : appointments;

  const scopedWaitlist =
    roleScope === 'stylist'
      ? waitlistDocs.filter((w) => appointmentBelongsToStaff(w, matchedStaffId, staffCandidateNames))
      : waitlistDocs;

  // Local day boundaries for Today, Yesterday (full & same-hour cutoff), and trailing 30 days.
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  const todayIso = formatLocalIsoDate(now);

  const yesterdayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 0, 0, 0, 0);
  const yesterdayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 23, 59, 59, 999);
  const currentMinsOfDay = now.getHours() * 60 + now.getMinutes();
  const yesterdaySameHourCutoff = new Date(yesterdayStart.getTime() + currentMinsOfDay * 60000);

  const thirtyDaysStart = new Date(todayStart.getTime() - 30 * 86400000);

  const todayAppts = scopedAppointmentsAll.filter((a) =>
    isDateInRange(a.scheduledTime, todayStart, todayEnd)
  );
  const todayCompleted = todayAppts.filter(isCompletedAppt).length;
  const todayInChair = todayAppts.filter(isInChairAppt).length;
  const todayPending = todayAppts.filter(isPendingAppt).length;
  const todayCancelled = todayAppts.filter(isCancelledAppt).length;
  const todayRemaining = todayInChair + todayPending + (roleScope === 'frontdesk' ? scopedWaitlist.length : 0);
  const todayAvgTurnaroundMins = computeAverageTurnaroundMins(todayAppts);

  // Financial aggregates (strictly omitted for stylist & frontdesk roles).
  const todayInvoices = isFinancialAllowed
    ? validInvoices.filter((inv) => isDateInRange(inv.paidAt || inv.createdAt, todayStart, todayEnd))
    : [];
  const todayGrossAmount = todayInvoices.reduce((sum, inv) => sum + Number(inv.totalAmount || 0), 0);
  const todayExpensesAmount = isFinancialAllowed
    ? expenses
        .filter((e) => e.status !== 'cancelled' && isDateInRange(e.expenseDate || e.createdAt, todayStart, todayEnd))
        .reduce((sum, e) => sum + Number(e.amount || 0), 0)
    : 0;
  const todayNetProfitAmount = todayGrossAmount - todayExpensesAmount;
  const todayMarginPct =
    todayGrossAmount > 0 ? Math.round((todayNetProfitAmount / todayGrossAmount) * 100) : 0;

  // Scope (day/week/month/quarter/year) aggregates within the exact same isolated scope.
  const scopeAppts = scopedAppointmentsAll.filter((a) =>
    isDateInRange(a.scheduledTime, scopeStart, scopeEnd)
  );
  const prevScopeAppts = scopedAppointmentsAll.filter((a) =>
    isDateInRange(a.scheduledTime, prevStart, prevEnd)
  );
  const scopeCompleted = scopeAppts.filter(isCompletedAppt).length;
  const scopeRemaining =
    scopeAppts.filter(isInChairAppt).length + scopeAppts.filter(isPendingAppt).length;
  const prevScopeCompleted = prevScopeAppts.filter(isCompletedAppt).length;

  const scopeInvoices = isFinancialAllowed
    ? validInvoices.filter((inv) => isDateInRange(inv.paidAt || inv.createdAt, scopeStart, scopeEnd))
    : [];
  const prevScopeInvoices = isFinancialAllowed
    ? validInvoices.filter((inv) => isDateInRange(inv.paidAt || inv.createdAt, prevStart, prevEnd))
    : [];
  const scopeGross = scopeInvoices.reduce((s, inv) => s + Number(inv.totalAmount || 0), 0);
  const prevScopeGross = prevScopeInvoices.reduce((s, inv) => s + Number(inv.totalAmount || 0), 0);
  const scopeRevGrowthPct =
    prevScopeGross > 0 ? Math.round(((scopeGross - prevScopeGross) / prevScopeGross) * 100) : 0;

  // Selected date stats if user navigated to another date in header picker.
  let selectedDateStats: SalonGreetingBenchmarks['selectedDateStats'];
  const selectedDateStr = typeof selectedDateRaw === 'string' ? selectedDateRaw.trim() : '';
  const dateMatch = selectedDateStr.match(YYYY_MM_DD_RE);
  if (dateMatch && selectedDateStr !== todayIso) {
    const selYear = Number(dateMatch[1]);
    const selMonth = Number(dateMatch[2]) - 1;
    const selDay = Number(dateMatch[3]);
    const selStart = new Date(selYear, selMonth, selDay, 0, 0, 0, 0);
    const selEnd = new Date(selYear, selMonth, selDay, 23, 59, 59, 999);
    const selAppts = scopedAppointmentsAll.filter((a) => isDateInRange(a.scheduledTime, selStart, selEnd));
    const selGross = isFinancialAllowed
      ? validInvoices
          .filter((inv) => isDateInRange(inv.paidAt || inv.createdAt, selStart, selEnd))
          .reduce((sum, inv) => sum + Number(inv.totalAmount || 0), 0)
      : undefined;
    selectedDateStats = {
      dateIso: selectedDateStr,
      isPast: selEnd.getTime() < todayStart.getTime(),
      isFuture: selStart.getTime() > todayEnd.getTime(),
      completedCount: selAppts.filter(isCompletedAppt).length,
      totalCount: selAppts.length,
      ...(isFinancialAllowed ? { grossAmount: selGross } : {}),
    };
  }

  // Yesterday & trailing 30-day benchmarks within the exact same isolated scope.
  const yesterdayAppts = scopedAppointmentsAll.filter((a) =>
    isDateInRange(a.scheduledTime, yesterdayStart, yesterdayEnd)
  );
  const yesterdayCompletedList = yesterdayAppts.filter(isCompletedAppt);
  const yesterdayCompletedByNow = yesterdayCompletedList.filter((a) => {
    const eff = getEffectiveCompletionDate(a);
    return eff ? eff.getTime() <= yesterdaySameHourCutoff.getTime() : false;
  }).length;
  const yesterdayTotalCompleted = yesterdayCompletedList.length;
  const yesterdayAvgTurnaroundMins = computeAverageTurnaroundMins(yesterdayCompletedList);

  const monthAppts = scopedAppointmentsAll.filter((a) =>
    isDateInRange(a.scheduledTime, thirtyDaysStart, yesterdayEnd)
  );
  const monthCompletedList = monthAppts.filter(isCompletedAppt);
  const monthActiveDays = new Set(
    monthCompletedList
      .map((a) => (a.scheduledTime ? formatLocalIsoDate(new Date(a.scheduledTime)) : ''))
      .filter(Boolean)
  );
  const last30DaysAvgDailyCompleted =
    monthActiveDays.size > 0
      ? Math.round((monthCompletedList.length / monthActiveDays.size) * 10) / 10
      : 0;
  const last30DaysAvgTurnaroundMins = computeAverageTurnaroundMins(monthCompletedList);

  let last30DaysAvgDailyGross: number | undefined;
  if (isFinancialAllowed) {
    const monthInvs = validInvoices.filter((inv) =>
      isDateInRange(inv.paidAt || inv.createdAt, thirtyDaysStart, yesterdayEnd)
    );
    const revDays = new Set(
      monthInvs
        .map((inv) => {
          const dt = inv.paidAt || inv.createdAt;
          return dt ? formatLocalIsoDate(new Date(dt)) : '';
        })
        .filter(Boolean)
    );
    const totalMonthGross = monthInvs.reduce((sum, inv) => sum + Number(inv.totalAmount || 0), 0);
    last30DaysAvgDailyGross = revDays.size > 0 ? Math.round(totalMonthGross / revDays.size) : 0;
  }

  const avgMinutesSavedVsYesterday =
    yesterdayAvgTurnaroundMins > 0 && todayAvgTurnaroundMins > 0
      ? Math.round(yesterdayAvgTurnaroundMins - todayAvgTurnaroundMins)
      : 0;
  const avgMinutesSavedVsMonth =
    last30DaysAvgTurnaroundMins > 0 && todayAvgTurnaroundMins > 0
      ? Math.round(last30DaysAvgTurnaroundMins - todayAvgTurnaroundMins)
      : 0;
  const paceDeltaSameHourVsYesterday = todayCompleted - yesterdayCompletedByNow;
  const paceDeltaVsMonthlyDailyAvg =
    last30DaysAvgDailyCompleted > 0
      ? Math.round((todayCompleted - last30DaysAvgDailyCompleted) * 10) / 10
      : 0;

  // Individual attendance & shift timing lookup (strictly own attendance row only).
  const ownAttendance = matchedStaff
    ? attendanceDocs.find(
        (att) =>
          String(att.staffId || '') === String(matchedStaff._id) ||
          stripTitlePrefix(att.staffName || '') === stripTitlePrefix(matchedStaff.name || '')
      )
    : undefined;

  let workedMinutesToday = 0;
  if (ownAttendance?.checkInTime) {
    const checkInMs = new Date(ownAttendance.checkInTime).getTime();
    const checkOutMs = ownAttendance.checkOutTime
      ? new Date(ownAttendance.checkOutTime).getTime()
      : Math.max(now.getTime(), checkInMs);
    workedMinutesToday = Math.max(0, Math.round((checkOutMs - checkInMs) / 60000));
  } else if (Number(ownAttendance?.workingHours || 0) > 0) {
    workedMinutesToday = Math.round(Number(ownAttendance.workingHours) * 60);
  }

  const primarySpecialty =
    (Array.isArray(matchedStaff?.specialties) && matchedStaff.specialties[0]) ||
    todayAppts.find((a) => Boolean(a?.serviceCategory || a?.serviceName))?.serviceCategory ||
    todayAppts.find((a) => Boolean(a?.serviceName))?.serviceName;

  let workStyleTag: SalonWorkStyleTag = 'ready_shift';
  if (todayCompleted === 0 && todayInChair === 0 && todayPending === 0) {
    workStyleTag = 'ready_shift';
  } else if (roleScope === 'frontdesk' && avgWaitMins > 0 && avgWaitMins <= 15) {
    workStyleTag = 'queue_optimizer';
  } else if (avgMinutesSavedVsYesterday >= 4 || avgMinutesSavedVsMonth >= 4 || paceDeltaSameHourVsYesterday > 0) {
    workStyleTag = 'high_velocity';
  } else if (todayAvgTurnaroundMins >= 75) {
    workStyleTag = 'specialty_precision';
  } else {
    workStyleTag = 'balanced_flow';
  }

  const activeStylistsOnFloor = staffDocs.filter((s) => s.status !== 'off_duty').length;
  const holidayStatus = evaluateSalonHolidayStatusForIso(
    todayIso,
    input.holidays || [],
    input.weeklyOffDays || [],
    input.holidayWorkOverrides || []
  );
  const selectedDateHolidayStatus =
    selectedDateStr && selectedDateStr !== todayIso
      ? evaluateSalonHolidayStatusForIso(
          selectedDateStr,
          input.holidays || [],
          input.weeklyOffDays || [],
          input.holidayWorkOverrides || []
        )
      : null;

  return {
    roleScope,
    branchId,
    branchName: branchName || 'Tharo Salon & Spa',
    holidayStatus,
    selectedDateHolidayStatus,
    personContext: {
      staffId: matchedStaffId || undefined,
      staffName: matchedStaff?.name || effectiveStaffName || undefined,
      stationLabel:
        matchedStaff?.chairNumber ||
        (roleScope === 'frontdesk'
          ? 'Reception Desk'
          : roleScope === 'finance'
            ? 'Accounts & Inventory'
            : undefined),
      specialtyFocus: primarySpecialty || undefined,
      shiftStart: matchedStaff?.shiftHours?.start || '09:30',
      shiftEnd:
        matchedStaff?.shiftHours?.end ||
        (roleScope === 'super_admin' || roleScope === 'branch_manager' ? '21:00' : '19:30'),
      workedMinutesToday,
      clockInIso: ownAttendance?.checkInTime
        ? new Date(ownAttendance.checkInTime).toISOString()
        : undefined,
      clockOutIso: ownAttendance?.checkOutTime
        ? new Date(ownAttendance.checkOutTime).toISOString()
        : undefined,
      workStyleTag,
    },
    today: {
      completedCount: todayCompleted,
      inChairCount: todayInChair,
      pendingCount: todayPending,
      remainingCount: todayRemaining,
      totalCount: todayAppts.length,
      cancelledCount: todayCancelled,
      waitlistCount: scopedWaitlist.length,
      avgWaitMins: roleScope === 'stylist' ? 0 : avgWaitMins,
      avgTurnaroundMins: todayAvgTurnaroundMins,
      ...(roleScope === 'super_admin' || roleScope === 'branch_manager'
        ? {
            activeStylistsCount: activeStylistsOnFloor,
            inUseStations,
            totalStations,
          }
        : roleScope === 'frontdesk'
          ? { inUseStations, totalStations }
          : {}),
      ...(isFinancialAllowed
        ? {
            settledBillsCount: todayInvoices.length,
            grossAmount: todayGrossAmount,
            expensesAmount: todayExpensesAmount,
            netProfitAmount: todayNetProfitAmount,
            marginPct: todayMarginPct,
            lowStockCount: lowStockProducts.length,
          }
        : {}),
    },
    scopeStats: {
      scope: timeScope,
      completedCount: scopeCompleted,
      remainingCount: scopeRemaining,
      totalCount: scopeAppts.length,
      avgWaitMins: roleScope === 'stylist' ? 0 : avgWaitMins,
      prevCompletedCount: prevScopeCompleted,
      ...(isFinancialAllowed
        ? {
            settledBillsCount: scopeInvoices.length,
            grossAmount: scopeGross,
            revGrowthPct: scopeRevGrowthPct,
          }
        : {}),
    },
    ...(selectedDateStats ? { selectedDateStats } : {}),
    benchmarks: {
      yesterdayCompletedByNow,
      yesterdayTotalCompleted,
      yesterdayAvgTurnaroundMins,
      last30DaysAvgDailyCompleted,
      last30DaysAvgTurnaroundMins,
      ...(isFinancialAllowed && last30DaysAvgDailyGross !== undefined
        ? { last30DaysAvgDailyGross }
        : {}),
      avgMinutesSavedVsYesterday,
      avgMinutesSavedVsMonth,
      paceDeltaSameHourVsYesterday,
      paceDeltaVsMonthlyDailyAvg,
    },
  };
}
