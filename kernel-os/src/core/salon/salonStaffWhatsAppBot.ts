import SalonStaff from '../../models/salon/SalonStaff';
import SalonAppointment from '../../models/salon/SalonAppointment';
import SalonAttendance from '../../models/salon/SalonAttendance';
import SalonPayroll from '../../models/salon/SalonPayroll';
import SalonInvoice from '../../models/salon/SalonInvoice';
import SalonService from '../../models/salon/SalonService';
import SalonProduct from '../../models/salon/SalonProduct';
import SalonWaitlist from '../../models/salon/SalonWaitlist';
import SalonCashShift from '../../models/salon/SalonCashShift';
import SalonSettings from '../../models/salon/SalonSettings';
import SalonStaffBotLog from '../../models/salon/SalonStaffBotLog';
import { getEffectiveSalonPolicy, ISalonPolicy } from './salonPolicy';
import {
  getIstDateKey,
  getIstDayBounds,
  getIstMonthKey,
  getTenantQueryValue,
  isPrimarySalonBranchId,
  normalizeSalonBranchId,
} from './salonHelpers';
import { sendWhatsAppSmartMessage } from '../messaging/smartInterceptor';

export type StaffBotTriggerKey = keyof ISalonPolicy['staffWhatsAppBot']['triggers'];

export interface ParsedStaffBotCommand {
  triggerKey: StaffBotTriggerKey;
  months?: Array<{ year: number; month: number; key: string; label: string }>;
  categoryQuery?: string;
  argsLabel: string;
  source: 'text' | 'interactive';
}

const MONTH_ALIASES: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const MONTH_SHORT_NAMES = [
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
];

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const STAFF_BOT_KEYWORDS: Record<StaffBotTriggerKey, string[]> = {
  menu: ['menu', 'help', 'staff'],
  today: ['schedule', 'today'],
  next: ['next'],
  tomorrow: ['tomorrow', 'kal'],
  week: ['week'],
  floor: ['salon', 'floor'],
  free: ['free', 'slots'],
  waitlist: ['waitlist', 'waiting'],
  commission: ['commission', 'earnings'],
  attendance: ['attendance', 'shift'],
  leave: ['leave', 'leaves'],
  rates: ['rates', 'prices'],
  stock: ['stock', 'lowstock'],
  eod: ['summary', 'eod'],
  dues: ['dues', 'pending'],
};

const KEYWORD_TO_TRIGGER: Map<string, StaffBotTriggerKey> = new Map();
for (const [key, list] of Object.entries(STAFF_BOT_KEYWORDS) as Array<[StaffBotTriggerKey, string[]]>) {
  for (const kw of list) {
    KEYWORD_TO_TRIGGER.set(kw, key);
  }
}

const VALID_TRIGGER_KEYS = new Set<StaffBotTriggerKey>(
  Object.keys(STAFF_BOT_KEYWORDS) as StaffBotTriggerKey[]
);

function normalizeCommandText(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    // Strip leading/trailing whitespace & punctuation (never strips internal comma separators until tokenized)
    .replace(/^[\s,.!?;:'"`~()[\]{}]+/, '')
    .replace(/[\s,.!?;:'"`~()[\]{}]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseMonthArgs(
  argText: string,
  nowIst: Date = new Date()
): { valid: boolean; months: Array<{ year: number; month: number; key: string; label: string }> } {
  const cleaned = argText
    .replace(/[,;/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return { valid: true, months: [] };

  const tokens = cleaned.split(' ').filter(Boolean);
  const currentYear = Number(getIstDateKey(nowIst).slice(0, 4));
  const currentMonth = Number(getIstDateKey(nowIst).slice(5, 7));

  let explicitYear: number | null = null;
  const rawMonthNums: number[] = [];

  for (const tok of tokens) {
    if (/^20\d{2}$/.test(tok)) {
      if (explicitYear !== null && explicitYear !== Number(tok)) {
        return { valid: false, months: [] };
      }
      explicitYear = Number(tok);
      continue;
    }
    const mNum = MONTH_ALIASES[tok];
    if (!mNum) {
      // Non-month trailing word -> reject so normal chat sentences never misfire
      return { valid: false, months: [] };
    }
    rawMonthNums.push(mNum);
  }

  if (rawMonthNums.length === 0) {
    return { valid: false, months: [] };
  }

  const seen = new Set<string>();
  const months: Array<{ year: number; month: number; key: string; label: string }> = [];
  for (const m of rawMonthNums) {
    // If no explicit year is given and the requested month is in the future, pick previous year (e.g. asking "dec" in Jan).
    const year = explicitYear ?? (m > currentMonth ? currentYear - 1 : currentYear);
    const key = `${year}-${String(m).padStart(2, '0')}`;
    if (seen.has(key)) continue;
    seen.add(key);
    months.push({
      year,
      month: m,
      key,
      label: `${MONTH_SHORT_NAMES[m - 1]} ${year}`,
    });
  }

  return { valid: true, months };
}

/**
 * Strict exact-word command parser for Salon Staff WhatsApp Self-Service Bot.
 * - Case-insensitive
 * - Tolerates leading/trailing spaces & punctuation
 * - Never misfires on unrelated sentences containing a keyword
 * - Supports optional month arguments on `commission` / `attendance` and optional category on `rates`
 */
export function parseSalonStaffCommand(
  rawText: string,
  interactiveActionId?: string | null,
  enabledTriggers?: Partial<ISalonPolicy['staffWhatsAppBot']['triggers']> | null,
  now: Date = new Date()
): ParsedStaffBotCommand | null {
  const isEnabled = (k: StaffBotTriggerKey) =>
    enabledTriggers ? enabledTriggers[k] !== false : true;

  if (interactiveActionId && interactiveActionId.startsWith('salon_staff_cmd:')) {
    const key = interactiveActionId.slice('salon_staff_cmd:'.length).trim() as StaffBotTriggerKey;
    if (VALID_TRIGGER_KEYS.has(key) && isEnabled(key)) {
      return {
        triggerKey: key,
        argsLabel: '',
        source: 'interactive',
      };
    }
    return null;
  }

  const normalized = normalizeCommandText(rawText);
  if (!normalized) return null;

  // Direct single-word exact match
  const exactKey = KEYWORD_TO_TRIGGER.get(normalized);
  if (exactKey) {
    if (!isEnabled(exactKey)) return null;
    return {
      triggerKey: exactKey,
      argsLabel: '',
      source: 'text',
    };
  }

  // Exact command + allowed arguments (`commission mar`, `commission jan, feb`, `attendance feb`, `rates hair`)
  const firstSpace = normalized.indexOf(' ');
  const firstComma = normalized.indexOf(',');
  let splitIdx = -1;
  if (firstSpace !== -1 && firstComma !== -1) splitIdx = Math.min(firstSpace, firstComma);
  else splitIdx = Math.max(firstSpace, firstComma);
  if (splitIdx === -1) return null;

  const head = normalized.slice(0, splitIdx).replace(/[,]+$/, '').trim();
  const rest = normalized.slice(splitIdx + 1).replace(/^[\s,]+/, '').trim();
  if (!head || !rest) return null;

  const headKey = KEYWORD_TO_TRIGGER.get(head);
  if (!headKey || !isEnabled(headKey)) return null;

  if (headKey === 'commission' || headKey === 'attendance') {
    const parsed = parseMonthArgs(rest, now);
    if (!parsed.valid) return null;
    return {
      triggerKey: headKey,
      months: parsed.months,
      argsLabel: parsed.months.map((m) => m.label).join(', '),
      source: 'text',
    };
  }

  if (headKey === 'rates') {
    // Allow 1-2 short category words (letters/spaces only, max 24 chars)
    if (!/^[a-z][a-z\s&/-]{0,23}$/.test(rest) || rest.split(/\s+/).length > 2) {
      return null;
    }
    return {
      triggerKey: 'rates',
      categoryQuery: rest,
      argsLabel: rest,
      source: 'text',
    };
  }

  // All other commands require exact single word (extra words -> do NOT misfire)
  return null;
}

function firstNameOnly(fullName?: string | null): string {
  const clean = String(fullName || '').trim();
  if (!clean) return 'Client';
  return clean.split(/\s+/)[0].slice(0, 20);
}

function formatIstTime(dateVal?: Date | string | null): string {
  if (!dateVal) return '—';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function formatInr(amount: number): string {
  return `₹${Math.round(Number(amount || 0)).toLocaleString('en-IN')}`;
}

function formatStatusLabel(status?: string): string {
  switch (String(status || '').toLowerCase()) {
    case 'checked_in':
      return 'Checked In';
    case 'in_chair':
      return 'In Chair';
    case 'completed':
      return 'Done';
    case 'confirmed':
      return 'Confirmed';
    case 'booked':
      return 'Booked';
    case 'pending':
      return 'Pending';
    case 'no_show':
      return 'No Show';
    case 'cancelled':
      return 'Cancelled';
    default:
      return status || 'Scheduled';
  }
}

function isManagerOrOwnerRole(role?: string | null, roleId?: string | null): boolean {
  const r = String(role || '').toLowerCase();
  const id = String(roleId || '').toLowerCase();
  return (
    id === 'role_super_admin' ||
    id === 'role_salon_director' ||
    /\b(owner|super\s*admin|director|manager|lead|head)\b/.test(r)
  );
}

function buildBranchFilter(branchId: string): Record<string, any> {
  if (isPrimarySalonBranchId(branchId)) {
    return {
      $or: [
        { branchId: { $in: ['main', branchId] } },
        { branchId: { $exists: false } },
        { branchId: null },
        { branchId: '' },
      ],
    };
  }
  return { branchId };
}

function appointmentMatchesStaff(appt: any, staffId: string, staffNameLower: string): boolean {
  if (appt.stylistId && String(appt.stylistId) === staffId) return true;
  if (appt.stylistName && String(appt.stylistName).trim().toLowerCase() === staffNameLower) return true;
  if (Array.isArray(appt.services)) {
    return appt.services.some(
      (s: any) =>
        (s?.stylistId && String(s.stylistId) === staffId) ||
        (s?.stylistName && String(s.stylistName).trim().toLowerCase() === staffNameLower)
    );
  }
  return false;
}

function addDaysIst(baseDateKey: string, deltaDays: number): string {
  const { start } = getIstDayBounds(baseDateKey);
  return getIstDateKey(new Date(start.getTime() + deltaDays * 24 * 60 * 60 * 1000));
}

function weekdayNameForIstDateKey(dateKey: string): string {
  const { start } = getIstDayBounds(dateKey);
  // Shift to IST midday so UTC day always aligns with IST weekday
  const istMidday = new Date(start.getTime() + 12 * 60 * 60 * 1000);
  const name = istMidday.toLocaleDateString('en-US', { timeZone: 'Asia/Kolkata', weekday: 'long' });
  return WEEKDAY_NAMES.find((w) => w.toLowerCase() === name.toLowerCase()) || name;
}

function parseHHMMToMinutes(hhmm?: string | null, fallback = 600): number {
  const m = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallback;
  return Math.max(0, Math.min(23 * 60 + 59, Number(m[1]) * 60 + Number(m[2])));
}

function formatMinutesAsTime(mins: number): string {
  const h = Math.floor(mins / 60) % 24;
  const mm = mins % 60;
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(mm).padStart(2, '0')} ${ampm}`;
}

function getIstMinutesOfDay(dateVal: Date): number {
  const parts = dateVal
    .toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false })
    .split(':');
  return Number(parts[0] || 0) * 60 + Number(parts[1] || 0);
}

function formatMonthKeyLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const mIdx = Math.max(0, Math.min(11, Number(mStr) - 1));
  return `${MONTH_SHORT_NAMES[mIdx]} ${yStr}`;
}

function getLastNMonthKeys(count: number, now: Date = new Date()): string[] {
  const currentKey = getIstMonthKey(now);
  let year = Number(currentKey.slice(0, 4));
  let month = Number(currentKey.slice(5, 7));
  const result: string[] = [];
  for (let i = 0; i < count; i += 1) {
    result.push(`${year}-${String(month).padStart(2, '0')}`);
    month -= 1;
    if (month === 0) {
      month = 12;
      year -= 1;
    }
  }
  return result;
}

export async function handleInboundSalonStaffCommand(params: {
  tenant: any;
  customer: any;
  fromPhone?: string | null;
  content: string;
  interactiveData?: { actionId?: string; actionTitle?: string } | null;
  now?: Date;
  skipWhatsAppSend?: boolean;
}): Promise<{
  handled: boolean;
  triggerKey?: StaffBotTriggerKey;
  replyText?: string;
  isInteractiveMenu?: boolean;
  replyStatus?: 'sent' | 'denied_role' | 'send_failed';
  staffName?: string;
  branchId?: string;
}> {
  const { tenant, customer, content, interactiveData, skipWhatsAppSend } = params;
  const now = params.now || new Date();

  if (String(tenant?.vertical || '').trim().toLowerCase() !== 'salon') {
    return { handled: false };
  }

  const senderDigits = String(params.fromPhone || customer?.phone || '')
    .replace(/[^0-9]/g, '')
    .slice(-10);
  if (senderDigits.length < 10) {
    return { handled: false };
  }

  const tenantIdStr = String(tenant._id);
  const tenantScope = await getTenantQueryValue(tenantIdStr);

  // Match strictly against active SalonStaff phone (last 10 digits)
  const matchedStaff: any = await SalonStaff.findOne({
    tenantId: tenantScope,
    isActive: { $ne: false },
    phone: { $regex: `${senderDigits}$` },
  })
    .select(
      '_id name phone role roleId branchId chairNumber shiftHours weeklyOffDay leaveLedger commissionRate productCommissionRate'
    )
    .lean();

  if (!matchedStaff) {
    return { handled: false };
  }

  const branchId = normalizeSalonBranchId(matchedStaff.branchId || 'main');
  const policy = await getEffectiveSalonPolicy(tenantIdStr, branchId);
  const botCfg = policy.staffWhatsAppBot;
  if (!botCfg || botCfg.enabled === false) {
    return { handled: false };
  }

  const parsed = parseSalonStaffCommand(
    content,
    interactiveData?.actionId,
    botCfg.triggers,
    now
  );
  if (!parsed) {
    return { handled: false };
  }

  const staffId = String(matchedStaff._id);
  const staffName = String(matchedStaff.name || 'Team Member');
  const staffNameLower = staffName.trim().toLowerCase();
  const isManager = isManagerOrOwnerRole(matchedStaff.role, matchedStaff.roleId);
  const branchFilter = buildBranchFilter(branchId);

  const branchSettings: any = await SalonSettings.findOne({
    tenantId: tenantScope,
    branchId,
  })
    .select('branchName businessHours chairsCount stationsCount')
    .lean()
    .catch(() => null);
  const branchLabel = branchSettings?.branchName || (branchId === 'main' ? 'Main Branch' : branchId);

  const todayKey = getIstDateKey(now);
  const todayBounds = getIstDayBounds(todayKey);
  const currentMonthKey = getIstMonthKey(now);

  let replyText = '';
  let isInteractiveMenu = false;
  let replyStatus: 'sent' | 'denied_role' | 'send_failed' = 'sent';

  try {
    if (parsed.triggerKey === 'menu') {
      isInteractiveMenu = true;
      replyText = `Hi ${firstNameOnly(staffName)}, tap an option below to check your ${branchLabel} updates.\n\nQuick typed commands:\n• commission mar  /  commission jan, feb\n• attendance feb\n• rates hair\n• kal, week, free, waitlist, stock${isManager ? ', eod, dues' : ''}`;
    } else if (parsed.triggerKey === 'today') {
      const appts: any[] = await SalonAppointment.find({
        tenantId: tenantScope,
        ...branchFilter,
        scheduledTime: { $gte: todayBounds.start, $lte: todayBounds.end },
        status: { $ne: 'cancelled' },
      })
        .sort({ scheduledTime: 1 })
        .select('scheduledTime serviceName services clientName chairNumber stylistId stylistName status durationMinutes')
        .lean();

      const mine = appts.filter((a) => appointmentMatchesStaff(a, staffId, staffNameLower));
      if (mine.length === 0) {
        replyText = `📅 *Today's Schedule (${todayKey})*\n${branchLabel}\n\nNo bookings assigned to you yet today.`;
      } else {
        const lines = mine.slice(0, 15).map(
          (a, i) =>
            `${i + 1}. *${formatIstTime(a.scheduledTime)}* — ${a.serviceName} (${a.durationMinutes || 45}m)\n   ${firstNameOnly(a.clientName)} · ${a.chairNumber || 'Chair'} · ${formatStatusLabel(a.status)}`
        );
        replyText = `📅 *Today's Schedule (${todayKey})*\n${branchLabel} · ${mine.length} booking${mine.length === 1 ? '' : 's'}\n\n${lines.join('\n')}${mine.length > 15 ? `\n\n+${mine.length - 15} more bookings.` : ''}`;
      }
    } else if (parsed.triggerKey === 'next') {
      const appts: any[] = await SalonAppointment.find({
        tenantId: tenantScope,
        ...branchFilter,
        scheduledTime: { $gte: new Date(now.getTime() - 30 * 60 * 1000), $lte: todayBounds.end },
        status: { $in: ['pending', 'booked', 'confirmed', 'checked_in', 'in_chair'] },
      })
        .sort({ scheduledTime: 1 })
        .select('scheduledTime serviceName clientName chairNumber stylistId stylistName status durationMinutes notes')
        .lean();

      const nextAppt = appts.find((a) => appointmentMatchesStaff(a, staffId, staffNameLower));
      if (!nextAppt) {
        replyText = `⏭️ *Next Client*\n\nNo more upcoming bookings for you today at ${branchLabel}.`;
      } else {
        const noteLine = nextAppt.notes ? `\nNotes: ${String(nextAppt.notes).slice(0, 120)}` : '';
        replyText = `⏭️ *Next Client*\n*${formatIstTime(nextAppt.scheduledTime)}* — ${nextAppt.serviceName} (${nextAppt.durationMinutes || 45}m)\nClient: ${firstNameOnly(nextAppt.clientName)}\nStation: ${nextAppt.chairNumber || 'Assigned Chair'}\nStatus: ${formatStatusLabel(nextAppt.status)}${noteLine}`;
      }
    } else if (parsed.triggerKey === 'tomorrow') {
      const tomorrowKey = addDaysIst(todayKey, 1);
      const tBounds = getIstDayBounds(tomorrowKey);
      const tWeekday = weekdayNameForIstDateKey(tomorrowKey);
      const isOff =
        matchedStaff.weeklyOffDay &&
        String(matchedStaff.weeklyOffDay).toLowerCase() === tWeekday.toLowerCase();

      const appts: any[] = await SalonAppointment.find({
        tenantId: tenantScope,
        ...branchFilter,
        scheduledTime: { $gte: tBounds.start, $lte: tBounds.end },
        status: { $ne: 'cancelled' },
      })
        .sort({ scheduledTime: 1 })
        .select('scheduledTime serviceName clientName chairNumber stylistId stylistName status durationMinutes')
        .lean();

      const mine = appts.filter((a) => appointmentMatchesStaff(a, staffId, staffNameLower));
      const shiftLine = isOff
        ? `Weekly Off (${tWeekday})`
        : `Shift: ${matchedStaff.shiftHours?.start || '09:30'} – ${matchedStaff.shiftHours?.end || '19:30'}`;

      if (mine.length === 0) {
        replyText = `📆 *Tomorrow (${tomorrowKey} · ${tWeekday})*\n${shiftLine}\n\nNo bookings scheduled for you tomorrow.`;
      } else {
        const lines = mine.slice(0, 12).map(
          (a, i) =>
            `${i + 1}. *${formatIstTime(a.scheduledTime)}* — ${a.serviceName}\n   ${firstNameOnly(a.clientName)} · ${a.chairNumber || 'Chair'}`
        );
        replyText = `📆 *Tomorrow (${tomorrowKey} · ${tWeekday})*\n${shiftLine} · ${mine.length} booking${mine.length === 1 ? '' : 's'}\n\n${lines.join('\n')}`;
      }
    } else if (parsed.triggerKey === 'week') {
      const endKey = addDaysIst(todayKey, 6);
      const endBounds = getIstDayBounds(endKey);
      const appts: any[] = await SalonAppointment.find({
        tenantId: tenantScope,
        ...branchFilter,
        scheduledTime: { $gte: todayBounds.start, $lte: endBounds.end },
        status: { $ne: 'cancelled' },
      })
        .sort({ scheduledTime: 1 })
        .select('scheduledTime stylistId stylistName services')
        .lean();

      const mine = appts.filter((a) => appointmentMatchesStaff(a, staffId, staffNameLower));
      const lines: string[] = [];
      for (let d = 0; d < 7; d += 1) {
        const dKey = addDaysIst(todayKey, d);
        const wDay = weekdayNameForIstDateKey(dKey);
        const isOff =
          matchedStaff.weeklyOffDay &&
          String(matchedStaff.weeklyOffDay).toLowerCase() === wDay.toLowerCase();
        const dayAppts = mine.filter((a) => getIstDateKey(a.scheduledTime) === dKey);
        if (isOff && dayAppts.length === 0) {
          lines.push(`• *${dKey.slice(5)} (${wDay.slice(0, 3)})*: Weekly Off`);
        } else if (dayAppts.length === 0) {
          lines.push(`• *${dKey.slice(5)} (${wDay.slice(0, 3)})*: 0 appts`);
        } else {
          const first = formatIstTime(dayAppts[0].scheduledTime);
          const last = formatIstTime(dayAppts[dayAppts.length - 1].scheduledTime);
          lines.push(`• *${dKey.slice(5)} (${wDay.slice(0, 3)})*: ${dayAppts.length} appt${dayAppts.length === 1 ? '' : 's'} (${first} – ${last})`);
        }
      }
      replyText = `🗓️ *My Next 7 Days*\n${branchLabel} · Total ${mine.length} booking${mine.length === 1 ? '' : 's'}\n\n${lines.join('\n')}`;
    } else if (parsed.triggerKey === 'floor') {
      const appts: any[] = await SalonAppointment.find({
        tenantId: tenantScope,
        ...branchFilter,
        scheduledTime: { $gte: todayBounds.start, $lte: todayBounds.end },
        status: { $ne: 'cancelled' },
      })
        .sort({ scheduledTime: 1 })
        .select('scheduledTime stylistName status')
        .lean();

      const byStylist = new Map<string, { total: number; done: number; active: number; first?: Date; last?: Date }>();
      let completed = 0;
      let inChair = 0;
      let upcoming = 0;
      for (const a of appts) {
        const st = String(a.status || '');
        if (st === 'completed') completed += 1;
        else if (st === 'in_chair' || st === 'checked_in') inChair += 1;
        else if (st !== 'no_show') upcoming += 1;

        const sName = String(a.stylistName || 'Unassigned').trim();
        const entry = byStylist.get(sName) || { total: 0, done: 0, active: 0 };
        entry.total += 1;
        if (st === 'completed') entry.done += 1;
        else if (st === 'in_chair' || st === 'checked_in') entry.active += 1;
        const dt = new Date(a.scheduledTime);
        if (!entry.first || dt < entry.first) entry.first = dt;
        if (!entry.last || dt > entry.last) entry.last = dt;
        byStylist.set(sName, entry);
      }

      const rows = Array.from(byStylist.entries())
        .sort((a, b) => b[1].total - a[1].total)
        .slice(0, 12)
        .map(
          ([name, info]) =>
            `• *${name}*: ${info.total} appt${info.total === 1 ? '' : 's'} (${info.done} done${info.active ? `, ${info.active} live` : ''})${info.first ? ` · ${formatIstTime(info.first)}–${formatIstTime(info.last)}` : ''}`
        );

      replyText = `🏢 *Branch Floor Schedule (${todayKey})*\n${branchLabel}\nTotal: ${appts.length} · Live: ${inChair} · Upcoming: ${upcoming} · Done: ${completed}\n\n${rows.length ? rows.join('\n') : 'No appointments on the floor yet today.'}`;
    } else if (parsed.triggerKey === 'free') {
      const openMin = parseHHMMToMinutes(branchSettings?.businessHours?.start, 10 * 60);
      const closeMin = parseHHMMToMinutes(branchSettings?.businessHours?.end, 20 * 60);
      const chairs = Math.max(1, Number(branchSettings?.chairsCount || branchSettings?.stationsCount || 4));
      const appts: any[] = await SalonAppointment.find({
        tenantId: tenantScope,
        ...branchFilter,
        scheduledTime: { $gte: todayBounds.start, $lte: todayBounds.end },
        status: { $nin: ['cancelled', 'no_show'] },
      })
        .select('scheduledTime durationMinutes')
        .lean();

      const nowMin = getIstMinutesOfDay(now);
      const slotLines: string[] = [];
      for (let t = openMin; t + 60 <= closeMin; t += 60) {
        if (t + 30 < nowMin) continue;
        const busy = appts.filter((a) => {
          const s = getIstMinutesOfDay(new Date(a.scheduledTime));
          const e = s + Math.max(15, Number(a.durationMinutes || 45));
          return s < t + 60 && e > t;
        }).length;
        const openChairs = Math.max(0, chairs - busy);
        if (openChairs > 0) {
          slotLines.push(`• ${formatMinutesAsTime(t)}–${formatMinutesAsTime(t + 60)}: ${openChairs}/${chairs} open`);
        }
      }
      replyText = `🟢 *Open Walk-In Slots (${todayKey})*\n${branchLabel} · ${chairs} stations\n\n${slotLines.length ? slotLines.slice(0, 12).join('\n') : 'All remaining slots today are currently booked.'}`;
    } else if (parsed.triggerKey === 'waitlist') {
      const waiting: any[] = await SalonWaitlist.find({
        tenantId: tenantScope,
        ...branchFilter,
        requestedDate: todayKey,
        status: { $in: ['Waiting', 'Notified'] },
      })
        .sort({ createdAt: 1 })
        .select('serviceName preferredTime stylistName status')
        .lean();

      if (waiting.length === 0) {
        replyText = `⏳ *Today's Waitlist (${todayKey})*\n${branchLabel}\n\nNo clients currently waiting.`;
      } else {
        const lines = waiting.slice(0, 12).map(
          (w, i) =>
            `${i + 1}. ${w.serviceName} · ${w.preferredTime}\n   Stylist: ${w.stylistName || 'Any'} · ${w.status}`
        );
        replyText = `⏳ *Today's Waitlist (${todayKey})*\n${branchLabel} · ${waiting.length} waiting\n\n${lines.join('\n')}`;
      }
    } else if (parsed.triggerKey === 'commission') {
      const requestedKeys =
        parsed.months && parsed.months.length > 0
          ? parsed.months.map((m) => m.key)
          : getLastNMonthKeys(12, now);

      const payrollDocs: any[] = await SalonPayroll.find({
        tenantId: tenantScope,
        staffId,
        month: { $in: requestedKeys },
      })
        .select('month serviceCount serviceCommissionEarned productCount productCommissionEarned status netPayable')
        .lean();
      const payrollByMonth = new Map<string, any>();
      for (const p of payrollDocs) payrollByMonth.set(String(p.month), p);

      // Live estimate for current month if no payroll doc exists yet
      let liveCurrent: { svcCount: number; svcComm: number; prodCount: number; prodComm: number } | null = null;
      if (requestedKeys.includes(currentMonthKey) && !payrollByMonth.has(currentMonthKey)) {
        const mStart = getIstDayBounds(`${currentMonthKey}-01`).start;
        const invoices: any[] = await SalonInvoice.find({
          tenantId: tenantScope,
          status: 'paid',
          createdAt: { $gte: mStart, $lte: now },
          'lineItems.staffId': staffId,
        })
          .select('lineItems')
          .lean();
        let svcCount = 0;
        let svcComm = 0;
        let prodCount = 0;
        let prodComm = 0;
        const defaultSvcRate = Number(matchedStaff.commissionRate || 0);
        const defaultProdRate = Number(matchedStaff.productCommissionRate || 0);
        for (const inv of invoices) {
          for (const li of inv.lineItems || []) {
            if (String(li.staffId || '') !== staffId) continue;
            const amt = Number(li.netTaxableAmount ?? li.totalPrice ?? 0);
            const rate =
              li.commissionRate !== undefined && li.commissionRate !== null
                ? Number(li.commissionRate)
                : li.itemType === 'product'
                ? defaultProdRate
                : defaultSvcRate;
            if (li.itemType === 'product') {
              prodCount += Number(li.quantity || 1);
              prodComm += (amt * rate) / 100;
            } else {
              svcCount += Number(li.quantity || 1);
              svcComm += (amt * rate) / 100;
            }
          }
        }
        liveCurrent = { svcCount, svcComm, prodCount, prodComm };
      }

      if (parsed.months && parsed.months.length === 1) {
        const mk = parsed.months[0].key;
        const p = payrollByMonth.get(mk);
        if (p) {
          const total = Number(p.serviceCommissionEarned || 0) + Number(p.productCommissionEarned || 0);
          replyText = `💰 *Commission — ${formatMonthKeyLabel(mk)}*\nStaff: ${firstNameOnly(staffName)}\n\n• Services: ${p.serviceCount || 0} → ${formatInr(p.serviceCommissionEarned || 0)}\n• Retail: ${p.productCount || 0} → ${formatInr(p.productCommissionEarned || 0)}\n• *Total Earned:* ${formatInr(total)}\n• Payslip Status: ${String(p.status || 'draft').toUpperCase()}`;
        } else if (mk === currentMonthKey && liveCurrent) {
          const total = liveCurrent.svcComm + liveCurrent.prodComm;
          replyText = `💰 *Commission — ${formatMonthKeyLabel(mk)} (Live Estimate)*\nStaff: ${firstNameOnly(staffName)}\n\n• Services: ${liveCurrent.svcCount} → ${formatInr(liveCurrent.svcComm)}\n• Retail: ${liveCurrent.prodCount} → ${formatInr(liveCurrent.prodComm)}\n• *Estimated Total:* ${formatInr(total)}`;
        } else {
          replyText = `💰 *Commission — ${formatMonthKeyLabel(mk)}*\n\nNo commission or payroll record found for ${formatMonthKeyLabel(mk)}.`;
        }
      } else {
        let grandTotal = 0;
        const lines: string[] = [];
        for (const mk of requestedKeys) {
          const p = payrollByMonth.get(mk);
          if (p) {
            const total = Number(p.serviceCommissionEarned || 0) + Number(p.productCommissionEarned || 0);
            grandTotal += total;
            lines.push(`• *${formatMonthKeyLabel(mk)}*: ${formatInr(total)} (${p.serviceCount || 0} svcs · ${String(p.status || 'draft').toUpperCase()})`);
          } else if (mk === currentMonthKey && liveCurrent) {
            const total = liveCurrent.svcComm + liveCurrent.prodComm;
            grandTotal += total;
            lines.push(`• *${formatMonthKeyLabel(mk)}*: ${formatInr(total)} (${liveCurrent.svcCount} svcs · Live)`);
          } else if (parsed.months && parsed.months.length > 0) {
            lines.push(`• *${formatMonthKeyLabel(mk)}*: No record`);
          }
        }
        const heading =
          parsed.months && parsed.months.length > 0
            ? `💰 *Commission Summary (${parsed.months.map((m) => m.label).join(', ')})*`
            : '💰 *Commission History (Last 12 Months)*';
        replyText =
          lines.length === 0
            ? `${heading}\n\nNo commission records found yet.`
            : `${heading}\n\n${lines.join('\n')}\n\n*Total:* ${formatInr(grandTotal)}`;
      }
    } else if (parsed.triggerKey === 'attendance') {
      const targetMonths =
        parsed.months && parsed.months.length > 0 ? parsed.months.map((m) => m.key) : [currentMonthKey];
      const shiftLine = `Shift: ${matchedStaff.shiftHours?.start || '09:30'}–${matchedStaff.shiftHours?.end || '19:30'} · Off: ${matchedStaff.weeklyOffDay || 'Not set'}`;

      const sections: string[] = [];
      for (const mk of targetMonths) {
        const docs: any[] = await SalonAttendance.find({
          tenantId: tenantScope,
          staffId,
          date: { $regex: `^${mk}-` },
        })
          .select('date status workingHours overtimeHours checkInTime checkOutTime')
          .lean();

        const counts = { Present: 0, Late: 0, Half_Day: 0, Absent: 0, On_Leave: 0, Weekly_Off: 0 };
        let hours = 0;
        let ot = 0;
        for (const d of docs) {
          if (d.status in counts) (counts as any)[d.status] += 1;
          hours += Number(d.workingHours || 0);
          ot += Number(d.overtimeHours || 0);
        }
        let todayLine = '';
        if (mk === currentMonthKey) {
          const todayRec = docs.find((d) => d.date === todayKey);
          todayLine = todayRec
            ? `\nToday: ${todayRec.status.replace('_', ' ')}${todayRec.checkInTime ? ` (in ${formatIstTime(todayRec.checkInTime)})` : ''}`
            : '\nToday: Not checked in yet';
        }
        sections.push(
          `*${formatMonthKeyLabel(mk)}*\nPresent: ${counts.Present} · Late: ${counts.Late} · Half Day: ${counts.Half_Day} · Absent: ${counts.Absent} · Leave: ${counts.On_Leave}\nHours: ${hours.toFixed(1)}h${ot > 0 ? ` (OT ${ot.toFixed(1)}h)` : ''}${todayLine}`
        );
      }
      replyText = `🕒 *Attendance & Shift*\n${shiftLine}\n\n${sections.join('\n\n')}`;
    } else if (parsed.triggerKey === 'leave') {
      const l = matchedStaff.leaveLedger || {
        earnedTotal: 0,
        earnedUsed: 0,
        sickTotal: 0,
        sickUsed: 0,
        casualTotal: 0,
        casualUsed: 0,
        lopDays: 0,
      };
      const elLeft = Math.max(0, Number(l.earnedTotal || 0) - Number(l.earnedUsed || 0));
      const slLeft = Math.max(0, Number(l.sickTotal || 0) - Number(l.sickUsed || 0));
      const clLeft = Math.max(0, Number(l.casualTotal || 0) - Number(l.casualUsed || 0));
      replyText = `🌴 *My Leave Balance*\n${firstNameOnly(staffName)}\n\n• Earned (EL): *${elLeft}* left (${l.earnedUsed || 0}/${l.earnedTotal || 0} used)\n• Sick (SL): *${slLeft}* left (${l.sickUsed || 0}/${l.sickTotal || 0} used)\n• Casual (CL): *${clLeft}* left (${l.casualUsed || 0}/${l.casualTotal || 0} used)\n• Loss of Pay (LOP): ${l.lopDays || 0} day${l.lopDays === 1 ? '' : 's'}`;
    } else if (parsed.triggerKey === 'rates') {
      const filter: Record<string, any> = {
        tenantId: tenantScope,
        ...branchFilter,
        isActive: { $ne: false },
      };
      if (parsed.categoryQuery) {
        const escaped = parsed.categoryQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        filter.$or = [
          { category: { $regex: escaped, $options: 'i' } },
          { name: { $regex: escaped, $options: 'i' } },
        ];
      }
      const services: any[] = await SalonService.find(filter)
        .sort({ category: 1, price: 1 })
        .limit(20)
        .select('name category price durationMinutes')
        .lean();

      if (services.length === 0) {
        replyText = `📋 *Service Rates*\n\nNo active services matched${parsed.categoryQuery ? ` "${parsed.categoryQuery}"` : ''} at ${branchLabel}.`;
      } else {
        const lines = services
          .slice(0, 15)
          .map((s) => `• *${s.name}* (${s.durationMinutes || 45}m) — ${formatInr(s.price)}`);
        replyText = `📋 *Service Rates${parsed.categoryQuery ? ` (${parsed.categoryQuery})` : ''}*\n${branchLabel}\n\n${lines.join('\n')}${!parsed.categoryQuery ? '\n\nTip: send *rates hair* or *rates facial* to filter.' : ''}`;
      }
    } else if (parsed.triggerKey === 'stock') {
      const products: any[] = await SalonProduct.find({
        tenantId: tenantScope,
        ...branchFilter,
        isActive: { $ne: false },
        $expr: { $lte: ['$stockLevel', '$lowStockThreshold'] },
      })
        .sort({ stockLevel: 1 })
        .limit(15)
        .select('name category stockLevel lowStockThreshold unitOfMeasure')
        .lean();

      if (products.length === 0) {
        replyText = `📦 *Low Stock Alert*\n${branchLabel}\n\nAll backbar & retail items are above threshold.`;
      } else {
        const lines = products.map(
          (p) =>
            `• *${p.name}*: ${p.stockLevel} ${p.unitOfMeasure || 'pcs'} left (min ${p.lowStockThreshold})`
        );
        replyText = `📦 *Low Stock Alert (${products.length})*\n${branchLabel}\n\n${lines.join('\n')}`;
      }
    } else if (parsed.triggerKey === 'eod') {
      if (!isManager) {
        replyStatus = 'denied_role';
        replyText = `🔒 Branch EOD Summary is restricted to Branch Managers and Owners.`;
      } else {
        const [appts, invoices, activeShift] = await Promise.all([
          SalonAppointment.find({
            tenantId: tenantScope,
            ...branchFilter,
            scheduledTime: { $gte: todayBounds.start, $lte: todayBounds.end },
          })
            .select('status')
            .lean(),
          SalonInvoice.find({
            tenantId: tenantScope,
            ...branchFilter,
            createdAt: { $gte: todayBounds.start, $lte: todayBounds.end },
            status: 'paid',
          })
            .select('totalAmount')
            .lean(),
          SalonCashShift.findOne({
            tenantId: tenantScope,
            ...branchFilter,
            status: 'open',
          })
            .select('openingCash expectedCash openedAt')
            .lean(),
        ]);

        const completed = appts.filter((a: any) => a.status === 'completed').length;
        const noShow = appts.filter((a: any) => a.status === 'no_show').length;
        const cancelled = appts.filter((a: any) => a.status === 'cancelled').length;
        const revenue = invoices.reduce((sum: number, i: any) => sum + Number(i.totalAmount || 0), 0);
        const shiftStr = activeShift
          ? `Open (Expected Cash ${formatInr((activeShift as any).expectedCash || (activeShift as any).openingCash || 0)})`
          : 'Closed';

        replyText = `📊 *Branch EOD Summary (${todayKey})*\n${branchLabel}\n\n• Bookings: *${appts.length}* (Done: ${completed} · No Show: ${noShow} · Cancelled: ${cancelled})\n• Paid Invoices: ${invoices.length}\n• Collected Revenue: *${formatInr(revenue)}*\n• Cash Shift: ${shiftStr}`;
      }
    } else if (parsed.triggerKey === 'dues') {
      if (!isManager) {
        replyStatus = 'denied_role';
        replyText = `🔒 Branch Pending Dues is restricted to Branch Managers and Owners.`;
      } else {
        const pending: any[] = await SalonInvoice.find({
          tenantId: tenantScope,
          ...branchFilter,
          status: 'pending',
        })
          .sort({ createdAt: -1 })
          .limit(20)
          .select('invoiceId clientName totalAmount createdAt')
          .lean();

        if (pending.length === 0) {
          replyText = `🧾 *Pending Dues*\n${branchLabel}\n\nZero unpaid invoices pending right now.`;
        } else {
          const totalDue = pending.reduce((sum, i) => sum + Number(i.totalAmount || 0), 0);
          const lines = pending
            .slice(0, 12)
            .map((i) => `• ${i.invoiceId}: ${firstNameOnly(i.clientName)} — ${formatInr(i.totalAmount)}`);
          replyText = `🧾 *Pending Dues (${pending.length})*\n${branchLabel} · Total ${formatInr(totalDue)}\n\n${lines.join('\n')}`;
        }
      }
    }
  } catch (handlerErr: any) {
    console.warn('[SalonStaffBot] Handler error:', handlerErr?.message || handlerErr);
    replyStatus = 'send_failed';
    replyText = 'Could not fetch your salon details right now. Please try again in a moment.';
  }

  // Send WhatsApp reply inside the FREE 24h Customer Service Window (0 Pipo Cr)
  if (!skipWhatsAppSend && replyText) {
    try {
      if (isInteractiveMenu) {
        const rowsPrimary = [
          botCfg.triggers.today && { id: 'salon_staff_cmd:today', title: 'My Schedule Today', description: 'Your bookings, chairs & times' },
          botCfg.triggers.next && { id: 'salon_staff_cmd:next', title: 'Next Client', description: 'Immediate next booking & notes' },
          botCfg.triggers.tomorrow && { id: 'salon_staff_cmd:tomorrow', title: 'Tomorrow Schedule', description: 'Tomorrow bookings & shift' },
          botCfg.triggers.floor && { id: 'salon_staff_cmd:floor', title: 'Branch Floor Load', description: 'Stylist load on your branch' },
          botCfg.triggers.free && { id: 'salon_staff_cmd:free', title: 'Open Walk-In Slots', description: 'Free chairs today' },
        ].filter(Boolean) as Array<{ id: string; title: string; description: string }>;

        const rowsWork = [
          botCfg.triggers.commission && { id: 'salon_staff_cmd:commission', title: 'My Commission', description: 'History (or type: commission mar)' },
          botCfg.triggers.attendance && { id: 'salon_staff_cmd:attendance', title: 'Attendance & Shift', description: 'Month summary & today check-in' },
          botCfg.triggers.leave && { id: 'salon_staff_cmd:leave', title: 'Leave Balance', description: 'EL, SL, CL & LOP left' },
          botCfg.triggers.rates && { id: 'salon_staff_cmd:rates', title: 'Service Rates', description: 'Current menu prices' },
          isManager && botCfg.triggers.eod && { id: 'salon_staff_cmd:eod', title: 'Branch EOD Summary', description: 'Revenue, bookings & cash shift' },
        ].filter(Boolean) as Array<{ id: string; title: string; description: string }>;

        const sections = [
          ...(rowsPrimary.length ? [{ title: 'Schedule & Floor', rows: rowsPrimary }] : []),
          ...(rowsWork.length ? [{ title: 'Work & Reports', rows: rowsWork }] : []),
        ];

        await sendWhatsAppSmartMessage({
          tenantId: tenantIdStr,
          customerId: String(customer._id),
          senderRole: 'ai',
          customText: replyText,
          interactive: {
            type: 'list',
            headerText: 'Staff Self-Service',
            bodyText: replyText,
            footerText: 'Free 24h staff reply · Zero client phones shown',
            action: {
              buttonTitle: 'View Options',
              sections,
            },
          },
        });
      } else {
        await sendWhatsAppSmartMessage({
          tenantId: tenantIdStr,
          customerId: String(customer._id),
          senderRole: 'ai',
          customText: replyText,
        });
      }
    } catch (sendErr: any) {
      replyStatus = 'send_failed';
      console.warn('[SalonStaffBot] WhatsApp send warning:', sendErr?.message || sendErr);
    }
  }

  // Keep thread visible & open for Super Admin oversight, but tag & suppress false client SLA alerts
  try {
    const existingTags = Array.isArray(customer.tags) ? customer.tags : [];
    const nextTags = existingTags.includes('staff_self_service')
      ? existingTags
      : [...existingTags, 'staff_self_service'];
    customer.tags = nextTags;
    if (botCfg.suppressClientSlaAndAi !== false) {
      customer.needsReply = false;
      customer.slaBreached = false;
    }
    await customer.save();
  } catch {}

  // Record 90-day Super Admin audit log ("who asked for what & when")
  try {
    await SalonStaffBotLog.create({
      tenantId: tenantIdStr,
      branchId,
      staffId,
      staffName,
      staffRole: String(matchedStaff.role || 'Staff'),
      phoneLast4: senderDigits.slice(-4),
      rawCommand: String(content || interactiveData?.actionTitle || parsed.triggerKey).slice(0, 120),
      triggerKey: parsed.triggerKey,
      argsLabel: parsed.argsLabel || '',
      replyStatus,
      replyPreview: replyText.replace(/\s+/g, ' ').slice(0, 180),
    });
  } catch (logErr: any) {
    console.warn('[SalonStaffBot] Audit log warning:', logErr?.message || logErr);
  }

  return {
    handled: true,
    triggerKey: parsed.triggerKey,
    replyText,
    isInteractiveMenu,
    replyStatus,
    staffName,
    branchId,
  };
}
