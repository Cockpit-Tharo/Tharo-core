import { Request } from 'express';
import mongoose from 'mongoose';
import Tenant from '../tenant/Tenant';
import Customer from '../messaging/Customer';
import Message from '../messaging/Message';
import { sendWhatsAppSmartMessage } from '../messaging/smartInterceptor';
import { broadcastRealtimeEvent } from '../events/pusherService';
import SalonSettings from '../../models/salon/SalonSettings';

const demoTenantIdCache = new Set<string>(['tharo-demo']);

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

export async function isDemoTenantId(tenantId: string): Promise<boolean> {
  if (!tenantId) return false;
  if (demoTenantIdCache.has(tenantId)) return true;
  if (/^[0-9a-fA-F]{24}$/.test(tenantId)) {
    const t = await Tenant.findById(tenantId).select('slug').lean();
    if ((t as any)?.slug === 'tharo-demo') {
      demoTenantIdCache.add(tenantId);
      return true;
    }
  }
  return false;
}

export async function getTenantQueryValue(tenantId: string): Promise<string | { $in: string[] }> {
  const demo = await isDemoTenantId(tenantId);
  return demo ? { $in: Array.from(new Set([tenantId, 'tharo-demo'])) } : tenantId;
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
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'undefined' || trimmed === 'null') return 'main';
  return trimmed;
}

export async function buildSalonFilter(
  tenantId: string,
  options?: { branchId?: string; extra?: Record<string, any>; searchOr?: any[]; includeDefaultFormTemplates?: boolean }
): Promise<Record<string, any>> {
  const demo = await isDemoTenantId(tenantId);
  const tenantIds = demo
    ? Array.from(new Set([tenantId, 'tharo-demo', ...(options?.includeDefaultFormTemplates ? ['default'] : [])]))
    : options?.includeDefaultFormTemplates
      ? [tenantId, 'default']
      : [tenantId];

  const filter: Record<string, any> = {
    tenantId: tenantIds.length > 1 ? { $in: tenantIds } : tenantIds[0],
    ...(options?.extra || {}),
  };

  const andConditions: any[] = [];
  const branchId = options?.branchId;
  if (branchId && branchId !== 'all') {
    if (branchId === 'main') {
      andConditions.push({
        $or: [{ branchId: 'main' }, { branchId: { $exists: false } }, { branchId: '' }],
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

export function getPublicAppBaseUrl(req: Request): string {
  return (
    process.env.PUBLIC_APP_URL ||
    process.env.APP_URL ||
    (typeof req.headers.origin === 'string' ? req.headers.origin : '') ||
    'http://localhost:3000'
  ).replace(/\/+$/, '');
}

export async function getOrCreateSalonSettings(tenantId: string, branchId: string = 'main') {
  const effectiveBranch = branchId === 'all' || !branchId ? 'main' : branchId;
  let settings = await SalonSettings.findOne({ tenantId, branchId: effectiveBranch });
  if (!settings) {
    const { tenantName } = await resolveMongoTenantId(tenantId);
    settings = await SalonSettings.create({
      tenantId,
      branchId: effectiveBranch,
      branchName: effectiveBranch === 'main' ? tenantName : `${tenantName} (${effectiveBranch})`,
      gstin: '',
      address: '',
      holidays: [],
      weeklyOffDays: [],
      holidayWorkOverrides: [],
      coupons: [
        { code: 'WELCOME10', type: 'percentage', value: 10, minSubtotal: 0, active: true },
        { code: 'THARO500', type: 'fixed', value: 500, minSubtotal: 1500, active: true },
        { code: 'VIP20', type: 'percentage', value: 20, minSubtotal: 1000, active: true },
      ],
    });
  }
  return settings;
}

export async function dispatchSalonWhatsApp(params: {
  tenantId: string;
  clientName: string;
  clientPhone: string;
  text: string;
  templateName?: string;
  templateLanguage?: string;
  templateParams?: string[];
  sourceTag?: string;
}): Promise<{
  dispatched: boolean;
  cleanPhone: string;
  customerId?: string;
  messageId?: string;
  wamid?: string;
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
  let messageId: string | undefined;
  let wamid: string | undefined;

  try {
    const apiRes: any = await sendWhatsAppSmartMessage({
      tenantId: mongoTenantId,
      customerId: customer._id.toString(),
      customText: params.text,
      ...(params.templateName
        ? {
            templateName: params.templateName,
            templateLanguage: params.templateLanguage,
            templateParams: params.templateParams
          }
        : {}),
      senderRole: 'agent',
    });
    if (apiRes && !apiRes.error) {
      sentViaApi = true;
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
    mode: sentViaApi ? 'whatsapp_api' : 'crm_queue',
  };
}
