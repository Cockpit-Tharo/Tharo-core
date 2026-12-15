import { Request } from 'express';
import mongoose from 'mongoose';
import Tenant from '../tenant/Tenant';
import Customer from '../messaging/Customer';
import Message from '../messaging/Message';
import { sendWhatsAppSmartMessage } from '../messaging/smartInterceptor';
import { broadcastRealtimeEvent } from '../events/pusherService';
import SalonSettings, { ISalonHoliday } from '../../models/salon/SalonSettings';
import { getIstComponents, makeIstDate } from '../analytics/timeScopeBuckets';

export function normalizeIndianPhone(rawPhone: string): string {
  let clean = String(rawPhone || '').replace(/[^0-9+]/g, '').trim();
  if (!clean) return '';
  if (!clean.startsWith('+')) {
    clean =
      clean.startsWith('91') && clean.length === 12
        ? `+${clean}`
        : `+91${clean.replace(/^0+/, '')}`;
  }
  return clean;
}

async function resolveActiveDemoTenantId(): Promise<string | null> {
  const activeDemo = await Tenant.findOne({ slug: 'tharo-demo' }).select('_id').lean();
  return (activeDemo as any)?._id ? String((activeDemo as any)._id) : null;
}

export async function isDemoTenantId(tenantId: string): Promise<boolean> {
  if (!tenantId) return false;
  if (tenantId === 'tharo-demo') return true;
  if (/^[0-9a-fA-F]{24}$/.test(tenantId)) {
    const t = await Tenant.findById(tenantId).select('slug').lean();
    return (t as any)?.slug === 'tharo-demo';
  }
  return false;
}

export async function getTenantQueryValue(tenantId: string): Promise<string | { $in: string[] }> {
  const demo = await isDemoTenantId(tenantId);
  if (!demo) return tenantId;
  const activeDemoId = await resolveActiveDemoTenantId();
  return {
    $in: Array.from(new Set([tenantId, 'tharo-demo', ...(activeDemoId ? [activeDemoId] : [])])),
  };
}

export async function resolveMongoTenantId(tenantId: string): Promise<{ mongoTenantId: string | null; tenantName: string; tenantSlug: string }> {
  let tenantDoc: any = null;
  if (tenantId && /^[0-9a-fA-F]{24}$/.test(tenantId)) {
    tenantDoc = await Tenant.findById(tenantId).select('_id name slug').lean();
  }
  if (!tenantDoc && tenantId) {
    tenantDoc = await Tenant.findOne({ slug: tenantId }).select('_id name slug').lean();
  }
  if (!tenantDoc && tenantId === 'tharo-demo') {
    tenantDoc = await Tenant.findOne({ slug: 'tharo-demo' }).select('_id name slug').lean();
  }
  return {
    mongoTenantId: tenantDoc?._id?.toString() || null,
    tenantName: tenantDoc?.name || 'Tharo Salon & Spa',
    tenantSlug: tenantDoc?.slug || 'tharo-salon',
  };
}

export function extractBranchId(req: Request): string {
  const raw = req.query.branchId ?? req.body?.branchId ?? req.headers['x-branch-id'];
  if (typeof raw !== 'string') return 'main';
  return normalizeSalonBranchId(raw);
}

const PRIMARY_SALON_BRANCH_IDS = new Set(['main', 'branch_sal_calicut', 'branch_calicut']);

const LEGACY_SALON_BRANCH_ID_ALIAS: Record<string, string> = {
  branch_calicut: 'branch_sal_calicut',
  branch_kochi: 'branch_sal_kochi',
  branch_bangalore: 'branch_sal_bangalore',
};

export function normalizeSalonBranchId(rawBranchId?: string): string {
  const trimmed = String(rawBranchId || '').trim();
  if (!trimmed || trimmed === 'undefined' || trimmed === 'null') return 'main';
  return LEGACY_SALON_BRANCH_ID_ALIAS[trimmed] || trimmed;
}

const SALON_CATALOG_BRANCH_DEFAULTS: Record<string, { branchName: string; address: string; phone: string; email: string; gstin: string }> = {
  main: {
    branchName: 'Aura Luxury Salon Calicut',
    address: 'RP Mall, Mavoor Road, Calicut, Kerala 673004',
    phone: '+91 495 276 8900',
    email: 'desk@aurasalon.in',
    gstin: '32AABCA5555F1Z1',
  },
  branch_sal_calicut: {
    branchName: 'Aura Luxury Salon Calicut',
    address: 'RP Mall, Mavoor Road, Calicut, Kerala 673004',
    phone: '+91 495 276 8900',
    email: 'calicut@aurasalon.in',
    gstin: '32AABCA5555F1Z1',
  },
  branch_sal_kochi: {
    branchName: 'Aura Luxury Spa Kochi',
    address: 'Lulu Mall Road, Edappally, Kochi, Kerala 682024',
    phone: '+91 484 255 6100',
    email: 'kochi@aurasalon.in',
    gstin: '32AABCA5555F1Z1',
  },
  branch_sal_bangalore: {
    branchName: 'Aura Studio Bangalore',
    address: '100ft Road, Koramangala, Bangalore, Karnataka 560034',
    phone: '+91 80 4123 7800',
    email: 'bangalore@aurasalon.in',
    gstin: '29AABCA5555F1Z2',
  },
};

export function isPrimarySalonBranchId(branchId?: string): boolean {
  return Boolean(branchId && PRIMARY_SALON_BRANCH_IDS.has(branchId.trim()));
}

export async function buildSalonFilter(
  tenantId: string,
  options?: { branchId?: string; extra?: Record<string, any>; searchOr?: any[]; includeDefaultFormTemplates?: boolean }
): Promise<Record<string, any>> {
  const demo = await isDemoTenantId(tenantId);
  const activeDemoId = demo ? await resolveActiveDemoTenantId() : null;
  const tenantIds = demo
    ? Array.from(
        new Set([
          tenantId,
          'tharo-demo',
          ...(activeDemoId ? [activeDemoId] : []),
          ...(options?.includeDefaultFormTemplates ? ['default'] : []),
        ])
      )
    : options?.includeDefaultFormTemplates
      ? [tenantId, 'default']
      : [tenantId];

  const filter: Record<string, any> = {
    tenantId: tenantIds.length > 1 ? { $in: tenantIds } : tenantIds[0],
    ...(options?.extra || {}),
  };

  const andConditions: any[] = [];
  const branchId = options?.branchId ? normalizeSalonBranchId(options.branchId) : undefined;
  if (branchId && branchId !== 'all') {
    if (isPrimarySalonBranchId(branchId)) {
      andConditions.push({
        $or: [
          { branchId: 'main' },
          { branchId: 'branch_sal_calicut' },
          { branchId: 'branch_calicut' },
          { branchId: { $exists: false } },
          { branchId: '' },
        ],
      });
    } else if (branchId === 'branch_sal_kochi') {
      andConditions.push({
        $or: [{ branchId: 'branch_sal_kochi' }, { branchId: 'branch_kochi' }],
      });
    } else if (branchId === 'branch_sal_bangalore') {
      andConditions.push({
        $or: [{ branchId: 'branch_sal_bangalore' }, { branchId: 'branch_bangalore' }],
      });
    } else {
      andConditions.push({ branchId });
    }
  }

  if (options?.searchOr && options.searchOr.length > 0) {
    andConditions.push({ $or: options.searchOr });
  }

  if (andConditions.length > 0) {
    filter.$and = andConditions;
  }

  return filter;
}

export function pickAllowedFields(source: Record<string, any>, allowedKeys: string[]): Record<string, any> {
  const out: Record<string, any> = {};
  if (!source || typeof source !== 'object') return out;
  for (const key of allowedKeys) {
    if (source[key] !== undefined) {
      out[key] = source[key];
    }
  }
  return out;
}

export function generateSalonCode(prefix: string): string {
  const timeSuffix = Date.now().toString().slice(-6);
  const randSuffix = Math.floor(10 + Math.random() * 89);
  return `${prefix}-${timeSuffix}${randSuffix}`;
}

export function getPublicAppBaseUrl(req?: Request): string {
  return (
    process.env.PUBLIC_APP_URL ||
    process.env.APP_URL ||
    (req && typeof req.headers?.origin === 'string' ? req.headers.origin : '') ||
    'http://localhost:3000'
  ).replace(/\/+$/, '');
}

const HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function getIstDateKey(input: Date | string | number = new Date()): string {
  const dt = input instanceof Date ? input : new Date(input);
  const safe = Number.isNaN(dt.getTime()) ? new Date() : dt;
  return getIstComponents(safe).isoDate;
}

export function getIstMonthKey(input: Date | string | number = new Date()): string {
  return getIstDateKey(input).slice(0, 7);
}

export function getIstDayBounds(input?: string | Date): { start: Date; end: Date; dateKey: string } {
  const dateKey =
    typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())
      ? input.trim()
      : getIstDateKey(input);
  const [y, m, d] = dateKey.split('-').map(Number);
  return {
    dateKey,
    start: makeIstDate(y, m - 1, d, 0, 0, 0, 0),
    end: makeIstDate(y, m - 1, d, 23, 59, 59, 999),
  };
}

export function parseHHMMToMinutes(hhmm?: string): number | null {
  if (!hhmm || typeof hhmm !== 'string') return null;
  const m = hhmm.trim().match(HHMM_RE);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function findInvertedHalfDayHoliday(holidays: any[]): { date: string; name: string; closedFrom: string; closedTo: string } | null {
  if (!Array.isArray(holidays)) return null;
  for (const h of holidays) {
    if (!h || h.isFullDay !== false) continue;
    const fromMin = parseHHMMToMinutes(h.closedFrom);
    const toMin = parseHHMMToMinutes(h.closedTo);
    if (fromMin === null || toMin === null || toMin <= fromMin) {
      return {
        date: String(h.date || '').slice(0, 10),
        name: String(h.name || 'Half-Day Closure').trim(),
        closedFrom: String(h.closedFrom || '').trim(),
        closedTo: String(h.closedTo || '').trim(),
      };
    }
  }
  return null;
}

export function normalizeHolidaysInput(holidays: any[]): ISalonHoliday[] {
  if (!Array.isArray(holidays)) return [];
  return holidays
    .filter((h: any) => h && h.date && h.name)
    .map((h: any) => {
      const date = String(h.date).slice(0, 10);
      const name = String(h.name).trim().slice(0, 80);
      if (h.isFullDay === false) {
        const fromMin = parseHHMMToMinutes(h.closedFrom);
        const toMin = parseHHMMToMinutes(h.closedTo);
        if (fromMin !== null && toMin !== null && fromMin !== toMin) {
          const fromStr = String(h.closedFrom).trim();
          const toStr = String(h.closedTo).trim();
          return {
            date,
            name,
            isFullDay: false,
            closedFrom: toMin > fromMin ? fromStr : toStr,
            closedTo: toMin > fromMin ? toStr : fromStr,
          };
        }
        return {
          date,
          name,
          isFullDay: false,
          closedFrom: typeof h.closedFrom === 'string' ? h.closedFrom.trim() : undefined,
          closedTo: typeof h.closedTo === 'string' ? h.closedTo.trim() : undefined,
        };
      }
      return { date, name, isFullDay: true };
    });
}

export function checkSalonDateClosure(params: {
  holidays?: ISalonHoliday[];
  weeklyOffDays?: number[];
  holidayWorkOverrides?: string[];
  startDt: Date;
  endDt: Date;
}): { closed: boolean; error?: string } {
  const { holidays = [], weeklyOffDays = [], holidayWorkOverrides = [], startDt, endDt } = params;
  const startIst = getIstComponents(startDt);
  const endIst = getIstComponents(endDt);
  const dateStr = startIst.isoDate;
  const isOverrideOpen = holidayWorkOverrides.includes(dateStr);
  if (isOverrideOpen) return { closed: false };

  const holidayMatch = holidays.find((h) => h.date === dateStr);
  if (holidayMatch) {
    if (holidayMatch.isFullDay === false) {
      const parsedStart = parseHHMMToMinutes(holidayMatch.closedFrom);
      const parsedEnd = parseHHMMToMinutes(holidayMatch.closedTo);
      if (parsedStart !== null && parsedEnd !== null && parsedStart !== parsedEnd) {
        const closedStart = Math.min(parsedStart, parsedEnd);
        const closedEnd = Math.max(parsedStart, parsedEnd);
        const apptStartMin = startIst.hours * 60 + startIst.minutes;
        const apptEndMin =
          endIst.isoDate === startIst.isoDate
            ? Math.max(apptStartMin + 1, endIst.hours * 60 + endIst.minutes)
            : 24 * 60;
        if (apptStartMin < closedEnd && apptEndMin > closedStart) {
          const fromLabel = parsedEnd > parsedStart ? holidayMatch.closedFrom : holidayMatch.closedTo;
          const toLabel = parsedEnd > parsedStart ? holidayMatch.closedTo : holidayMatch.closedFrom;
          return {
            closed: true,
            error: `Salon is closed ${fromLabel}–${toLabel} on ${dateStr} (${holidayMatch.name}).`,
          };
        }
      }
      return { closed: false };
    }
    return {
      closed: true,
      error: `${dateStr} is marked closed (${holidayMatch.name}).`,
    };
  }

  if (weeklyOffDays.includes(startIst.dayOfWeek)) {
    return {
      closed: true,
      error: `${dateStr} falls on a configured weekly off day.`,
    };
  }

  return { closed: false };
}

export async function getOrCreateSalonSettings(tenantId: string, branchId: string = 'main') {
  const effectiveBranch = branchId === 'all' || !branchId ? 'main' : normalizeSalonBranchId(branchId);
  const isDemo = await isDemoTenantId(tenantId);
  const branchLookup =
    isDemo && isPrimarySalonBranchId(effectiveBranch)
      ? { $in: Array.from(new Set([effectiveBranch, 'branch_sal_calicut', 'main'])) }
      : effectiveBranch;
  let settings = await SalonSettings.findOne({ tenantId, branchId: branchLookup });
  if (!settings) {
    const { mongoTenantId, tenantName } = await resolveMongoTenantId(tenantId);
    const tenantDoc: any = mongoTenantId
      ? await Tenant.findById(mongoTenantId).select('name settings.holidays settings.weeklyOffDays').lean()
      : null;
    const catalogDefault = isDemo ? SALON_CATALOG_BRANCH_DEFAULTS[effectiveBranch] : undefined;
    const resolvedName = (tenantDoc as any)?.name || tenantName || 'Salon Studio';
    settings = await SalonSettings.create({
      tenantId,
      branchId: effectiveBranch,
      branchName:
        catalogDefault?.branchName ||
        (effectiveBranch === 'main' ? resolvedName : `${resolvedName} (${effectiveBranch})`),
      gstin: catalogDefault?.gstin || '',
      address: catalogDefault?.address || '',
      phone: catalogDefault?.phone || '',
      email: catalogDefault?.email || '',
      holidays: normalizeHolidaysInput(tenantDoc?.settings?.holidays || []),
      weeklyOffDays: Array.isArray(tenantDoc?.settings?.weeklyOffDays) ? tenantDoc.settings.weeklyOffDays : [],
      holidayWorkOverrides: [],
      coupons: isDemo
        ? [
            { code: 'WELCOME10', type: 'percentage', value: 10, minSubtotal: 0, active: true },
            { code: 'THARO500', type: 'fixed', value: 500, minSubtotal: 1500, active: true },
            { code: 'VIP20', type: 'percentage', value: 20, minSubtotal: 1000, active: true },
          ]
        : [],
    });
  }
  return settings;
}

export async function dispatchSalonWhatsApp(params: {
  tenantId: string;
  clientName: string;
  clientPhone: string;
  text: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'document' | 'audio' | 'sticker';
  fileName?: string;
  mediaBuffer?: Buffer;
  mimeType?: string;
  templateName?: string;
  templateLanguage?: string;
  templateParams?: string[];
  menuContext?: {
    appointmentId?: string;
    workflowKey?: string;
    vertical?: string;
    options?: Array<{ index: number; label: string; actionId: string; payload?: Record<string, any> }>;
  };
  sourceTag?: string;
}): Promise<{
  dispatched: boolean;
  cleanPhone: string;
  customerId?: string;
  messageId?: string;
  wamid?: string;
  isFreeForm?: boolean;
  mode: 'whatsapp_api' | 'crm_queue';
}> {
  const cleanPhone = normalizeIndianPhone(params.clientPhone);
  const { mongoTenantId } = await resolveMongoTenantId(params.tenantId);

  if (!cleanPhone || !mongoTenantId || !mongoose.Types.ObjectId.isValid(mongoTenantId)) {
    return { dispatched: false, cleanPhone, mode: 'crm_queue' };
  }

  let customer = await Customer.findOne({ tenantId: mongoTenantId, phone: cleanPhone });
  if (!customer) {
    customer = await Customer.create({
      tenantId: mongoTenantId,
      phone: cleanPhone,
      name: params.clientName || 'Salon Guest',
      chatStatus: 'open',
      leadStage: 'salon_client',
      tags: ['Salon Client', ...(params.sourceTag ? [params.sourceTag] : [])],
      lastInteraction: new Date(),
      slaBreached: false,
      optOut: false,
      customFields: new Map([['vertical', 'salon']]),
    });
  }

  let sentViaApi = false;
  let isFreeForm: boolean | undefined;
  let messageId: string | undefined;
  let wamid: string | undefined;

  try {
    const apiRes: any = await sendWhatsAppSmartMessage({
      tenantId: mongoTenantId,
      customerId: customer._id.toString(),
      customText: params.text,
      ...(params.mediaUrl ? { mediaUrl: params.mediaUrl } : {}),
      ...(params.mediaType ? { mediaType: params.mediaType } : {}),
      ...(params.fileName ? { fileName: params.fileName } : {}),
      ...(params.mediaBuffer ? { mediaBuffer: params.mediaBuffer } : {}),
      ...(params.mimeType ? { mimeType: params.mimeType } : {}),
      ...(params.templateName
        ? {
            templateName: params.templateName,
            templateLanguage: params.templateLanguage,
            templateParams: params.templateParams
          }
        : {}),
      ...(params.menuContext ? { menuContext: params.menuContext } : {}),
      senderRole: 'agent',
    });
    if (apiRes && !apiRes.error) {
      sentViaApi = true;
      isFreeForm = apiRes.isFreeForm;
      messageId = apiRes.messageId || apiRes._id?.toString();
      wamid = apiRes.wamid;
    }
  } catch (err: any) {
    console.warn('[SalonHelpers] WhatsApp smart dispatch notice (falling back to CRM thread):', err.message);
  }

  if (!sentViaApi) {
    const logged = await Message.create({
      tenantId: mongoTenantId,
      customerId: customer._id,
      senderType: 'agent',
      direction: 'outbound',
      isInternalNote: false,
      messageType: 'text',
      status: 'sent',
      content: params.text,
    });
    messageId = logged._id.toString();
    customer.lastInteraction = new Date();
    customer.chatStatus = 'open';
    await customer.save();

    try {
      await broadcastRealtimeEvent(mongoTenantId, 'message:new', {
        customerId: customer._id.toString(),
        message: logged,
      });
    } catch {
      // Non-blocking pusher notification
    }
  }

  return {
    dispatched: true,
    cleanPhone,
    customerId: customer._id.toString(),
    messageId,
    wamid,
    isFreeForm,
    mode: sentViaApi ? 'whatsapp_api' : 'crm_queue',
  };
}
