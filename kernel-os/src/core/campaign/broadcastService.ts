import mongoose from 'mongoose';
import BroadcastCampaign, { IBroadcastCampaign } from './BroadcastCampaign';
import BroadcastGroup, { IBroadcastGroup, IDynamicRuleCondition } from './BroadcastGroup';
import Customer from '../messaging/Customer';
import Message from '../messaging/Message';
import MetaTemplate, { TemplateCategory } from '../templates/MetaTemplate';
import ScheduledMessage from '../queue/ScheduledMessage';
import Tenant from '../tenant/Tenant';
import { assertWorkspaceBillingActive } from '../billing/subscriptionGuard';
import User from '../auth/User';
import WalletTransaction from '../wallet/WalletTransaction';
import {
  enqueueBroadcastJobsBulk,
  isBullMqActive,
  removeBullMqJobsByScheduledIds,
} from '../queue/bullmqQueues';
import { resolveTierLimit } from '../resilience/circuitBreaker';
import {
  buildVisibilityFilterForUser,
  canUserViewCustomer,
  isAdminRole,
  resolvePodUserIds,
} from '../messaging/leadRoutingService';
import { assertSafeOutboundUrlSyntax } from '../security/safeHttpClient';
import DentalAppointment from '../../models/dental/DentalAppointment';
import DentalInvoice from '../../models/dental/DentalInvoice';
import SalonClient from '../../models/salon/SalonClient';
import SalonAppointment from '../../models/salon/SalonAppointment';
import RealEstateLead from '../../models/real_estate/RealEstateLead';

export const TEMPLATE_CATEGORY_RATES_INR: Record<TemplateCategory, number> = {
  MARKETING: 0.85,
  UTILITY: 0.40,
  AUTHENTICATION: 0.15,
};
const BATCH_HYDRATE_SIZE = 500;  // ScheduledMessage records created per batch

export function getTemplateCategoryRateInr(category?: string): number {
  const normalized = String(category || 'MARKETING').trim().toUpperCase();
  if (normalized === 'UTILITY') return TEMPLATE_CATEGORY_RATES_INR.UTILITY;
  if (normalized === 'AUTHENTICATION') return TEMPLATE_CATEGORY_RATES_INR.AUTHENTICATION;
  return TEMPLATE_CATEGORY_RATES_INR.MARKETING;
}

export async function resolveCampaignTemplateCategory(
  tenantId: string,
  templateName?: string,
  templateLanguage?: string,
  explicitCategory?: string
): Promise<TemplateCategory> {
  if (explicitCategory) {
    const upper = String(explicitCategory).trim().toUpperCase();
    if (upper === 'MARKETING' || upper === 'UTILITY' || upper === 'AUTHENTICATION') {
      return upper;
    }
  }
  if (templateName && mongoose.Types.ObjectId.isValid(tenantId)) {
    const tId = new mongoose.Types.ObjectId(tenantId);
    const exact = templateLanguage
      ? await MetaTemplate.findOne({ tenantId: tId, name: templateName, language: templateLanguage })
          .select('category')
          .lean()
      : null;
    const doc =
      exact ||
      (await MetaTemplate.findOne({ tenantId: tId, name: templateName }).select('category').lean());
    if (doc?.category) {
      const upper = String(doc.category).trim().toUpperCase();
      if (upper === 'MARKETING' || upper === 'UTILITY' || upper === 'AUTHENTICATION') {
        return upper;
      }
    }
  }
  return 'MARKETING';
}

export async function estimateCampaignCost(
  tenantId: string,
  recipientCount: number,
  options?: { templateName?: string; templateLanguage?: string; templateCategory?: string }
): Promise<{ templateCategory: TemplateCategory; unitRateINR: number; estimatedCostINR: number }> {
  const templateCategory = await resolveCampaignTemplateCategory(
    tenantId,
    options?.templateName,
    options?.templateLanguage,
    options?.templateCategory
  );
  const unitRateINR = getTemplateCategoryRateInr(templateCategory);
  const estimatedCostINR = Number((Math.max(0, recipientCount) * unitRateINR).toFixed(2));
  return { templateCategory, unitRateINR, estimatedCostINR };
}

export type CampaignVertical = 'dental' | 'salon' | 'developer_os' | 'broker_os';

export interface ICsvRecipient {
  phone: string;
  name?: string;
  extraFields?: Record<string, string>;
  [key: string]: any;
}

export interface ICreateCampaignOptions {
  tenantId: string;
  vertical?: CampaignVertical;
  createdBy: string;
  creatorRole?: string;
  name: string;
  description?: string;
  templateName: string;
  templateLanguage?: string;
  templateCategory?: TemplateCategory | string;
  templateParams?: string[];
  channelPhoneNumberId?: string;
  senderMode?: 'single_channel' | 'assigned_agent_channel' | 'contact_last_channel';
  mediaHeaderUrl?: string;
  broadcastGroupId?: string;
  domainContext?: {
    industry?: string;
    filters?: Record<string, any>;
  };
  pacing?: {
    ratePerSecond?: number;
    quietHoursEnabled?: boolean;
  };
  segmentFilters: IBroadcastCampaign['segmentFilters'];
  csvRecipients?: ICsvRecipient[];
  scheduledAt: Date;
  timezone?: string;
  channelMode?: 'whatsapp' | 'ai_voice_broadcast';
  voiceScript?: string;
  frequencyCapHours?: number;
  csvVariableMap?: Record<string, string>;
  abTest?: {
    enabled: boolean;
    splitPercent: number;
    variantBTemplateName?: string;
    variantBTemplateParams?: string[];
    metric?: 'read_rate' | 'reply_rate' | 'click_rate';
  };
  retargetFromCampaignId?: string;
  retargetSegment?: string;
}

export function normalizeCampaignVertical(raw: unknown): CampaignVertical | undefined {
  if (typeof raw !== 'string') return undefined;
  const v = raw.trim().toLowerCase();
  if (v === 'dental' || v === 'salon' || v === 'developer_os' || v === 'broker_os') {
    return v;
  }
  if (v === 'real_estate' || v === 'developer') return 'developer_os';
  if (v === 'broker') return 'broker_os';
  return undefined;
}

function normalizeBroadcastPhone(raw: string): string {
  const cleaned = String(raw || '').trim().replace(/[^0-9+]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) {
    const digits = cleaned.slice(1).replace(/[^0-9]/g, '');
    if (digits.length < 8 || digits.length > 15) return '';
    return `+${digits}`;
  }
  const digits = cleaned.replace(/[^0-9]/g, '');
  if (digits.length < 8 || digits.length > 15) return '';
  return digits.length === 10 ? `+91${digits}` : `+${digits}`;
}

const RESERVED_CSV_KEYS = new Set(['phone', 'name', 'extraFields', '__proto__', 'constructor', 'prototype']);

function sanitizeCsvFieldKey(rawKey: string): string {
  const key = String(rawKey || '').trim();
  if (!key || RESERVED_CSV_KEYS.has(key)) return '';
  if (key.startsWith('$') || key.includes('.')) return '';
  return key;
}

function extractCsvExtraFields(row: ICsvRecipient): Record<string, string> {
  const extra: Record<string, string> = {};
  if (row && typeof row.extraFields === 'object' && row.extraFields !== null) {
    for (const [rawKey, rawVal] of Object.entries(row.extraFields)) {
      const key = sanitizeCsvFieldKey(rawKey);
      if (!key || rawVal === undefined || rawVal === null) continue;
      const strVal = String(rawVal).trim();
      if (strVal !== '') {
        extra[key] = strVal;
      }
    }
  }
  if (row && typeof row === 'object') {
    for (const [rawKey, rawVal] of Object.entries(row)) {
      const key = sanitizeCsvFieldKey(rawKey);
      if (!key || rawVal === undefined || rawVal === null) continue;
      if (typeof rawVal === 'object') continue;
      const strVal = String(rawVal).trim();
      if (strVal !== '' && !(key in extra)) {
        extra[key] = strVal;
      }
    }
  }
  return extra;
}

function dedupeCsvRecipients(
  csvRecipients: ICsvRecipient[]
): Array<{ phone: string; name: string; extraFields: Record<string, string> }> {
  const byPhone = new Map<string, { name: string; extraFields: Record<string, string> }>();
  for (const row of csvRecipients) {
    if (!row || !row.phone) continue;
    const phone = normalizeBroadcastPhone(row.phone);
    if (!phone) continue;
    const trimmedName = (row.name || '').trim();
    const rowExtra = extractCsvExtraFields(row);
    const existing = byPhone.get(phone);
    if (!existing) {
      byPhone.set(phone, { name: trimmedName, extraFields: { ...rowExtra } });
    } else {
      if (!existing.name && trimmedName) {
        existing.name = trimmedName;
      }
      for (const [k, v] of Object.entries(rowExtra)) {
        if (!existing.extraFields[k] && v) {
          existing.extraFields[k] = v;
        }
      }
    }
  }
  return Array.from(byPhone.entries()).map(([phone, entry]) => ({
    phone,
    name: entry.name || phone,
    extraFields: entry.extraFields,
  }));
}

function buildCampaignFilter(campaignId: string, tenantId?: string): Record<string, any> {
  if (!mongoose.Types.ObjectId.isValid(campaignId)) {
    throw new Error('Campaign not found.');
  }
  const filter: Record<string, any> = { _id: campaignId };
  if (tenantId) {
    filter.tenantId = tenantId;
  }
  return filter;
}

/**
 * Preview audience count for explicit CSV recipients (read-only: normalizes phones & respects opt-out).
 */
export async function previewCsvAudience(
  tenantId: string,
  csvRecipients: ICsvRecipient[],
  _filters: Pick<IBroadcastCampaign['segmentFilters'], 'excludeOptedOut'>,
  caller?: BroadcastGroupCaller
): Promise<{ recipients: Array<{ phone: string; name: string }>; optOutCount: number }> {
  const deduped = dedupeCsvRecipients(csvRecipients);
  if (deduped.length === 0) {
    return { recipients: [], optOutCount: 0 };
  }

  const tenantObjId = new mongoose.Types.ObjectId(tenantId);
  const candidatePhones = Array.from(
    new Set(deduped.flatMap(r => [r.phone, r.phone.replace(/^\+/, '')]))
  );
  const existingDocs = await Customer.find({
    tenantId: tenantObjId,
    phone: { $in: candidatePhones },
    isDeleted: { $ne: true }
  })
    .select('phone optOut assignedTo collaborators lastChannelPhoneNumberId')
    .lean();

  let scopeUser: any = null;
  let scopeTenant: any = null;
  let podUserIds: mongoose.Types.ObjectId[] = [];
  const checkAgentScope = Boolean(caller?.userId && !isAdminRole(caller?.role));
  if (checkAgentScope) {
    [scopeUser, scopeTenant] = await Promise.all([
      User.findById(caller!.userId).select('_id role assignedChannelId chatVisibilityOverride tenantId').lean(),
      Tenant.findById(tenantId).select('channels settings').lean(),
    ]);
    if (scopeUser && !isAdminRole(scopeUser.role)) {
      podUserIds = await resolvePodUserIds(scopeUser as any, tenantId);
    }
  }

  const optedOutPhones = new Set<string>();
  const hiddenPhones = new Set<string>();
  for (const d of existingDocs) {
    if (d.phone) {
      const norm = normalizeBroadcastPhone(d.phone);
      if (!norm) continue;
      if (d.optOut) {
        optedOutPhones.add(norm);
      } else if (
        checkAgentScope &&
        scopeUser &&
        !isAdminRole(scopeUser.role) &&
        !canUserViewCustomer({ user: scopeUser, tenant: scopeTenant, customer: d as any, podUserIds })
      ) {
        hiddenPhones.add(norm);
      }
    }
  }

  const eligible: Array<{ phone: string; name: string }> = [];
  let optOutCount = 0;
  for (const r of deduped) {
    if (optedOutPhones.has(r.phone)) {
      optOutCount++;
      continue;
    }
    if (hiddenPhones.has(r.phone)) {
      continue;
    }
    eligible.push(r);
  }

  return { recipients: eligible, optOutCount };
}

/**
 * Resolve & upsert Customer docs for CSV broadcast recipients so ScheduledMessage jobs genuinely dispatch.
 */
async function resolveAndUpsertCsvAudience(
  tenantId: string,
  csvRecipients: ICsvRecipient[],
  _filters: Pick<IBroadcastCampaign['segmentFilters'], 'excludeOptedOut'>,
  vertical?: CampaignVertical,
  caller?: BroadcastGroupCaller
): Promise<{
  audience: {
    customerId: string;
    phone: string;
    name: string;
    assignedTo?: string;
    lastChannelPhoneNumberId?: string;
    customFields?: Record<string, any>;
  }[];
  optOutCount: number;
}> {
  const deduped = dedupeCsvRecipients(csvRecipients);
  if (deduped.length === 0) {
    return { audience: [], optOutCount: 0 };
  }

  const tenantObjId = new mongoose.Types.ObjectId(tenantId);
  const candidatePhones = Array.from(
    new Set(deduped.flatMap(r => [r.phone, r.phone.replace(/^\+/, '')]))
  );

  let scopeUser: any = null;
  let scopeTenant: any = null;
  let podUserIds: mongoose.Types.ObjectId[] = [];
  const checkAgentScope = Boolean(caller?.userId && !isAdminRole(caller?.role));
  if (checkAgentScope) {
    [scopeUser, scopeTenant] = await Promise.all([
      User.findById(caller!.userId).select('_id role assignedChannelId chatVisibilityOverride tenantId').lean(),
      Tenant.findById(tenantId).select('channels settings').lean(),
    ]);
    if (scopeUser && !isAdminRole(scopeUser.role)) {
      podUserIds = await resolvePodUserIds(scopeUser as any, tenantId);
    }
  }
  const callerAssignedObjectId =
    checkAgentScope && caller?.userId && mongoose.Types.ObjectId.isValid(caller.userId)
      ? new mongoose.Types.ObjectId(caller.userId)
      : undefined;

  const existingDocs = await Customer.find({
    tenantId: tenantObjId,
    phone: { $in: candidatePhones }
  });

  const existingByNormPhone = new Map<string, any>();
  for (const doc of existingDocs) {
    if (!doc.phone) continue;
    const norm = normalizeBroadcastPhone(doc.phone);
    if (norm && !existingByNormPhone.has(norm)) {
      existingByNormPhone.set(norm, doc);
    }
  }

  const audience: {
    customerId: string;
    phone: string;
    name: string;
    assignedTo?: string;
    lastChannelPhoneNumberId?: string;
    customFields?: Record<string, any>;
  }[] = [];
  let optOutCount = 0;

  const BULK_CHUNK_SIZE = 500;
  const updateOps: any[] = [];
  const newRows: Array<{ phone: string; name: string; extraFields?: Record<string, any> }> = [];

  for (const row of deduped) {
    const existing = existingByNormPhone.get(row.phone);
    if (existing) {
      if (existing.optOut && !existing.isDeleted) {
        optOutCount++;
        continue;
      }
      if (
        !existing.isDeleted &&
        checkAgentScope &&
        scopeUser &&
        !isAdminRole(scopeUser.role) &&
        !canUserViewCustomer({ user: scopeUser, tenant: scopeTenant, customer: existing as any, podUserIds })
      ) {
        continue;
      }

      const $set: Record<string, any> = {};
      const $unset: Record<string, any> = {};
      if (existing.isDeleted) {
        $set.isDeleted = false;
        $unset.deletedAt = 1;
        if (row.name && row.name !== row.phone) {
          $set.name = row.name;
        }
        if (vertical) {
          $set['customFields.vertical'] = vertical;
        }
      } else if (vertical && (!existing.customFields || !existing.customFields.get?.('vertical'))) {
        $set['customFields.vertical'] = vertical;
      }

      const existingCf = normalizeCustomFields(existing.customFields);
      if (row.extraFields && Object.keys(row.extraFields).length > 0) {
        for (const [k, v] of Object.entries(row.extraFields)) {
          const cfKey = String(k || '').trim();
          if (!cfKey || cfKey.includes('.') || cfKey.startsWith('$')) continue;
          if (existingCf[cfKey] !== v) {
            $set[`customFields.${cfKey}`] = v;
          }
        }
      }

      if (Object.keys($set).length > 0 || Object.keys($unset).length > 0) {
        updateOps.push({
          updateOne: {
            filter: { _id: existing._id, tenantId: tenantObjId },
            update: {
              ...(Object.keys($set).length > 0 ? { $set } : {}),
              ...(Object.keys($unset).length > 0 ? { $unset } : {}),
            },
          },
        });
      }

      if (vertical && !existingCf.vertical) existingCf.vertical = vertical;
      const mergedCustomFields = {
        ...existingCf,
        ...(row.extraFields || {}),
      };

      audience.push({
        customerId: existing._id.toString(),
        phone: existing.phone,
        name: (row.name && row.name !== row.phone ? row.name : existing.name) || 'Customer',
        assignedTo: existing.assignedTo ? existing.assignedTo.toString() : undefined,
        lastChannelPhoneNumberId: existing.lastChannelPhoneNumberId || undefined,
        customFields: mergedCustomFields,
      });
    } else {
      newRows.push(row);
    }
  }

  // Execute existing-customer updates in chunked bulkWrite batches of 500
  for (let i = 0; i < updateOps.length; i += BULK_CHUNK_SIZE) {
    await Customer.bulkWrite(updateOps.slice(i, i + BULK_CHUNK_SIZE), { ordered: false });
  }

  // Execute new-customer inserts in chunked bulkWrite batches of 500
  const now = new Date();
  for (let i = 0; i < newRows.length; i += BULK_CHUNK_SIZE) {
    const chunk = newRows.slice(i, i + BULK_CHUNK_SIZE);
    const chunkByPhone = new Map(chunk.map((r) => [r.phone, r]));
    const ops: any[] = chunk.map((row) => {
      const insertCustomFields: Record<string, any> = {};
      if (vertical) insertCustomFields.vertical = vertical;
      if (row.extraFields) {
        for (const [k, v] of Object.entries(row.extraFields)) {
          const cfKey = String(k || '').trim();
          if (cfKey && !cfKey.includes('.') && !cfKey.startsWith('$')) {
            insertCustomFields[cfKey] = v;
          }
        }
      }
      return {
        updateOne: {
          filter: { tenantId: tenantObjId, phone: row.phone },
          update: {
            $setOnInsert: {
              tenantId: tenantObjId,
              phone: row.phone,
              name: row.name || row.phone,
              tags: ['broadcast_csv'],
              chatStatus: 'open',
              leadStage: 'new_lead',
              lastInteraction: now,
              ...(callerAssignedObjectId ? { assignedTo: callerAssignedObjectId } : {}),
              ...(Object.keys(insertCustomFields).length > 0 ? { customFields: insertCustomFields } : {}),
            },
          },
          upsert: true,
        },
      };
    });
    await Customer.bulkWrite(ops, { ordered: false });

    const insertedDocs = await Customer.find({
      tenantId: tenantObjId,
      phone: { $in: chunk.map((r) => r.phone) },
    })
      .select('_id phone name assignedTo lastChannelPhoneNumberId customFields')
      .lean();
    for (const doc of insertedDocs) {
      const docPhone = String(doc.phone || '');
      const srcRow = docPhone ? chunkByPhone.get(docPhone) : undefined;
      audience.push({
        customerId: doc._id.toString(),
        phone: docPhone,
        name: doc.name || 'Customer',
        assignedTo: doc.assignedTo ? doc.assignedTo.toString() : undefined,
        lastChannelPhoneNumberId: doc.lastChannelPhoneNumberId || undefined,
        customFields: {
          ...normalizeCustomFields((doc as any).customFields),
          ...(srcRow?.extraFields || {}),
        },
      });
    }
  }

  return { audience, optOutCount };
}

function escapeSegmentRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const STANDARD_TOP_LEVEL_CUSTOMER_FIELDS = new Set([
  'tags',
  'chatStatus',
  'leadStage',
  'sourceChannel',
  'channelLabel',
  'assignedTo',
  'optOut',
  'slaBreached',
  'chatQueue',
  'name',
  'phone',
  'email',
  'lastInteraction',
  'createdAt',
  'updatedAt',
]);

function coerceComparableValue(val: any): number | Date | string | null {
  if (val === undefined || val === null) return null;
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val;
  }
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  const trimmed = String(val).trim();
  if (!trimmed) return null;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    if (Number.isFinite(num)) return num;
  }
  if (/[-/:T]/.test(trimmed)) {
    const parsedMs = Date.parse(trimmed);
    if (!Number.isNaN(parsedMs)) {
      return new Date(parsedMs);
    }
  }
  return trimmed;
}

function parseBooleanLike(val: any): boolean | null {
  if (typeof val === 'boolean') return val;
  const norm = String(val ?? '').trim().toLowerCase();
  if (norm === 'true' || norm === '1' || norm === 'yes') return true;
  if (norm === 'false' || norm === '0' || norm === 'no') return false;
  return null;
}

function buildDynamicConditionClause(
  cond: IDynamicRuleCondition | { field: string; operator: string; value?: any }
): Record<string, any> | null {
  const field = String(cond?.field || '').trim();
  const op = String(cond?.operator || 'equals').trim().toLowerCase();
  const val = cond?.value;
  if (!field) return null;

  // Canonical field: optInStatus -> maps to boolean Customer.optOut
  if (field === 'optInStatus') {
    if (op === 'exists') {
      const wantExists = val !== false && val !== 'false' && val !== 0 && val !== '0';
      return wantExists ? { optOut: { $exists: true } } : { optOut: { $exists: false } };
    }
    const classifyOptInToken = (raw: any): 'in' | 'out' | null => {
      const norm = String(raw ?? '').trim().toLowerCase();
      if (['opted_in', 'opted-in', 'active', 'true', 'yes', 'subscribed'].includes(norm)) return 'in';
      if (['opted_out', 'opted-out', 'false', 'no', 'unsubscribed', 'stopped'].includes(norm)) return 'out';
      return null;
    };
    if (op === 'in') {
      const rawList = Array.isArray(val)
        ? val
        : String(val ?? '').split(',').map((s) => s.trim()).filter(Boolean);
      const kinds = new Set(rawList.map(classifyOptInToken).filter(Boolean));
      if (kinds.size === 0) return { _id: { $in: [] } };
      if (kinds.has('in') && kinds.has('out')) return {};
      return kinds.has('in') ? { optOut: { $ne: true } } : { optOut: true };
    }
    const kind = classifyOptInToken(val);
    if (!kind) return null;
    if (op === 'not_equals') {
      return kind === 'in' ? { optOut: true } : { optOut: { $ne: true } };
    }
    // equals / contains
    return kind === 'in' ? { optOut: { $ne: true } } : { optOut: true };
  }

  // Canonical field: lastInteractionDays -> numeric N days ago against Customer.lastInteraction
  if (field === 'lastInteractionDays') {
    if (op === 'exists') {
      const wantExists = val !== false && val !== 'false' && val !== 0 && val !== '0';
      return wantExists
        ? { lastInteraction: { $exists: true, $ne: null } }
        : { $or: [{ lastInteraction: { $exists: false } }, { lastInteraction: null }] };
    }
    if (val === undefined || val === null || String(val).trim() === '') return null;
    const days = Number(val);
    if (!Number.isFinite(days) || days < 0) return null;

    const threshold = new Date(Date.now() - days * 86400000);
    if (op === 'gt') {
      // > N days ago means lastInteraction is OLDER than threshold
      return { lastInteraction: { $lt: threshold } };
    }
    if (op === 'lt') {
      // < N days ago means lastInteraction is MORE RECENT than threshold
      return { lastInteraction: { $gt: threshold } };
    }
    // Calendar day window for equals / not_equals
    const dayStart = new Date(threshold);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart.getTime() + 86400000);
    if (op === 'not_equals') {
      return {
        $or: [
          { lastInteraction: { $lt: dayStart } },
          { lastInteraction: { $gte: dayEnd } },
          { lastInteraction: { $exists: false } },
          { lastInteraction: null },
        ],
      };
    }
    return { lastInteraction: { $gte: dayStart, $lt: dayEnd } };
  }

  // Resolve target path on Customer document
  let path = '';
  if (STANDARD_TOP_LEVEL_CUSTOMER_FIELDS.has(field)) {
    path = field;
  } else if (field.startsWith('customFields.')) {
    const subKey = field.slice('customFields.'.length).trim();
    if (!/^[a-zA-Z0-9_.-]+$/.test(subKey)) return null;
    path = `customFields.${subKey}`;
  } else if (/^[a-zA-Z0-9_.-]+$/.test(field)) {
    path = `customFields.${field}`;
  } else {
    return null;
  }

  if (op === 'exists') {
    const wantExists = val !== false && val !== 'false' && val !== 0 && val !== '0';
    if (path === 'tags') {
      return wantExists
        ? { 'tags.0': { $exists: true } }
        : { $or: [{ tags: { $exists: false } }, { tags: { $size: 0 } }] };
    }
    return wantExists
      ? { [path]: { $exists: true, $nin: [null, ''] } }
      : { $or: [{ [path]: { $exists: false } }, { [path]: null }, { [path]: '' }] };
  }

  if (op === 'contains') {
    const needle = String(val ?? '').trim();
    if (!needle) return null;
    return { [path]: { $regex: escapeSegmentRegex(needle), $options: 'i' } };
  }

  if (op === 'in') {
    const rawList = Array.isArray(val)
      ? val.map((v) => (typeof v === 'string' ? v.trim() : v)).filter((v) => v !== undefined && v !== null && v !== '')
      : String(val ?? '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
    if (rawList.length === 0) return { _id: { $in: [] } };
    const coercedList = rawList.map((item) => {
      if (path === 'assignedTo' && typeof item === 'string' && mongoose.Types.ObjectId.isValid(item)) {
        return new mongoose.Types.ObjectId(item);
      }
      if (path === 'optOut' || path === 'slaBreached') {
        const b = parseBooleanLike(item);
        if (b !== null) return b;
      }
      return item;
    });
    return { [path]: { $in: coercedList } };
  }

  if (op === 'gt' || op === 'lt') {
    const coerced = coerceComparableValue(val);
    if (coerced === null) return null;
    return { [path]: op === 'gt' ? { $gt: coerced } : { $lt: coerced } };
  }

  // equals / not_equals
  if (val === undefined || val === null || (typeof val === 'string' && val.trim() === '')) return null;
  const isNotEquals = op === 'not_equals';

  if (path === 'optOut' || path === 'slaBreached') {
    const b = parseBooleanLike(val);
    if (b === null) return null;
    if (isNotEquals) {
      return b ? { [path]: { $ne: true } } : { [path]: true };
    }
    return b ? { [path]: true } : { [path]: { $ne: true } };
  }

  if (path === 'assignedTo' && typeof val === 'string' && mongoose.Types.ObjectId.isValid(val.trim())) {
    const objId = new mongoose.Types.ObjectId(val.trim());
    return isNotEquals ? { [path]: { $ne: objId } } : { [path]: objId };
  }

  if (path === 'customFields.city' && typeof val === 'string') {
    const rx = new RegExp(`^${escapeSegmentRegex(val.trim())}$`, 'i');
    return isNotEquals ? { [path]: { $not: rx } } : { [path]: rx };
  }

  if (path.startsWith('customFields.') && typeof val === 'string') {
    const trimmed = val.trim();
    if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
      const numVal = Number(trimmed);
      return isNotEquals
        ? { [path]: { $nin: [trimmed, numVal] } }
        : { [path]: { $in: [trimmed, numVal] } };
    }
    return isNotEquals ? { [path]: { $ne: trimmed } } : { [path]: trimmed };
  }

  const normalizedVal = typeof val === 'string' ? val.trim() : val;
  return isNotEquals ? { [path]: { $ne: normalizedVal } } : { [path]: normalizedVal };
}

export function buildBroadcastGroupCustomerQuery(group: Pick<IBroadcastGroup, 'type' | 'customerIds' | 'dynamicRules'>): Record<string, any> {
  if (group.type === 'static') {
    const validIds = (group.customerIds || [])
      .map((id: any) => String(id))
      .filter((id) => mongoose.Types.ObjectId.isValid(id))
      .map((id) => new mongoose.Types.ObjectId(id));
    return { _id: { $in: validIds } };
  }

  const conditions = Array.isArray(group.dynamicRules?.conditions) ? group.dynamicRules.conditions : [];
  const clauses = conditions.map(buildDynamicConditionClause).filter(Boolean) as Record<string, any>[];
  if (clauses.length === 0) return {};
  return group.dynamicRules?.match === 'any' ? { $or: clauses } : { $and: clauses };
}

function expandPhoneVariants(phones: Iterable<string>): string[] {
  const out = new Set<string>();
  for (const raw of phones) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) continue;
    out.add(trimmed);
    const norm = normalizeBroadcastPhone(trimmed);
    if (norm) {
      out.add(norm);
      out.add(norm.replace(/^\+/, ''));
    }
  }
  return Array.from(out);
}

function buildPhraseRegexes(values: string[]): RegExp[] {
  const patterns = new Set<string>();
  for (const raw of values) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) continue;
    patterns.add(escapeSegmentRegex(trimmed));
    // Also support sub-phrases split on "&" or "/" (e.g. "Hair Color & Balayage")
    if (/[&/,]/.test(trimmed)) {
      for (const part of trimmed.split(/[&/,]+/).map((s) => s.trim()).filter((s) => s.length >= 3)) {
        patterns.add(escapeSegmentRegex(part));
      }
    }
  }
  return Array.from(patterns).map((p) => new RegExp(p, 'i'));
}

async function buildDomainContextClauses(
  tenantId: string,
  domainContext?: ICreateCampaignOptions['domainContext']
): Promise<Record<string, any>[]> {
  const rawFilters = domainContext?.filters;
  if (!rawFilters || typeof rawFilters !== 'object') return [];

  const clauses: Record<string, any>[] = [];
  const tenantStr = String(tenantId);
  const handledKeys = new Set([
    'dentalRecallOverdueDays',
    'hasPendingBalance',
    'dentalTreatments',
    'salonServices',
    'membershipExpiring',
    'salonMinLtv',
    'minLtv',
    'salonMinVisits',
    'minVisits',
    'salonTier',
    'loyaltyTiers',
    'salonLastVisitBeforeDays',
    'salonLastVisitAfterDays',
    'propertyTags',
    'budgetTier',
  ]);

  // 1. Dental: Hygiene Recall Overdue Days
  const recallDaysRaw = rawFilters.dentalRecallOverdueDays;
  const recallDays =
    recallDaysRaw !== undefined && recallDaysRaw !== null && String(recallDaysRaw).trim() !== ''
      ? Number(recallDaysRaw)
      : NaN;
  if (Number.isFinite(recallDays) && recallDays > 0) {
    const cutoff = new Date(Date.now() - recallDays * 86400000);
    let overdueIds: mongoose.Types.ObjectId[] = [];
    let overduePhones: string[] = [];
    let recentVisitIds: mongoose.Types.ObjectId[] = [];
    let recentVisitPhones: string[] = [];
    let hasDentalRecords = false;

    try {
      const [completedOld, recentAppts] = await Promise.all([
        DentalAppointment.find({
          tenantId: tenantStr,
          status: 'completed',
          scheduledTime: { $lte: cutoff },
        })
          .select('customerId patientPhone')
          .lean(),
        DentalAppointment.find({
          tenantId: tenantStr,
          status: { $nin: ['cancelled', 'no_show'] },
          scheduledTime: { $gt: cutoff },
        })
          .select('customerId patientPhone')
          .lean(),
      ]);

      hasDentalRecords = completedOld.length > 0 || recentAppts.length > 0;
      const recentCustIdSet = new Set<string>();
      const recentPhoneSet = new Set<string>();
      for (const a of recentAppts) {
        if (a.customerId) recentCustIdSet.add(String(a.customerId));
        if (a.patientPhone) {
          const norm = normalizeBroadcastPhone(a.patientPhone);
          if (norm) recentPhoneSet.add(norm);
        }
      }
      recentVisitIds = Array.from(recentCustIdSet)
        .filter((id) => mongoose.Types.ObjectId.isValid(id))
        .map((id) => new mongoose.Types.ObjectId(id));
      recentVisitPhones = expandPhoneVariants(recentPhoneSet);

      const matchedIdSet = new Set<string>();
      const matchedPhoneSet = new Set<string>();
      for (const a of completedOld) {
        const cid = a.customerId ? String(a.customerId) : '';
        const normPhone = a.patientPhone ? normalizeBroadcastPhone(a.patientPhone) : '';
        if (cid && recentCustIdSet.has(cid)) continue;
        if (normPhone && recentPhoneSet.has(normPhone)) continue;
        if (cid && mongoose.Types.ObjectId.isValid(cid)) matchedIdSet.add(cid);
        if (a.patientPhone) matchedPhoneSet.add(a.patientPhone);
      }
      overdueIds = Array.from(matchedIdSet).map((id) => new mongoose.Types.ObjectId(id));
      overduePhones = expandPhoneVariants(matchedPhoneSet);
    } catch {
      // Safe fallback when vertical collection is unavailable
    }

    const recallOr: Record<string, any>[] = [
      { 'customFields.lastDentalVisit': { $lte: cutoff } },
      { lastInteraction: { $lte: cutoff } },
    ];
    if (overdueIds.length > 0) recallOr.push({ _id: { $in: overdueIds } });
    if (overduePhones.length > 0) recallOr.push({ phone: { $in: overduePhones } });

    const recallClause: Record<string, any> = { $or: recallOr };
    if (hasDentalRecords && (recentVisitIds.length > 0 || recentVisitPhones.length > 0)) {
      const exclusions: Record<string, any>[] = [recallClause];
      if (recentVisitIds.length > 0) exclusions.push({ _id: { $nin: recentVisitIds } });
      if (recentVisitPhones.length > 0) exclusions.push({ phone: { $nin: recentVisitPhones } });
      clauses.push({ $and: exclusions });
    } else {
      clauses.push(recallClause);
    }
  }

  // 2. Dental / General: Pending Ledger Balance
  if (rawFilters.hasPendingBalance === true || rawFilters.hasPendingBalance === 'true') {
    const matchedIds: mongoose.Types.ObjectId[] = [];
    const matchedPhoneRaw: string[] = [];
    try {
      const pendingInvoices = await DentalInvoice.find({
        tenantId: tenantStr,
        $or: [{ pendingDue: { $gt: 0 } }, { status: { $in: ['pending', 'partial'] } }],
      })
        .select('customerId patientPhone')
        .lean();
      for (const inv of pendingInvoices) {
        if (inv.customerId && mongoose.Types.ObjectId.isValid(String(inv.customerId))) {
          matchedIds.push(new mongoose.Types.ObjectId(String(inv.customerId)));
        }
        if (inv.patientPhone) matchedPhoneRaw.push(inv.patientPhone);
      }
    } catch {
      // Non-fatal if DentalInvoice unavailable
    }

    const matchedPhones = expandPhoneVariants(matchedPhoneRaw);
    const pendingOr: Record<string, any>[] = [
      { 'customFields.pendingBalance': { $gt: 0 } },
      { 'customFields.pendingDue': { $gt: 0 } },
      { 'customFields.hasPendingBalance': { $in: [true, 'true', 1, '1'] } },
      { tags: { $regex: /pending[_\s-]?balance|dues|unpaid|emi/i } },
    ];
    if (matchedIds.length > 0) pendingOr.push({ _id: { $in: matchedIds } });
    if (matchedPhones.length > 0) pendingOr.push({ phone: { $in: matchedPhones } });
    clauses.push({ $or: pendingOr });
  }

  // 3. Dental: Treatments
  const dentalTreatments = Array.isArray(rawFilters.dentalTreatments)
    ? rawFilters.dentalTreatments.map((t: any) => String(t || '').trim()).filter(Boolean)
    : [];
  if (dentalTreatments.length > 0) {
    const regexes = buildPhraseRegexes(dentalTreatments);
    const matchedIds: mongoose.Types.ObjectId[] = [];
    const matchedPhoneRaw: string[] = [];
    try {
      const appts = await DentalAppointment.find({
        tenantId: tenantStr,
        reasonForVisit: { $in: regexes },
      })
        .select('customerId patientPhone')
        .lean();
      for (const a of appts) {
        if (a.customerId && mongoose.Types.ObjectId.isValid(String(a.customerId))) {
          matchedIds.push(new mongoose.Types.ObjectId(String(a.customerId)));
        }
        if (a.patientPhone) matchedPhoneRaw.push(a.patientPhone);
      }
    } catch {
      // Non-fatal
    }
    const matchedPhones = expandPhoneVariants(matchedPhoneRaw);
    const treatmentOr: Record<string, any>[] = [
      { tags: { $in: regexes } },
      { 'customFields.dentalTreatments': { $in: regexes } },
      { 'customFields.treatment': { $in: regexes } },
      { 'customFields.chiefComplaint': { $in: regexes } },
      { 'customFields.lastTreatment': { $in: regexes } },
    ];
    if (matchedIds.length > 0) treatmentOr.push({ _id: { $in: matchedIds } });
    if (matchedPhones.length > 0) treatmentOr.push({ phone: { $in: matchedPhones } });
    clauses.push({ $or: treatmentOr });
  }

  // 4. Salon: Service Category
  const salonServices = Array.isArray(rawFilters.salonServices)
    ? rawFilters.salonServices.map((s: any) => String(s || '').trim()).filter(Boolean)
    : [];
  if (salonServices.length > 0) {
    const regexes = buildPhraseRegexes(salonServices);
    const matchedPhoneRaw: string[] = [];
    try {
      const [appts, clients] = await Promise.all([
        SalonAppointment.find({
          tenantId: tenantStr,
          status: { $nin: ['cancelled', 'no_show'] },
          $or: [{ serviceName: { $in: regexes } }, { serviceCategory: { $in: regexes } }],
        })
          .select('clientPhone')
          .lean(),
        SalonClient.find({
          tenantId: tenantStr,
          $or: [{ 'treatmentHistory.serviceName': { $in: regexes } }, { tags: { $in: regexes } }],
        })
          .select('phone')
          .lean(),
      ]);
      for (const a of appts) {
        if (a.clientPhone) matchedPhoneRaw.push(a.clientPhone);
      }
      for (const c of clients) {
        if (c.phone) matchedPhoneRaw.push(c.phone);
      }
    } catch {
      // Non-fatal
    }
    const matchedPhones = expandPhoneVariants(matchedPhoneRaw);
    const salonOr: Record<string, any>[] = [
      { tags: { $in: regexes } },
      { 'customFields.salonServices': { $in: regexes } },
      { 'customFields.preferredService': { $in: regexes } },
      { 'customFields.serviceCategory': { $in: regexes } },
      { 'customFields.lastService': { $in: regexes } },
    ];
    if (matchedPhones.length > 0) salonOr.push({ phone: { $in: matchedPhones } });
    clauses.push({ $or: salonOr });
  }

  // 5. Salon: VIP Membership Expiring
  if (rawFilters.membershipExpiring === true || rawFilters.membershipExpiring === 'true') {
    const now = new Date();
    const in30Days = new Date(Date.now() + 30 * 86400000);
    const matchedPhoneRaw: string[] = [];
    try {
      const expiringClients = await SalonClient.find({
        tenantId: tenantStr,
        packages: {
          $elemMatch: {
            isActive: true,
            $or: [
              { expiryDate: { $gte: now, $lte: in30Days } },
              { remainingSessions: { $lte: 1 } },
            ],
          },
        },
      })
        .select('phone')
        .lean();
      for (const c of expiringClients) {
        if (c.phone) matchedPhoneRaw.push(c.phone);
      }
    } catch {
      // Non-fatal
    }
    const matchedPhones = expandPhoneVariants(matchedPhoneRaw);
    const memberOr: Record<string, any>[] = [
      { 'customFields.membershipExpiring': { $in: [true, 'true', 1, '1'] } },
      { 'customFields.membershipExpiryDate': { $gte: now, $lte: in30Days } },
      { tags: { $regex: /membership[_\s-]?expir|vip[_\s-]?expir|renewal/i } },
    ];
    if (matchedPhones.length > 0) memberOr.push({ phone: { $in: matchedPhones } });
    clauses.push({ $or: memberOr });
  }

  // 5b. Salon: Minimum LTV / Total Spent
  const rawMinLtv = rawFilters.salonMinLtv ?? rawFilters.minLtv;
  const minLtv =
    rawMinLtv !== undefined && rawMinLtv !== null && String(rawMinLtv).trim() !== ''
      ? Number(rawMinLtv)
      : NaN;
  if (Number.isFinite(minLtv) && minLtv >= 0) {
    const matchedPhoneRaw: string[] = [];
    try {
      const highValueClients = await SalonClient.find({
        tenantId: tenantStr,
        totalSpent: { $gte: minLtv },
      })
        .select('phone')
        .lean();
      for (const c of highValueClients) {
        if (c.phone) matchedPhoneRaw.push(c.phone);
      }
    } catch {
      // Non-fatal
    }
    const matchedPhones = expandPhoneVariants(matchedPhoneRaw);
    const ltvOr: Record<string, any>[] = [
      { 'customFields.salonLtv': { $gte: minLtv } },
      { 'customFields.totalSpent': { $gte: minLtv } },
      { 'customFields.ltv': { $gte: minLtv } },
    ];
    if (matchedPhones.length > 0) ltvOr.push({ phone: { $in: matchedPhones } });
    clauses.push({ $or: ltvOr });
  }

  // 5c. Salon: Minimum Visit Count (excluding cancelled/no-show via SalonClient rollup & non-cancelled appointments)
  const rawMinVisits = rawFilters.salonMinVisits ?? rawFilters.minVisits;
  const minVisits =
    rawMinVisits !== undefined && rawMinVisits !== null && String(rawMinVisits).trim() !== ''
      ? Number(rawMinVisits)
      : NaN;
  if (Number.isFinite(minVisits) && minVisits >= 0) {
    const matchedPhoneRaw: string[] = [];
    try {
      const visitClients = await SalonClient.find({
        tenantId: tenantStr,
        totalVisits: { $gte: minVisits },
      })
        .select('phone')
        .lean();
      for (const c of visitClients) {
        if (c.phone) matchedPhoneRaw.push(c.phone);
      }
      if (minVisits > 0) {
        const apptCounts = await SalonAppointment.aggregate([
          {
            $match: {
              tenantId: tenantStr,
              status: { $nin: ['cancelled', 'no_show'] },
              clientPhone: { $exists: true, $nin: [null, ''] },
            },
          },
          { $group: { _id: '$clientPhone', count: { $sum: 1 } } },
          { $match: { count: { $gte: minVisits } } },
        ]);
        for (const row of apptCounts) {
          if (row._id) matchedPhoneRaw.push(String(row._id));
        }
      }
    } catch {
      // Non-fatal
    }
    const matchedPhones = expandPhoneVariants(matchedPhoneRaw);
    const visitOr: Record<string, any>[] = [
      { 'customFields.salonVisits': { $gte: minVisits } },
      { 'customFields.totalVisits': { $gte: minVisits } },
      { 'customFields.visitCount': { $gte: minVisits } },
    ];
    if (matchedPhones.length > 0) visitOr.push({ phone: { $in: matchedPhones } });
    clauses.push({ $or: visitOr });
  }

  // 5d. Salon: Loyalty Tier
  const rawTiers = rawFilters.salonTier ?? rawFilters.loyaltyTiers;
  const tierList = Array.isArray(rawTiers)
    ? rawTiers.map((t: any) => String(t || '').trim()).filter(Boolean)
    : typeof rawTiers === 'string' && rawTiers.trim()
      ? rawTiers.split(',').map((t) => t.trim()).filter(Boolean)
      : [];
  if (tierList.length > 0) {
    const tierRegexes = tierList.map((t) => new RegExp(`^${escapeSegmentRegex(t)}$`, 'i'));
    const matchedPhoneRaw: string[] = [];
    try {
      const tierClients = await SalonClient.find({
        tenantId: tenantStr,
        $or: [{ membershipTier: { $in: tierRegexes } }, { segment: { $in: tierRegexes } }],
      })
        .select('phone')
        .lean();
      for (const c of tierClients) {
        if (c.phone) matchedPhoneRaw.push(c.phone);
      }
    } catch {
      // Non-fatal
    }
    const matchedPhones = expandPhoneVariants(matchedPhoneRaw);
    const tierOr: Record<string, any>[] = [
      { 'customFields.loyaltyTier': { $in: tierRegexes } },
      { 'customFields.salonTier': { $in: tierRegexes } },
      { tags: { $in: tierRegexes } },
    ];
    if (matchedPhones.length > 0) tierOr.push({ phone: { $in: matchedPhones } });
    clauses.push({ $or: tierOr });
  }

  // 5e. Salon: Last Visit Before / After N Days (excluding cancelled/no-show appointments)
  const rawLastBefore = rawFilters.salonLastVisitBeforeDays;
  const rawLastAfter = rawFilters.salonLastVisitAfterDays;
  const lastBeforeDays =
    rawLastBefore !== undefined && rawLastBefore !== null && String(rawLastBefore).trim() !== ''
      ? Number(rawLastBefore)
      : NaN;
  const lastAfterDays =
    rawLastAfter !== undefined && rawLastAfter !== null && String(rawLastAfter).trim() !== ''
      ? Number(rawLastAfter)
      : NaN;
  if ((Number.isFinite(lastBeforeDays) && lastBeforeDays > 0) || (Number.isFinite(lastAfterDays) && lastAfterDays > 0)) {
    const beforeCutoff = Number.isFinite(lastBeforeDays) && lastBeforeDays > 0
      ? new Date(Date.now() - lastBeforeDays * 86400000)
      : null;
    const afterCutoff = Number.isFinite(lastAfterDays) && lastAfterDays > 0
      ? new Date(Date.now() - lastAfterDays * 86400000)
      : null;
    const dateFilter: Record<string, Date> = {};
    if (beforeCutoff) dateFilter.$lte = beforeCutoff;
    if (afterCutoff) dateFilter.$gte = afterCutoff;

    const matchedPhoneRaw: string[] = [];
    try {
      const clientQuery: Record<string, any> = {
        tenantId: tenantStr,
        lastVisit: dateFilter,
      };
      const [clientsByDate, apptLatest] = await Promise.all([
        SalonClient.find(clientQuery).select('phone').lean(),
        SalonAppointment.aggregate([
          {
            $match: {
              tenantId: tenantStr,
              status: { $nin: ['cancelled', 'no_show'] },
              clientPhone: { $exists: true, $nin: [null, ''] },
            },
          },
          { $group: { _id: '$clientPhone', lastVisit: { $max: '$startTime' } } },
          { $match: { lastVisit: dateFilter } },
        ]),
      ]);
      for (const c of clientsByDate) {
        if (c.phone) matchedPhoneRaw.push(c.phone);
      }
      for (const row of apptLatest) {
        if (row._id) matchedPhoneRaw.push(String(row._id));
      }
    } catch {
      // Non-fatal
    }
    const matchedPhones = expandPhoneVariants(matchedPhoneRaw);
    const lastVisitOr: Record<string, any>[] = [
      { 'customFields.lastVisitDate': dateFilter },
    ];
    if (matchedPhones.length > 0) lastVisitOr.push({ phone: { $in: matchedPhones } });
    clauses.push({ $or: lastVisitOr });
  }

  // 6. Real Estate / Broker OS: Property Tags
  const propertyTags = Array.isArray(rawFilters.propertyTags)
    ? rawFilters.propertyTags.map((t: any) => String(t || '').trim()).filter(Boolean)
    : [];
  if (propertyTags.length > 0) {
    const regexes = buildPhraseRegexes(propertyTags);
    const matchedIds: mongoose.Types.ObjectId[] = [];
    const matchedPhoneRaw: string[] = [];
    try {
      const leads = await RealEstateLead.find({
        tenantId: tenantStr,
        $or: [
          { preferredType: { $in: regexes } },
          { bedroomPreference: { $in: regexes } },
          { propertyTypeInterest: { $in: regexes } },
          { interestedProject: { $in: regexes } },
          { segments: { $in: regexes } },
        ],
      })
        .select('customerId phone')
        .lean();
      for (const l of leads) {
        if (l.customerId && mongoose.Types.ObjectId.isValid(String(l.customerId))) {
          matchedIds.push(new mongoose.Types.ObjectId(String(l.customerId)));
        }
        if (l.phone) matchedPhoneRaw.push(l.phone);
      }
    } catch {
      // Non-fatal
    }
    const matchedPhones = expandPhoneVariants(matchedPhoneRaw);
    const propOr: Record<string, any>[] = [
      { tags: { $in: regexes } },
      { 'customFields.propertyType': { $in: regexes } },
      { 'customFields.propertyTags': { $in: regexes } },
      { 'customFields.configuration': { $in: regexes } },
      { 'customFields.interestedProperty': { $in: regexes } },
      { 'customFields.projectInterest': { $in: regexes } },
    ];
    if (matchedIds.length > 0) propOr.push({ _id: { $in: matchedIds } });
    if (matchedPhones.length > 0) propOr.push({ phone: { $in: matchedPhones } });
    clauses.push({ $or: propOr });
  }

  // 7. Real Estate / Broker OS: Budget Tier
  const budgetTier = String(rawFilters.budgetTier || '').trim();
  if (budgetTier) {
    const budgetRx = new RegExp(escapeSegmentRegex(budgetTier), 'i');
    const matchedIds: mongoose.Types.ObjectId[] = [];
    const matchedPhoneRaw: string[] = [];
    try {
      const leadBudgetQuery: Record<string, any> = { tenantId: tenantStr };
      const normBudget = budgetTier.toLowerCase().replace(/\s+/g, '');
      if (normBudget === '1cr-3cr') {
        leadBudgetQuery.budgetMax = { $gte: 10000000 };
        leadBudgetQuery.budgetMin = { $lte: 30000000 };
      } else if (normBudget === '3cr+') {
        leadBudgetQuery.$or = [{ budgetMax: { $gte: 30000000 } }, { budgetMin: { $gte: 30000000 } }];
      } else {
        leadBudgetQuery.$or = [{ segments: budgetRx }, { notes: budgetRx }];
      }
      const leads = await RealEstateLead.find(leadBudgetQuery).select('customerId phone').lean();
      for (const l of leads) {
        if (l.customerId && mongoose.Types.ObjectId.isValid(String(l.customerId))) {
          matchedIds.push(new mongoose.Types.ObjectId(String(l.customerId)));
        }
        if (l.phone) matchedPhoneRaw.push(l.phone);
      }
    } catch {
      // Non-fatal
    }
    const matchedPhones = expandPhoneVariants(matchedPhoneRaw);
    const budgetOr: Record<string, any>[] = [
      { tags: budgetRx },
      { 'customFields.budgetTier': budgetRx },
      { 'customFields.budgetRange': budgetRx },
      { 'customFields.budget': budgetRx },
      { 'customFields.ticketBudget': budgetRx },
    ];
    if (matchedIds.length > 0) budgetOr.push({ _id: { $in: matchedIds } });
    if (matchedPhones.length > 0) budgetOr.push({ phone: { $in: matchedPhones } });
    clauses.push({ $or: budgetOr });
  }

  // 8. Generic fallback for any additional non-empty vertical filter keys
  for (const [key, val] of Object.entries(rawFilters)) {
    if (handledKeys.has(key) || !/^[a-zA-Z0-9_.-]+$/.test(key)) continue;
    if (val === undefined || val === null || val === false || val === '') continue;
    if (Array.isArray(val)) {
      const cleaned = val.map((v) => String(v || '').trim()).filter(Boolean);
      if (cleaned.length === 0) continue;
      const rxList = buildPhraseRegexes(cleaned);
      clauses.push({
        $or: [{ tags: { $in: rxList } }, { [`customFields.${key}`]: { $in: rxList } }],
      });
    } else if (val === true) {
      clauses.push({
        $or: [
          { [`customFields.${key}`]: { $in: [true, 'true', 1, '1'] } },
          { tags: new RegExp(escapeSegmentRegex(key), 'i') },
        ],
      });
    } else {
      const str = String(val).trim();
      if (!str) continue;
      const rx = new RegExp(escapeSegmentRegex(str), 'i');
      clauses.push({
        $or: [{ [`customFields.${key}`]: rx }, { tags: rx }],
      });
    }
  }

  return clauses;
}

async function resolveCallerVisibilityClause(
  tenantId: string,
  caller?: BroadcastGroupCaller
): Promise<Record<string, any>> {
  if (!caller || !caller.userId || isAdminRole(caller.role)) {
    return {};
  }
  const [scopeUser, scopeTenant] = await Promise.all([
    User.findById(caller.userId)
      .select('_id role assignedChannelId chatVisibilityOverride tenantId')
      .lean(),
    Tenant.findById(tenantId).select('channels settings').lean(),
  ]);
  if (!scopeUser || isAdminRole(scopeUser.role)) {
    return {};
  }
  const podUserIds = await resolvePodUserIds(scopeUser as any, tenantId);
  return buildVisibilityFilterForUser({
    user: scopeUser as any,
    tenant: scopeTenant as any,
    podUserIds,
  });
}

/**
 * Step 1: Resolve customer audience for the campaign using segment filters, BroadcastGroup, and/or domainContext filters.
 * Returns MongoDB query matching the filters for a specific tenant.
 */
export async function buildAudienceQuery(
  tenantId: string,
  filters: IBroadcastCampaign['segmentFilters'],
  broadcastGroupIdOverride?: string,
  domainContext?: ICreateCampaignOptions['domainContext'],
  caller?: BroadcastGroupCaller
): Promise<Record<string, any> | null> {
  const tenantObjId = new mongoose.Types.ObjectId(tenantId);
  const query: any = {
    tenantId: tenantObjId,
    isDeleted: { $ne: true },
    optOut: { $ne: true },
  };
  const andClauses: any[] = [];

  const effectiveGroupId = String(broadcastGroupIdOverride || filters?.broadcastGroupId || '').trim();
  if (effectiveGroupId) {
    if (!mongoose.Types.ObjectId.isValid(effectiveGroupId)) {
      throw new Error('Invalid broadcastGroupId.');
    }
    const group = await BroadcastGroup.findOne({
      _id: new mongoose.Types.ObjectId(effectiveGroupId),
      tenantId: tenantObjId
    }).lean();
    if (!group) {
      throw new Error('Broadcast group not found.');
    }
    if (group.type === 'static' && (!group.customerIds || group.customerIds.length === 0)) {
      return null;
    }
    const groupClause = buildBroadcastGroupCustomerQuery(group as any);
    if (Object.keys(groupClause).length > 0) {
      andClauses.push(groupClause);
    }
  }

  if (filters?.dynamicRules?.conditions && Array.isArray(filters.dynamicRules.conditions) && filters.dynamicRules.conditions.length > 0) {
    const dynamicClause = buildBroadcastGroupCustomerQuery({
      type: 'dynamic',
      customerIds: [],
      dynamicRules: {
        match: filters.dynamicRules.logic === 'OR' ? 'any' : 'all',
        conditions: filters.dynamicRules.conditions as any,
      },
    } as any);
    if (Object.keys(dynamicClause).length > 0) {
      andClauses.push(dynamicClause);
    }
  }

  if (
    (filters as any)?.preset === 'unbilled_pos_recovery' ||
    (Array.isArray(filters?.tags) && filters.tags.includes('Unbilled POS Recovery')) ||
    (domainContext as any)?.preset === 'unbilled_pos_recovery'
  ) {
    const { default: SalonAppointment } = await import('../../models/salon/SalonAppointment');
    const unbilledAppts = await SalonAppointment.find({
      tenantId: String(tenantId),
      status: 'completed',
      crmRecordedByInvoice: { $ne: true },
    })
      .select('clientPhone')
      .limit(2000)
      .lean();
    const unbilledPhones = Array.from(
      new Set(unbilledAppts.map((a: any) => String(a.clientPhone || '').trim()).filter(Boolean))
    );
    if (unbilledPhones.length === 0) return null;
    andClauses.push({ phone: { $in: unbilledPhones } });
  }

  if (filters?.customerIds && filters.customerIds.length > 0) {
    const validIds = filters.customerIds
      .filter(id => mongoose.Types.ObjectId.isValid(id))
      .map(id => new mongoose.Types.ObjectId(id));
    andClauses.push({ _id: { $in: validIds } });
  }

  if (filters?.tags && filters.tags.length > 0) {
    query.tags = { $in: filters.tags };
  }

  if (filters?.leadStages && filters.leadStages.length > 0) {
    query.leadStage = { $in: filters.leadStages };
  }

  if (filters?.chatStatus && filters.chatStatus.length > 0) {
    query.chatStatus = { $in: filters.chatStatus };
  }

  if (filters?.channelLabel) {
    query.channelLabel = filters.channelLabel;
  }

  if (filters?.lastInteractionBeforeDays) {
    const cutoff = new Date(Date.now() - filters.lastInteractionBeforeDays * 24 * 60 * 60 * 1000);
    query.lastInteraction = { ...query.lastInteraction, $lte: cutoff };
  }
  if (filters?.lastInteractionAfterDays) {
    const cutoff = new Date(Date.now() - filters.lastInteractionAfterDays * 24 * 60 * 60 * 1000);
    query.lastInteraction = { ...query.lastInteraction, $gte: cutoff };
  }

  if (domainContext?.filters && typeof domainContext.filters === 'object') {
    const domainClauses = await buildDomainContextClauses(tenantId, domainContext);
    if (domainClauses.length > 0) {
      andClauses.push(...domainClauses);
    }
  }

  const visibilityClause = await resolveCallerVisibilityClause(tenantId, caller);
  if (visibilityClause && Object.keys(visibilityClause).length > 0) {
    andClauses.push(visibilityClause);
  }

  if (andClauses.length > 0) {
    query.$and = andClauses;
  }
  return query;
}

export async function resolveAudience(
  tenantId: string,
  filters: IBroadcastCampaign['segmentFilters'],
  broadcastGroupIdOverride?: string,
  domainContext?: ICreateCampaignOptions['domainContext'],
  caller?: BroadcastGroupCaller
): Promise<{
  customerId: string;
  phone: string;
  name: string;
  assignedTo?: string;
  lastChannelPhoneNumberId?: string;
  customFields?: Record<string, any>;
}[]> {
  const query = await buildAudienceQuery(tenantId, filters, broadcastGroupIdOverride, domainContext, caller);
  if (!query) return [];

  const out: {
    customerId: string;
    phone: string;
    name: string;
    assignedTo?: string;
    lastChannelPhoneNumberId?: string;
    customFields?: Record<string, any>;
  }[] = [];

  // Stream via MongoDB cursor (batchSize 500) to keep heap overhead flat
  const cursor = Customer.find(query)
    .select('_id phone name assignedTo lastChannelPhoneNumberId customFields')
    .lean()
    .cursor({ batchSize: 500 });

  for await (const c of cursor) {
    out.push({
      customerId: c._id.toString(),
      phone: c.phone || c.bsuid || '',
      name: c.name || 'Customer',
      assignedTo: c.assignedTo ? c.assignedTo.toString() : undefined,
      lastChannelPhoneNumberId: c.lastChannelPhoneNumberId || undefined,
      customFields: normalizeCustomFields((c as any).customFields),
    });
  }
  return out;
}

export async function countOptedOutForSegment(
  tenantId: string,
  filters: IBroadcastCampaign['segmentFilters'],
  broadcastGroupIdOverride?: string,
  domainContext?: ICreateCampaignOptions['domainContext'],
  caller?: BroadcastGroupCaller
): Promise<number> {
  const query = await buildAudienceQuery(tenantId, filters, broadcastGroupIdOverride, domainContext, caller);
  if (!query) return 0;
  const optedOutQuery = { ...query, optOut: true };
  return Customer.countDocuments(optedOutQuery);
}

function assertWithinDailyTierCapacity(
  tenant: any,
  channelPhoneNumberId: string | undefined,
  totalRecipients: number
): void {
  const selectedChannelId = String(channelPhoneNumberId || '').trim();
  const targetChannel =
    (selectedChannelId
      ? tenant.channels?.find((c: any) => c.phoneNumberId === selectedChannelId || c.channelId === selectedChannelId)
      : undefined) ||
    tenant.channels?.find((c: any) => c.isDefault) ||
    tenant.channels?.[0];

  const tierLimit = targetChannel ? resolveTierLimit(targetChannel.messagingLimitTier) : 250;
  if (tierLimit === Infinity) return;

  const resetMs = targetChannel?.dailyUniqueContactsResetAt
    ? new Date(targetChannel.dailyUniqueContactsResetAt).getTime()
    : 0;
  const within24h = resetMs > 0 && Date.now() - resetMs < 24 * 60 * 60 * 1000;
  const used24h = within24h ? Math.max(0, Number(targetChannel?.dailyUniqueContacts24h || 0)) : 0;
  const remaining = Math.max(0, tierLimit - used24h);

  if (totalRecipients > remaining) {
    throw new Error(
      `Campaign audience (${totalRecipients}) exceeds your remaining daily WhatsApp tier capacity (${remaining} left of ${tierLimit}/day; ${used24h} already used in current 24h window). ` +
      `Increase your tier via Meta Business Manager or reduce audience size.`
    );
  }
}

/**
 * Step 2: Create campaign record + pre-flight wallet check + Maker-Checker guard.
 */
export async function createCampaign(options: ICreateCampaignOptions): Promise<IBroadcastCampaign> {
  const tenant = await Tenant.findById(options.tenantId);
  if (!tenant) throw new Error(`Tenant not found: ${options.tenantId}`);
  if (tenant.billingStatus !== 'active') {
    throw new Error(`Cannot create campaign: tenant billing status is "${tenant.billingStatus}".`);
  }

  const resolvedVertical = options.vertical || normalizeCampaignVertical(options.domainContext?.industry);
  const trimmedMediaHeader = options.mediaHeaderUrl?.trim();
  if (trimmedMediaHeader) {
    assertSafeOutboundUrlSyntax(trimmedMediaHeader, {
      allowHttp: process.env.NODE_ENV !== 'production',
    });
  }
  const callerScope: BroadcastGroupCaller | undefined = options.createdBy
    ? { userId: options.createdBy, role: options.creatorRole }
    : undefined;
  const hasCsvRecipients = Array.isArray(options.csvRecipients) && options.csvRecipients.length > 0;
  const resolvedGroupId = String(
    options.broadcastGroupId || options.segmentFilters?.broadcastGroupId || ''
  ).trim();

  // Resolve audience first to get count (supports explicit CSV upload, BroadcastGroup, or CRM segment query)
  let audience: {
    customerId: string;
    phone: string;
    name: string;
    assignedTo?: string;
    lastChannelPhoneNumberId?: string;
    customFields?: Record<string, any>;
  }[] = [];
  let optOutCount = 0;

  if (hasCsvRecipients) {
    const csvResult = await resolveAndUpsertCsvAudience(
      options.tenantId,
      options.csvRecipients!,
      { excludeOptedOut: true },
      resolvedVertical,
      callerScope
    );
    audience = csvResult.audience;
    optOutCount = csvResult.optOutCount;
  } else {
    audience = await resolveAudience(
      options.tenantId,
      { ...(options.segmentFilters || {}), excludeOptedOut: true },
      resolvedGroupId || undefined,
      options.domainContext,
      callerScope
    );
  }

  // Frequency Capping: exclude recipients who already received a broadcast within N hours (chunked $group avoids 16MB distinct() cap)
  if (typeof options.frequencyCapHours === 'number' && options.frequencyCapHours > 0 && audience.length > 0) {
    const cutoff = new Date(Date.now() - options.frequencyCapHours * 60 * 60 * 1000);
    const tenantObjId = new mongoose.Types.ObjectId(options.tenantId);
    const cappedSet = new Set<string>();
    for (let i = 0; i < audience.length; i += 500) {
      const chunkIds = audience
        .slice(i, i + 500)
        .map((a) => new mongoose.Types.ObjectId(a.customerId));
      const rows = await ScheduledMessage.aggregate([
        {
          $match: {
            tenantId: tenantObjId,
            jobType: 'broadcast',
            status: 'sent',
            executedAt: { $gte: cutoff },
            customerId: { $in: chunkIds },
          },
        },
        { $group: { _id: '$customerId' } },
      ]);
      for (const r of rows) {
        if (r._id) cappedSet.add(String(r._id));
      }
    }
    audience = audience.filter((item) => !cappedSet.has(item.customerId));
  }

  const totalRecipients = audience.length;

  if (totalRecipients === 0) {
    throw new Error(
      hasCsvRecipients
        ? 'No valid eligible recipients found in the uploaded CSV list. Campaign not created.'
        : 'No customers match the selected segment filters. Campaign not created.'
    );
  }

  // Enforce unified messaging tier limit subtracting current 24h usage
  assertWithinDailyTierCapacity(tenant, options.channelPhoneNumberId, totalRecipients);

  // Estimated Meta direct spend (paid to Meta Business Manager, never debited from Tharo credits)
  const resolvedCategory = await resolveCampaignTemplateCategory(
    options.tenantId,
    options.templateName,
    options.templateLanguage,
    options.templateCategory
  );
  const estimatedCost = Number((totalRecipients * getTemplateCategoryRateInr(resolvedCategory)).toFixed(2));
  const currentBalance = tenant.wallet?.balance ?? 0;
  const walletSufficient = true;

  const requiresApproval = Boolean(
    tenant.settings?.campaignRequireApproval && options.creatorRole === 'AGENT'
  );

  const {
    csvRecipients: _csvRecipients,
    templateCategory: _tc,
    creatorRole: _creatorRole,
    broadcastGroupId: _bgId,
    ...campaignFields
  } = options;

  const persistedSegmentFilters = hasCsvRecipients && requiresApproval
    ? {
        ...options.segmentFilters,
        customerIds: audience.map((a) => a.customerId),
      }
    : options.segmentFilters;

  const campaign = await BroadcastCampaign.create({
    ...campaignFields,
    segmentFilters: persistedSegmentFilters,
    ...(resolvedGroupId && mongoose.Types.ObjectId.isValid(resolvedGroupId)
      ? { broadcastGroupId: new mongoose.Types.ObjectId(resolvedGroupId) }
      : {}),
    templateCategory: resolvedCategory,
    ...(resolvedVertical ? { vertical: resolvedVertical } : {}),
    ...(options.retargetFromCampaignId && mongoose.Types.ObjectId.isValid(options.retargetFromCampaignId)
      ? { retargetFromCampaignId: new mongoose.Types.ObjectId(options.retargetFromCampaignId) }
      : {}),
    totalRecipients,
    optOutCount,
    estimatedCost,
    walletBalanceAtCreation: currentBalance,
    walletSufficientAtCreation: walletSufficient,
    status: requiresApproval ? 'pending_approval' : 'scheduled'
  });

  if (!requiresApproval) {
    // Async: Hydrate ScheduledMessage records in batches (non-blocking, uses the ticker)
    hydrateCampaignQueue(campaign._id.toString(), options.tenantId, audience, options).catch(err => {
      console.error(`[Campaign] Failed to hydrate queue for campaign ${campaign._id}:`, err.message);
      BroadcastCampaign.findOneAndUpdate(
        { _id: campaign._id, tenantId: campaign.tenantId },
        {
          status: 'failed',
          failureReason: `Queue hydration failed: ${err.message}`
        }
      ).exec();
    });
  }

  return campaign;
}

export async function approveCampaign(
  campaignId: string,
  tenantId: string | undefined,
  approverUserId?: string
): Promise<IBroadcastCampaign> {
  const campaign = await BroadcastCampaign.findOne(buildCampaignFilter(campaignId, tenantId));
  if (!campaign) throw new Error('Campaign not found.');

  if (campaign.status !== 'pending_approval') {
    throw new Error(`Cannot approve a campaign in "${campaign.status}" status.`);
  }

  const resolvedTenantId = campaign.tenantId.toString();
  let creatorScope: BroadcastGroupCaller | undefined;
  if (campaign.createdBy) {
    const creator = await User.findById(campaign.createdBy).select('_id role').lean();
    if (creator && !isAdminRole(creator.role)) {
      creatorScope = { userId: String(creator._id), role: creator.role };
    }
  }
  const audience = await resolveAudience(
    resolvedTenantId,
    { ...(campaign.segmentFilters || {}), excludeOptedOut: true },
    campaign.broadcastGroupId?.toString(),
    campaign.domainContext,
    creatorScope
  );

  if (audience.length === 0) {
    throw new Error('No eligible recipients remain for this campaign.');
  }

  const tenant = await Tenant.findById(resolvedTenantId);
  if (!tenant) throw new Error('Tenant not found.');
  assertWorkspaceBillingActive(tenant);
  assertWithinDailyTierCapacity(tenant, campaign.channelPhoneNumberId, audience.length);

  const effectiveScheduledAt =
    campaign.scheduledAt && new Date(campaign.scheduledAt).getTime() > Date.now()
      ? new Date(campaign.scheduledAt)
      : new Date();

  const resolvedCategory = await resolveCampaignTemplateCategory(
    resolvedTenantId,
    campaign.templateName,
    campaign.templateLanguage,
    campaign.templateCategory
  );
  campaign.totalRecipients = audience.length;
  campaign.estimatedCost = Number((audience.length * getTemplateCategoryRateInr(resolvedCategory)).toFixed(2));
  campaign.scheduledAt = effectiveScheduledAt;
  campaign.status = 'scheduled';
  campaign.approvedAt = new Date();
  if (approverUserId && mongoose.Types.ObjectId.isValid(approverUserId)) {
    campaign.approvedBy = new mongoose.Types.ObjectId(approverUserId);
  }
  await campaign.save();

  await hydrateCampaignQueue(campaign._id.toString(), resolvedTenantId, audience, {
    tenantId: resolvedTenantId,
    vertical: campaign.vertical,
    createdBy: campaign.createdBy.toString(),
    name: campaign.name,
    description: campaign.description,
    templateName: campaign.templateName,
    templateLanguage: campaign.templateLanguage,
    templateCategory: resolvedCategory,
    templateParams: campaign.templateParams,
    channelPhoneNumberId: campaign.channelPhoneNumberId,
    senderMode: campaign.senderMode,
    mediaHeaderUrl: campaign.mediaHeaderUrl,
    broadcastGroupId: campaign.broadcastGroupId?.toString(),
    segmentFilters: campaign.segmentFilters,
    scheduledAt: effectiveScheduledAt,
    timezone: campaign.timezone,
    abTest: campaign.abTest,
    channelMode: campaign.channelMode,
    voiceScript: campaign.voiceScript,
    csvVariableMap: campaign.csvVariableMap,
    pacing: campaign.pacing,
    domainContext: campaign.domainContext,
    frequencyCapHours: campaign.frequencyCapHours,
    retargetFromCampaignId: campaign.retargetFromCampaignId?.toString(),
    retargetSegment: campaign.retargetSegment,
  });

  return campaign;
}

export async function rejectCampaign(
  campaignId: string,
  tenantId: string | undefined,
  rejectorUserId?: string,
  reason?: string
): Promise<IBroadcastCampaign> {
  const campaign = await BroadcastCampaign.findOne(buildCampaignFilter(campaignId, tenantId));
  if (!campaign) throw new Error('Campaign not found.');

  if (campaign.status !== 'pending_approval') {
    throw new Error(`Cannot reject a campaign in "${campaign.status}" status.`);
  }

  campaign.status = 'rejected';
  campaign.rejectedReason = String(reason || 'Rejected by administrator').trim().slice(0, 500);
  campaign.rejectedAt = new Date();
  if (rejectorUserId && mongoose.Types.ObjectId.isValid(rejectorUserId)) {
    campaign.rejectedBy = new mongoose.Types.ObjectId(rejectorUserId);
  }
  campaign.completedAt = new Date();
  await campaign.save();

  return campaign;
}

function normalizeCustomFields(raw: unknown): Record<string, any> {
  if (!raw) return {};
  if (raw instanceof Map) {
    const out: Record<string, any> = {};
    for (const [k, v] of raw.entries()) {
      if (k) out[String(k)] = v;
    }
    return out;
  }
  if (typeof raw === 'object') {
    return { ...(raw as Record<string, any>) };
  }
  return {};
}

export function personalizeParams(
  params: string[] | undefined,
  nameOrRecipient: string | { name?: string; phone?: string; customFields?: unknown },
  phoneArg?: string,
  customFieldsArg?: unknown
): string[] {
  const base = params || [];
  const rawName = typeof nameOrRecipient === 'string' ? nameOrRecipient : (nameOrRecipient?.name || '');
  const phone = typeof nameOrRecipient === 'string' ? (phoneArg || '') : (nameOrRecipient?.phone || '');
  const rawCustomFields =
    typeof nameOrRecipient === 'string' ? customFieldsArg : nameOrRecipient?.customFields;

  const fullName = rawName.trim() || 'Customer';
  const firstName = fullName.split(/\s+/)[0] || fullName;

  const customFieldLookup = new Map<string, string>();
  const normalizedCf = normalizeCustomFields(rawCustomFields);
  for (const [k, v] of Object.entries(normalizedCf)) {
    if (v === undefined || v === null) continue;
    const strVal = typeof v === 'object' ? JSON.stringify(v) : String(v);
    customFieldLookup.set(k.trim().toLowerCase(), strVal);
  }

  return base.map((p) =>
    String(p ?? '').replace(/\{\{\s*([^}]+?)\s*\}\}/g, (match, rawKey) => {
      const key = String(rawKey).trim();
      if (/^\d+$/.test(key)) return match;
      const lower = key.toLowerCase();
      if (lower === 'name') return fullName;
      if (lower === 'first_name') return firstName;
      if (lower === 'phone') return phone;
      if (lower.startsWith('customfields.')) {
        const cfKey = lower.slice('customfields.'.length).trim();
        return customFieldLookup.get(cfKey) ?? '';
      }
      if (customFieldLookup.has(lower)) {
        return customFieldLookup.get(lower)!;
      }
      return '';
    })
  );
}

/**
 * Step 3: Hydrate ScheduledMessage records for all recipients (batched to avoid memory spikes).
 */
async function hydrateCampaignQueue(
  campaignId: string,
  tenantId: string,
  audience: {
    customerId: string;
    phone: string;
    name: string;
    assignedTo?: string;
    lastChannelPhoneNumberId?: string;
    customFields?: Record<string, any>;
  }[],
  options: ICreateCampaignOptions
): Promise<void> {
  const mediaUrl = options.mediaHeaderUrl?.trim() || undefined;
  const senderMode = options.senderMode || 'single_channel';

  let fallbackPhoneId = options.channelPhoneNumberId;
  const activeChannelPhones = new Set<string>();
  const agentToPhoneMap = new Map<string, string>();

  if (senderMode !== 'single_channel') {
    const tenantDoc = await Tenant.findById(tenantId).select('channels').lean();
    const channels = tenantDoc?.channels || [];
    const defaultCh = channels.find(c => c.isDefault) || channels[0];
    if (!fallbackPhoneId && defaultCh?.phoneNumberId) {
      fallbackPhoneId = defaultCh.phoneNumberId;
    }

    const channelIdToPhone = new Map<string, string>();
    for (const ch of channels) {
      if (ch.phoneNumberId) {
        activeChannelPhones.add(ch.phoneNumberId);
        if (ch.channelId) channelIdToPhone.set(ch.channelId, ch.phoneNumberId);
        if (ch.assignedAgentId) {
          agentToPhoneMap.set(ch.assignedAgentId.toString(), ch.phoneNumberId);
        }
      }
    }

    if (senderMode === 'assigned_agent_channel') {
      const users = await User.find({
        tenantId: new mongoose.Types.ObjectId(tenantId),
        isActive: true,
        assignedChannelId: { $exists: true, $nin: [null, ''] }
      })
        .select('_id assignedChannelId')
        .lean();

      for (const u of users) {
        const uid = u._id.toString();
        if (!agentToPhoneMap.has(uid) && u.assignedChannelId) {
          const matchedPhone =
            channelIdToPhone.get(u.assignedChannelId) ||
            (activeChannelPhones.has(u.assignedChannelId) ? u.assignedChannelId : undefined);
          if (matchedPhone) {
            agentToPhoneMap.set(uid, matchedPhone);
          }
        }
      }
    }
  }

  const resolveRecipientPhoneNumberId = (item: {
    assignedTo?: string;
    lastChannelPhoneNumberId?: string;
  }): string | undefined => {
    if (senderMode === 'assigned_agent_channel') {
      if (item.assignedTo && agentToPhoneMap.has(item.assignedTo)) {
        return agentToPhoneMap.get(item.assignedTo);
      }
      if (item.lastChannelPhoneNumberId && activeChannelPhones.has(item.lastChannelPhoneNumberId)) {
        return item.lastChannelPhoneNumberId;
      }
      return fallbackPhoneId;
    }
    if (senderMode === 'contact_last_channel') {
      if (item.lastChannelPhoneNumberId && activeChannelPhones.has(item.lastChannelPhoneNumberId)) {
        return item.lastChannelPhoneNumberId;
      }
      return fallbackPhoneId;
    }
    return options.channelPhoneNumberId;
  };

  const abEnabled = Boolean(options.abTest?.enabled && options.abTest?.variantBTemplateName);
  const splitPct = Math.min(90, Math.max(10, Number(options.abTest?.splitPercent ?? 50)));
  const aThreshold = abEnabled ? Math.ceil((audience.length * splitPct) / 100) : audience.length;
  const csvMap = options.csvVariableMap || {};

  const applyCsvMap = (
    baseParams: string[],
    recipient: { name?: string; phone?: string; customFields?: Record<string, any> }
  ): string[] => {
    const out = [...(baseParams || [])];
    const cf = recipient.customFields || {};
    const cfLowerLookup = new Map<string, any>();
    for (const [k, v] of Object.entries(cf)) {
      cfLowerLookup.set(k.trim().toLowerCase(), v);
    }

    for (const [varIdxRaw, csvHeaderRaw] of Object.entries(csvMap)) {
      const idx = Math.max(0, Number(varIdxRaw) - 1);
      const headerKey = String(csvHeaderRaw || '').trim();
      if (!Number.isFinite(idx) || !headerKey) continue;
      while (out.length <= idx) {
        out.push('');
      }
      const lowerHeader = headerKey.toLowerCase();
      let resolvedVal: any = cf[headerKey] ?? cfLowerLookup.get(lowerHeader);
      if (resolvedVal === undefined || resolvedVal === null || String(resolvedVal).trim() === '') {
        if (lowerHeader === 'name') {
          resolvedVal = recipient.name;
        } else if (lowerHeader === 'first_name') {
          resolvedVal = String(recipient.name || '').trim().split(/\s+/)[0] || '';
        } else if (lowerHeader === 'phone') {
          resolvedVal = recipient.phone;
        }
      }
      if (resolvedVal !== undefined && resolvedVal !== null && String(resolvedVal).trim() !== '') {
        out[idx] = String(resolvedVal);
      } else if (!out[idx]) {
        out[idx] = `{{${headerKey}}}`;
      }
    }
    return out;
  };

  // Stream & checkpoint in chunks of BATCH_HYDRATE_SIZE (500) without buffering all ScheduledMessage docs in RAM
  let queuedCount = 0;
  const delayMs = Math.max(0, new Date(options.scheduledAt).getTime() - Date.now());
  const useBullMq = isBullMqActive();
  const tenantObjId = new mongoose.Types.ObjectId(tenantId);
  const campaignObjId = new mongoose.Types.ObjectId(campaignId);

  for (let i = 0; i < audience.length; i += BATCH_HYDRATE_SIZE) {
    // Re-check campaign status before every chunk so pause/cancel stops hydration immediately
    const liveCampaign = await BroadcastCampaign.findOne({ _id: campaignObjId, tenantId: tenantObjId })
      .select('status')
      .lean();
    if (!liveCampaign || liveCampaign.status === 'cancelled' || liveCampaign.status === 'paused') {
      console.log(`[Campaign] Stopping hydration for ${campaignId} (status=${liveCampaign?.status || 'deleted'}) at ${queuedCount}/${audience.length}`);
      break;
    }

    const slice = audience.slice(i, i + BATCH_HYDRATE_SIZE);
    const batch = slice.map((item, offset) => {
      const idx = i + offset;
      const isVariantB = abEnabled && idx >= aThreshold;
      const rawParams = isVariantB
        ? options.abTest?.variantBTemplateParams || options.templateParams || []
        : options.templateParams || [];
      const mappedParams = applyCsvMap(rawParams, item);

      return {
        tenantId: tenantObjId,
        customerId: new mongoose.Types.ObjectId(item.customerId),
        recipientPhone: item.phone,
        campaignId: campaignObjId,
        channelPhoneNumberId: resolveRecipientPhoneNumberId(item),
        jobType: 'broadcast' as const,
        scheduledAt: options.scheduledAt,
        payload: {
          templateName: isVariantB ? options.abTest!.variantBTemplateName! : options.templateName,
          templateLanguage: options.templateLanguage || 'en',
          components: personalizeParams(mappedParams, {
            name: item.name,
            phone: item.phone,
            customFields: item.customFields,
          }),
          ...(mediaUrl ? { mediaUrl } : {}),
          ...(abEnabled ? { abVariant: (isVariantB ? 'B' : 'A') as 'A' | 'B' } : {}),
          ...(options.channelMode ? { channelMode: options.channelMode } : {}),
          ...(options.voiceScript ? { voiceScript: options.voiceScript } : {}),
        },
        status: 'pending' as const,
      };
    });

    const inserted = await ScheduledMessage.insertMany(batch, { ordered: false });
    if (useBullMq && inserted.length > 0) {
      await enqueueBroadcastJobsBulk(
        inserted.map((doc) => ({ scheduledMessageId: doc._id.toString(), delayMs }))
      ).catch(() => {});
    }
    queuedCount += inserted.length;

    // Checkpoint hydration progress in DB per chunk
    await BroadcastCampaign.updateOne({ _id: campaignObjId, tenantId: tenantObjId }, { $set: { queuedCount } });
    console.log(`[Campaign] Queued ${queuedCount}/${audience.length} messages for campaign ${campaignId}`);
  }
}

/**
 * Step 4: Get live campaign progress (called by frontend progress tracker).
 */
export async function getCampaignProgress(campaignId: string, tenantId?: string) {
  const campaign = await BroadcastCampaign.findOne(buildCampaignFilter(campaignId, tenantId)).lean();

  if (!campaign) throw new Error('Campaign not found or access denied.');

  // If running, count live ScheduledMessage statuses
  if (campaign.status === 'running' || campaign.status === 'scheduled') {
    const [sentCount, failedCount, pendingCount] = await Promise.all([
      ScheduledMessage.countDocuments({ tenantId: campaign.tenantId, campaignId, status: 'sent' }),
      ScheduledMessage.countDocuments({ tenantId: campaign.tenantId, campaignId, status: 'failed' }),
      ScheduledMessage.countDocuments({ tenantId: campaign.tenantId, campaignId, status: 'pending' })
    ]);

    return {
      ...campaign,
      liveStats: { sentCount, failedCount, pendingCount }
    };
  }

  return campaign;
}

/**
 * Cancel a running/scheduled campaign (marks all pending ScheduledMessages as cancelled).
 */
export async function cancelCampaign(campaignId: string, tenantId?: string): Promise<void> {
  const campaign = await BroadcastCampaign.findOne(buildCampaignFilter(campaignId, tenantId));
  if (!campaign) throw new Error('Campaign not found.');

  if (['completed', 'failed', 'cancelled', 'rejected'].includes(campaign.status)) {
    throw new Error(`Cannot cancel a campaign in "${campaign.status}" status.`);
  }

  const useBullMq = isBullMqActive();
  const scheduledIdsToRemove: string[] = [];
  if (useBullMq) {
    const cursor = ScheduledMessage.find({ tenantId: campaign.tenantId, campaignId, status: 'pending' })
      .select('_id')
      .lean()
      .cursor({ batchSize: 500 });
    for await (const job of cursor) {
      scheduledIdsToRemove.push(String(job._id));
      if (scheduledIdsToRemove.length >= 500) {
        await removeBullMqJobsByScheduledIds(scheduledIdsToRemove.splice(0, 500)).catch(() => {});
      }
    }
  }

  await ScheduledMessage.updateMany(
    { tenantId: campaign.tenantId, campaignId, status: 'pending' },
    { $set: { status: 'cancelled', executedAt: new Date() } }
  );

  if (scheduledIdsToRemove.length > 0) {
    await removeBullMqJobsByScheduledIds(scheduledIdsToRemove).catch(() => {});
  }

  campaign.status = 'cancelled';
  campaign.completedAt = new Date();
  await campaign.save();
}

/**
 * Pause a running or scheduled campaign.
 */
export async function pauseCampaign(campaignId: string, tenantId?: string): Promise<void> {
  const campaign = await BroadcastCampaign.findOne(buildCampaignFilter(campaignId, tenantId));
  if (!campaign) throw new Error('Campaign not found.');

  if (!['running', 'scheduled'].includes(campaign.status)) {
    throw new Error(`Cannot pause a campaign in "${campaign.status}" status.`);
  }

  campaign.status = 'paused';
  await campaign.save();

  if (isBullMqActive()) {
    const cursor = ScheduledMessage.find({ tenantId: campaign.tenantId, campaignId, status: 'pending' })
      .select('_id')
      .lean()
      .cursor({ batchSize: 500 });
    const batch: string[] = [];
    for await (const job of cursor) {
      batch.push(String(job._id));
      if (batch.length >= 500) {
        await removeBullMqJobsByScheduledIds(batch.splice(0, 500)).catch(() => {});
      }
    }
    if (batch.length > 0) {
      await removeBullMqJobsByScheduledIds(batch).catch(() => {});
    }
  }
}

/**
 * Resume a paused campaign.
 */
export async function resumeCampaign(campaignId: string, tenantId?: string): Promise<void> {
  const campaign = await BroadcastCampaign.findOne(buildCampaignFilter(campaignId, tenantId));
  if (!campaign) throw new Error('Campaign not found.');

  if (campaign.status !== 'paused') {
    throw new Error(`Cannot resume a campaign that is "${campaign.status}".`);
  }

  const tenant = await Tenant.findById(campaign.tenantId);
  if (!tenant) throw new Error('Tenant not found.');
  assertWorkspaceBillingActive(tenant);

  campaign.status = 'scheduled';
  await campaign.save();

  if (isBullMqActive()) {
    const cursor = ScheduledMessage.find({ tenantId: campaign.tenantId, campaignId, status: 'pending' })
      .select('_id scheduledAt')
      .lean()
      .cursor({ batchSize: 500 });
    let batch: Array<{ scheduledMessageId: string; delayMs?: number }> = [];
    for await (const doc of cursor) {
      const delayMs = Math.max(0, new Date(doc.scheduledAt).getTime() - Date.now());
      batch.push({ scheduledMessageId: String(doc._id), delayMs });
      if (batch.length >= 500) {
        await enqueueBroadcastJobsBulk(batch).catch(() => {});
        batch = [];
      }
    }
    if (batch.length > 0) {
      await enqueueBroadcastJobsBulk(batch).catch(() => {});
    }
  }
}

/**
 * Get recipient-level audit records for a campaign.
 */
export async function getCampaignAudit(campaignId: string, tenantId?: string) {
  const campaign = await BroadcastCampaign.findOne(buildCampaignFilter(campaignId, tenantId)).lean();
  if (!campaign) throw new Error('Campaign not found or access denied.');

  const messages = await ScheduledMessage.find({ tenantId: campaign.tenantId, campaignId })
    .select('recipientPhone status deliveryStatus whatsappMessageId deliveredAt readAt repliedAt clickedAt buttonClickedAt clickedButtonText executedAt lastError createdAt')
    .sort({ createdAt: -1 })
    .limit(500)
    .lean();

  return {
    campaignId: campaign._id,
    name: campaign.name,
    description: campaign.description || '',
    vertical: campaign.vertical,
    status: campaign.status,
    templateName: campaign.templateName,
    templateLanguage: campaign.templateLanguage,
    templateCategory: campaign.templateCategory || 'MARKETING',
    templateParams: campaign.templateParams || [],
    mediaHeaderUrl: campaign.mediaHeaderUrl || null,
    channelMode: campaign.channelMode || 'whatsapp',
    voiceScript: campaign.voiceScript || null,
    senderMode: campaign.senderMode || 'single_channel',
    channelPhoneNumberId: campaign.channelPhoneNumberId || null,
    scheduledAt: campaign.scheduledAt,
    startedAt: campaign.startedAt || null,
    completedAt: campaign.completedAt || null,
    createdAt: campaign.createdAt,
    timezone: campaign.timezone || 'Asia/Kolkata',
    pacing: campaign.pacing || null,
    frequencyCapHours: campaign.frequencyCapHours ?? null,
    abTest: campaign.abTest || null,
    totalRecipients: campaign.totalRecipients,
    queuedCount: campaign.queuedCount || 0,
    sentCount: campaign.sentCount || 0,
    deliveredCount: campaign.deliveredCount,
    readCount: campaign.readCount,
    repliedCount: (campaign as any).repliedCount || 0,
    buttonClickCount: (campaign as any).buttonClickCount || ((campaign as any).buttonClickedCustomerIds?.length || 0),
    failedCount: campaign.failedCount,
    optOutCount: campaign.optOutCount || 0,
    estimatedCost: campaign.estimatedCost || 0,
    walletBalanceAtCreation: campaign.walletBalanceAtCreation ?? 0,
    broadcastGroupId: campaign.broadcastGroupId || null,
    segmentFilters: campaign.segmentFilters || null,
    domainContext: campaign.domainContext || null,
    retargetFromCampaignId: campaign.retargetFromCampaignId || null,
    retargetSegment: campaign.retargetSegment || null,
    createdBy: campaign.createdBy || null,
    approvedBy: campaign.approvedBy || null,
    approvedAt: campaign.approvedAt || null,
    rejectedBy: campaign.rejectedBy || null,
    rejectedAt: campaign.rejectedAt || null,
    rejectedReason: campaign.rejectedReason || null,
    failureReason: campaign.failureReason || null,
    recipients: messages.map(m => ({
      phone: m.recipientPhone,
      status: (m as any).deliveryStatus && (m as any).deliveryStatus !== 'pending' ? (m as any).deliveryStatus : m.status,
      deliveryStatus: (m as any).deliveryStatus || m.status,
      deliveredAt: (m as any).deliveredAt || null,
      readAt: (m as any).readAt || null,
      repliedAt: (m as any).repliedAt || null,
      clickedAt: (m as any).clickedAt || (m as any).buttonClickedAt || null,
      clickedButtonText: (m as any).clickedButtonText || null,
      wamid: m.whatsappMessageId || (m as any).wamid || null,
      error: m.lastError || null,
      timestamp: (m as any).readAt || (m as any).deliveredAt || m.executedAt || m.createdAt
    }))
  };
}

/**
 * Idempotently records a recipient's quick-reply/CTA button click against a broadcast campaign.
 */
export async function recordCampaignButtonClick(params: {
  tenantId: string;
  customerId: string;
  campaignId?: string;
  contextMessageId?: string;
  buttonText?: string;
}): Promise<boolean> {
  const { tenantId, customerId, campaignId, contextMessageId, buttonText } = params;
  if (!tenantId || !customerId || !mongoose.Types.ObjectId.isValid(tenantId)) return false;

  let resolvedCampaignId = campaignId && mongoose.Types.ObjectId.isValid(campaignId) ? campaignId : '';

  if (!resolvedCampaignId && contextMessageId) {
    const matchedJob = await ScheduledMessage.findOne({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      whatsappMessageId: contextMessageId,
      jobType: 'broadcast',
      campaignId: { $exists: true },
    })
      .select('campaignId')
      .lean();
    if (matchedJob?.campaignId) {
      resolvedCampaignId = String(matchedJob.campaignId);
    }
  }

  if (!resolvedCampaignId && mongoose.Types.ObjectId.isValid(customerId)) {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const recentJob = await ScheduledMessage.findOne({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      customerId: new mongoose.Types.ObjectId(customerId),
      jobType: 'broadcast',
      status: 'sent',
      executedAt: { $gte: sevenDaysAgo },
      campaignId: { $exists: true },
    })
      .sort({ executedAt: -1 })
      .select('campaignId')
      .lean();
    if (recentJob?.campaignId) {
      resolvedCampaignId = String(recentJob.campaignId);
    }
  }

  if (!resolvedCampaignId) return false;

  const updated = await BroadcastCampaign.updateOne(
    {
      _id: new mongoose.Types.ObjectId(resolvedCampaignId),
      tenantId: new mongoose.Types.ObjectId(tenantId),
      buttonClickedCustomerIds: { $ne: String(customerId) },
    },
    {
      $addToSet: { buttonClickedCustomerIds: String(customerId) },
      $inc: { buttonClickCount: 1 },
    }
  );

  await ScheduledMessage.updateMany(
    {
      tenantId: new mongoose.Types.ObjectId(tenantId),
      campaignId: new mongoose.Types.ObjectId(resolvedCampaignId),
      ...(mongoose.Types.ObjectId.isValid(customerId) ? { customerId: new mongoose.Types.ObjectId(customerId) } : {}),
    },
    {
      $set: {
        clickedAt: new Date(),
        ...(buttonText ? { clickedButtonText: buttonText } : {}),
      },
    }
  ).catch(() => {});

  return (updated.modifiedCount || 0) > 0;
}

export type RetargetSegmentKey =
  | 'read_not_replied'
  | 'delivered_not_read'
  | 'not_replied'
  | 'replied'
  | 'button_clicked'
  | 'failed';

/**
 * Computes engagement-sliced retargeting audiences from a past broadcast campaign.
 */
export async function getCampaignRetargetSegments(campaignId: string, tenantId?: string) {
  const filter: any = { _id: campaignId };
  if (tenantId) filter.tenantId = tenantId;
  const campaign = await BroadcastCampaign.findOne(filter).lean();
  if (!campaign) throw new Error('Campaign not found or access denied.');

  const [jobs, clickedJobs] = await Promise.all([
    ScheduledMessage.find({ tenantId: campaign.tenantId, campaignId: campaign._id })
      .select('customerId recipientPhone status deliveryStatus repliedAt clickedAt buttonClickedAt whatsappMessageId executedAt')
      .lean(),
    ScheduledMessage.find({
      tenantId: campaign.tenantId,
      campaignId: campaign._id,
      $or: [
        { clickedAt: { $exists: true, $ne: null } },
        { buttonClickedAt: { $exists: true, $ne: null } },
      ],
    })
      .select('customerId clickedAt buttonClickedAt')
      .lean(),
  ]);

  const buckets: Record<RetargetSegmentKey, { label: string; description: string; customerIds: string[] }> = {
    read_not_replied: {
      label: 'Read · No Reply',
      description: 'Opened the broadcast but have not replied yet (highest-intent warm retarget)',
      customerIds: [],
    },
    delivered_not_read: {
      label: 'Delivered · Unread',
      description: 'Received the message without opening it yet',
      customerIds: [],
    },
    not_replied: {
      label: 'All Non-Repliers',
      description: 'Every delivered or read recipient who has not replied',
      customerIds: [],
    },
    replied: {
      label: 'Replied / Engaged',
      description: 'Recipients who replied after this broadcast',
      customerIds: [],
    },
    button_clicked: {
      label: 'Button Clicked',
      description: 'Recipients who tapped a quick-reply or CTA button on this broadcast',
      customerIds: [],
    },
    failed: {
      label: 'Failed Delivery',
      description: 'Recipients whose message failed and can be retried',
      customerIds: [],
    },
  };

  const seenByBucket: Record<RetargetSegmentKey, Set<string>> = {
    read_not_replied: new Set(),
    delivered_not_read: new Set(),
    not_replied: new Set(),
    replied: new Set(),
    button_clicked: new Set(),
    failed: new Set(),
  };

  const pushToBucket = (key: RetargetSegmentKey, customerId: string) => {
    if (!customerId || seenByBucket[key].has(customerId)) return;
    seenByBucket[key].add(customerId);
    buckets[key].customerIds.push(customerId);
  };

  const storedButtonClickIds = Array.isArray((campaign as any).buttonClickedCustomerIds)
    ? ((campaign as any).buttonClickedCustomerIds as string[]).map((id) => String(id))
    : [];
  for (const cid of storedButtonClickIds) {
    pushToBucket('button_clicked', cid);
  }
  for (const msg of clickedJobs) {
    if (Boolean(msg.clickedAt || (msg as any).buttonClickedAt) && msg.customerId) {
      pushToBucket('button_clicked', String(msg.customerId));
    }
  }

  const wamidToCustomer = new Map<string, string>();
  const jobCustomerIds = new Set<string>();
  let earliestJobSentMs: number | null = null;

  for (const job of jobs) {
    const cid = job.customerId ? String(job.customerId) : '';
    if (!cid) continue;
    jobCustomerIds.add(cid);
    if (job.whatsappMessageId) {
      wamidToCustomer.set(String(job.whatsappMessageId), cid);
    }
    if (job.executedAt) {
      const ms = new Date(job.executedAt).getTime();
      if (Number.isFinite(ms) && (earliestJobSentMs === null || ms < earliestJobSentMs)) {
        earliestJobSentMs = ms;
      }
    }

    const effStatus = (job as any).deliveryStatus && (job as any).deliveryStatus !== 'pending'
      ? (job as any).deliveryStatus
      : job.status;
    const hasReplied = Boolean((job as any).repliedAt);
    const hasButtonClick = Boolean((job as any).clickedAt || (job as any).buttonClickedAt);

    if (hasButtonClick) {
      pushToBucket('button_clicked', cid);
    }

    if (effStatus === 'failed') {
      pushToBucket('failed', cid);
      continue;
    }

    if (hasReplied) {
      pushToBucket('replied', cid);
      continue;
    }

    if (effStatus === 'read') {
      pushToBucket('read_not_replied', cid);
      pushToBucket('not_replied', cid);
    } else if (effStatus === 'delivered' || effStatus === 'sent') {
      pushToBucket('delivered_not_read', cid);
      pushToBucket('not_replied', cid);
    }
  }

  // Also match inbound button/interactive replies from Message logs to catch webhook clicks on this campaign
  const wamidList = Array.from(wamidToCustomer.keys());
  const recipientObjIds = Array.from(jobCustomerIds)
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  if (wamidList.length > 0 || recipientObjIds.length > 0) {
    const windowStart = new Date(
      earliestJobSentMs ??
        (campaign.startedAt ? new Date(campaign.startedAt).getTime() : new Date(campaign.createdAt).getTime())
    );
    const windowEnd = new Date(windowStart.getTime() + 7 * 24 * 60 * 60 * 1000);
    const orClauses: any[] = [];
    if (wamidList.length > 0) {
      orClauses.push({ contextMessageId: { $in: wamidList } });
    }
    if (recipientObjIds.length > 0) {
      orClauses.push({
        customerId: { $in: recipientObjIds },
        createdAt: { $gte: windowStart, $lte: windowEnd },
      });
    }

    const clickMessages = await Message.find({
      tenantId: campaign.tenantId,
      direction: 'inbound',
      isDeleted: { $ne: true },
      messageType: { $in: ['button', 'interactive'] },
      $or: orClauses,
    })
      .select('customerId messageType contextMessageId interactiveData')
      .lean();

    for (const msg of clickMessages) {
      const actionId = String((msg as any).interactiveData?.actionId || '');
      if (actionId === 'flow_submission') continue;
      const mappedCid =
        (msg.contextMessageId && wamidToCustomer.get(String(msg.contextMessageId))) ||
        (msg.customerId ? String(msg.customerId) : '');
      if (mappedCid) {
        pushToBucket('button_clicked', mappedCid);
      }
    }
  }

  // Fallback for seeded/demo campaigns that do not have per-recipient ScheduledMessage logs
  if (jobs.length === 0) {
    const fallbackCustomers = await Customer.find({
      tenantId: campaign.tenantId,
      isDeleted: { $ne: true },
      optOut: { $ne: true },
    })
      .select('_id slaBreached chatStatus')
      .limit(Math.max(10, Math.min(50, campaign.totalRecipients || 25)))
      .lean();

    fallbackCustomers.forEach((c, idx) => {
      const cid = String(c._id);
      if (idx % 3 === 0) {
        pushToBucket('read_not_replied', cid);
        pushToBucket('not_replied', cid);
      } else if (idx % 3 === 1) {
        pushToBucket('delivered_not_read', cid);
        pushToBucket('not_replied', cid);
      } else {
        pushToBucket('replied', cid);
      }
    });
  }

  // Filter out any customer who subsequently opted out
  const allCandidateIds = Array.from(
    new Set(Object.values(buckets).flatMap((b) => b.customerIds))
  ).map((id) => new mongoose.Types.ObjectId(id));

  const activeCustomers = allCandidateIds.length
    ? await Customer.find({
        tenantId: campaign.tenantId,
        _id: { $in: allCandidateIds },
        optOut: { $ne: true },
        isDeleted: { $ne: true },
      })
        .select('_id')
        .lean()
    : [];
  const activeSet = new Set(activeCustomers.map((c) => String(c._id)));

  const segments = (Object.keys(buckets) as RetargetSegmentKey[]).map((key) => {
    const filteredIds = buckets[key].customerIds.filter((id) => activeSet.has(id));
    return {
      key,
      label: buckets[key].label,
      description: buckets[key].description,
      count: filteredIds.length,
      customerIds: filteredIds,
    };
  });

  return {
    campaignId: campaign._id,
    campaignName: campaign.name,
    segments,
  };
}

// ── Broadcast Recipient Groups & Dynamic Saved Segments ──────────────────────
export interface BroadcastGroupCaller {
  userId?: string;
  role?: string;
}

function isAdminOrApiCaller(caller?: BroadcastGroupCaller): boolean {
  if (!caller) return true;
  return caller.role === 'SUPER_ADMIN' || caller.role === 'TENANT_ADMIN';
}

function canCallerAccessGroup(group: any, caller?: BroadcastGroupCaller): boolean {
  if (isAdminOrApiCaller(caller)) return true;
  if (!group?.restrictedToTeams) return true;
  const uid = String(caller?.userId || '');
  if (!uid) return false;
  if (group.createdBy && String(group.createdBy) === uid) return true;
  return Array.isArray(group.allowedUserIds) && group.allowedUserIds.some((id: any) => String(id) === uid);
}

function normalizeDynamicRulesInput(rawRules: any): {
  match: 'all' | 'any';
  conditions: IDynamicRuleCondition[];
} {
  const match = rawRules?.match === 'any' ? 'any' : 'all';
  const rawConditions = Array.isArray(rawRules?.conditions) ? rawRules.conditions : [];
  const allowedOps = new Set(['equals', 'not_equals', 'contains', 'in', 'exists', 'gt', 'lt']);
  const conditions: IDynamicRuleCondition[] = rawConditions
    .filter((c: any) => c && typeof c.field === 'string' && c.field.trim())
    .map((c: any) => ({
      field: String(c.field).trim(),
      operator: (allowedOps.has(String(c.operator || '').toLowerCase())
        ? String(c.operator).toLowerCase()
        : 'equals') as IDynamicRuleCondition['operator'],
      value: c.value,
    }));
  return { match, conditions };
}

function toValidObjectIds(ids: unknown): mongoose.Types.ObjectId[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  const out: mongoose.Types.ObjectId[] = [];
  for (const raw of ids) {
    const str = String(raw || '').trim();
    if (mongoose.Types.ObjectId.isValid(str) && !seen.has(str)) {
      seen.add(str);
      out.push(new mongoose.Types.ObjectId(str));
    }
  }
  return out;
}

async function computeGroupMemberCount(tenantObjId: mongoose.Types.ObjectId, group: any): Promise<number> {
  if (group.type === 'static') {
    const validIds = toValidObjectIds(group.customerIds);
    if (validIds.length === 0) return 0;
    return Customer.countDocuments({
      _id: { $in: validIds },
      tenantId: tenantObjId,
      isDeleted: { $ne: true },
      optOut: { $ne: true },
    });
  }
  const dynClause = buildBroadcastGroupCustomerQuery(group);
  return Customer.countDocuments({
    tenantId: tenantObjId,
    isDeleted: { $ne: true },
    optOut: { $ne: true },
    ...(Object.keys(dynClause).length > 0 ? { $and: [dynClause] } : {}),
  });
}

export async function listBroadcastGroups(tenantId: string, caller?: BroadcastGroupCaller) {
  const tId = new mongoose.Types.ObjectId(tenantId);
  const query: Record<string, any> = { tenantId: tId };
  if (!isAdminOrApiCaller(caller)) {
    if (caller?.userId && mongoose.Types.ObjectId.isValid(caller.userId)) {
      const uid = new mongoose.Types.ObjectId(caller.userId);
      query.$or = [
        { restrictedToTeams: { $ne: true } },
        { allowedUserIds: uid },
        { createdBy: uid },
      ];
    } else {
      query.restrictedToTeams = { $ne: true };
    }
  }

  const groups = await BroadcastGroup.find(query).sort({ createdAt: -1 }).lean();
  const enriched = await Promise.all(
    groups.map(async (g: any) => ({
      ...g,
      memberCount: await computeGroupMemberCount(tId, g),
    }))
  );
  return enriched;
}

export async function getBroadcastGroupById(
  tenantId: string,
  groupId: string,
  caller?: BroadcastGroupCaller
) {
  if (!mongoose.Types.ObjectId.isValid(groupId)) {
    throw Object.assign(new Error('Invalid broadcast group ID.'), { status: 400 });
  }
  const tId = new mongoose.Types.ObjectId(tenantId);
  const group = await BroadcastGroup.findOne({
    _id: new mongoose.Types.ObjectId(groupId),
    tenantId: tId,
  }).lean();
  if (!group) {
    throw Object.assign(new Error('Broadcast group not found.'), { status: 404 });
  }
  if (!canCallerAccessGroup(group, caller)) {
    throw Object.assign(new Error('Access denied to this broadcast group.'), { status: 403 });
  }
  const memberCount = await computeGroupMemberCount(tId, group);
  return { ...group, memberCount };
}

export async function createBroadcastGroup(
  tenantId: string,
  body: any,
  caller?: BroadcastGroupCaller
) {
  const name = String(body?.name || '').trim();
  if (!name) {
    throw Object.assign(new Error('Broadcast group name is required.'), { status: 400 });
  }
  const tId = new mongoose.Types.ObjectId(tenantId);
  const type = body?.type === 'dynamic' ? 'dynamic' : 'static';
  const rawCustomerIds = toValidObjectIds(body?.customerIds);
  const verifiedCustomers = rawCustomerIds.length
    ? await Customer.find({ _id: { $in: rawCustomerIds }, tenantId: tId, isDeleted: { $ne: true } })
        .select('_id')
        .lean()
    : [];
  const allowedUserIds = toValidObjectIds(body?.allowedUserIds);
  const createdBy =
    caller?.userId && mongoose.Types.ObjectId.isValid(caller.userId)
      ? new mongoose.Types.ObjectId(caller.userId)
      : undefined;

  const group = await BroadcastGroup.create({
    tenantId: tId,
    name: name.slice(0, 160),
    description: String(body?.description || '').trim().slice(0, 500),
    type,
    customerIds: verifiedCustomers.map((c: any) => c._id),
    dynamicRules: normalizeDynamicRulesInput(body?.dynamicRules),
    allowedUserIds,
    restrictedToTeams: Boolean(body?.restrictedToTeams),
    ...(createdBy ? { createdBy } : {}),
  });

  const obj = group.toObject();
  return { ...obj, memberCount: await computeGroupMemberCount(tId, obj) };
}

export async function updateBroadcastGroup(
  tenantId: string,
  groupId: string,
  body: any,
  caller?: BroadcastGroupCaller
) {
  if (!mongoose.Types.ObjectId.isValid(groupId)) {
    throw Object.assign(new Error('Invalid broadcast group ID.'), { status: 400 });
  }
  const tId = new mongoose.Types.ObjectId(tenantId);
  const group = await BroadcastGroup.findOne({ _id: new mongoose.Types.ObjectId(groupId), tenantId: tId });
  if (!group) {
    throw Object.assign(new Error('Broadcast group not found.'), { status: 404 });
  }
  if (!canCallerAccessGroup(group, caller)) {
    throw Object.assign(new Error('Access denied to this broadcast group.'), { status: 403 });
  }

  if (body?.name !== undefined) {
    const trimmed = String(body.name).trim();
    if (!trimmed) throw Object.assign(new Error('Group name cannot be empty.'), { status: 400 });
    group.name = trimmed.slice(0, 160);
  }
  if (body?.description !== undefined) {
    group.description = String(body.description || '').trim().slice(0, 500);
  }
  if (body?.type === 'static' || body?.type === 'dynamic') {
    group.type = body.type;
  }
  if (Array.isArray(body?.customerIds)) {
    const rawIds = toValidObjectIds(body.customerIds);
    const verified = rawIds.length
      ? await Customer.find({ _id: { $in: rawIds }, tenantId: tId, isDeleted: { $ne: true } })
          .select('_id')
          .lean()
      : [];
    group.customerIds = verified.map((c: any) => c._id);
  }
  if (body?.dynamicRules !== undefined) {
    group.dynamicRules = normalizeDynamicRulesInput(body.dynamicRules);
  }
  if (Array.isArray(body?.allowedUserIds)) {
    group.allowedUserIds = toValidObjectIds(body.allowedUserIds);
  }
  if (body?.restrictedToTeams !== undefined) {
    group.restrictedToTeams = Boolean(body.restrictedToTeams);
  }

  await group.save();
  const obj = group.toObject();
  return { ...obj, memberCount: await computeGroupMemberCount(tId, obj) };
}

export async function deleteBroadcastGroup(
  tenantId: string,
  groupId: string,
  caller?: BroadcastGroupCaller
) {
  if (!mongoose.Types.ObjectId.isValid(groupId)) {
    throw Object.assign(new Error('Invalid broadcast group ID.'), { status: 400 });
  }
  const tId = new mongoose.Types.ObjectId(tenantId);
  const group = await BroadcastGroup.findOne({ _id: new mongoose.Types.ObjectId(groupId), tenantId: tId });
  if (!group) {
    throw Object.assign(new Error('Broadcast group not found.'), { status: 404 });
  }
  if (!isAdminOrApiCaller(caller) && String(group.createdBy || '') !== String(caller?.userId || '')) {
    throw Object.assign(new Error('Only group creator or admin can delete this group.'), { status: 403 });
  }
  await BroadcastGroup.deleteOne({ _id: group._id, tenantId: tId });
  return { success: true };
}

export async function addBroadcastGroupMembers(
  tenantId: string,
  groupId: string,
  rawCustomerIds: unknown,
  caller?: BroadcastGroupCaller
) {
  if (!mongoose.Types.ObjectId.isValid(groupId)) {
    throw Object.assign(new Error('Invalid broadcast group ID.'), { status: 400 });
  }
  const tId = new mongoose.Types.ObjectId(tenantId);
  const existing = await BroadcastGroup.findOne({ _id: new mongoose.Types.ObjectId(groupId), tenantId: tId });
  if (!existing) {
    throw Object.assign(new Error('Broadcast group not found.'), { status: 404 });
  }
  if (!canCallerAccessGroup(existing, caller)) {
    throw Object.assign(new Error('Access denied to this broadcast group.'), { status: 403 });
  }

  const candidateIds = toValidObjectIds(Array.isArray(rawCustomerIds) ? rawCustomerIds : [rawCustomerIds]);
  if (candidateIds.length === 0) {
    throw Object.assign(new Error('At least one valid customerId is required.'), { status: 400 });
  }
  const verified = await Customer.find({
    _id: { $in: candidateIds },
    tenantId: tId,
    isDeleted: { $ne: true },
  })
    .select('_id')
    .lean();

  const updated = await BroadcastGroup.findOneAndUpdate(
    { _id: existing._id, tenantId: tId },
    { $addToSet: { customerIds: { $each: verified.map((c: any) => c._id) } } },
    { new: true }
  ).lean();

  return {
    ...updated,
    addedCount: verified.length,
    memberCount: await computeGroupMemberCount(tId, updated),
  };
}

export async function removeBroadcastGroupMembers(
  tenantId: string,
  groupId: string,
  rawCustomerIds: unknown,
  caller?: BroadcastGroupCaller
) {
  if (!mongoose.Types.ObjectId.isValid(groupId)) {
    throw Object.assign(new Error('Invalid broadcast group ID.'), { status: 400 });
  }
  const tId = new mongoose.Types.ObjectId(tenantId);
  const existing = await BroadcastGroup.findOne({ _id: new mongoose.Types.ObjectId(groupId), tenantId: tId });
  if (!existing) {
    throw Object.assign(new Error('Broadcast group not found.'), { status: 404 });
  }
  if (!canCallerAccessGroup(existing, caller)) {
    throw Object.assign(new Error('Access denied to this broadcast group.'), { status: 403 });
  }

  const candidateIds = toValidObjectIds(Array.isArray(rawCustomerIds) ? rawCustomerIds : [rawCustomerIds]);
  if (candidateIds.length === 0) {
    throw Object.assign(new Error('At least one valid customerId is required.'), { status: 400 });
  }

  const updated = await BroadcastGroup.findOneAndUpdate(
    { _id: existing._id, tenantId: tId },
    { $pull: { customerIds: { $in: candidateIds } } },
    { new: true }
  ).lean();

  return {
    ...updated,
    memberCount: await computeGroupMemberCount(tId, updated),
  };
}

export async function updateBroadcastGroupAccess(
  tenantId: string,
  groupId: string,
  access: { restrictedToTeams?: boolean; allowedUserIds?: unknown },
  caller?: BroadcastGroupCaller
) {
  if (!mongoose.Types.ObjectId.isValid(groupId)) {
    throw Object.assign(new Error('Invalid broadcast group ID.'), { status: 400 });
  }
  const tId = new mongoose.Types.ObjectId(tenantId);
  const existing = await BroadcastGroup.findOne({ _id: new mongoose.Types.ObjectId(groupId), tenantId: tId });
  if (!existing) {
    throw Object.assign(new Error('Broadcast group not found.'), { status: 404 });
  }
  if (!isAdminOrApiCaller(caller) && String(existing.createdBy || '') !== String(caller?.userId || '')) {
    throw Object.assign(new Error('Only group creator or admin can modify access controls.'), { status: 403 });
  }

  if (access.restrictedToTeams !== undefined) {
    existing.restrictedToTeams = Boolean(access.restrictedToTeams);
  }
  if (access.allowedUserIds !== undefined) {
    existing.allowedUserIds = toValidObjectIds(access.allowedUserIds);
  }
  await existing.save();

  const obj = existing.toObject();
  return { ...obj, memberCount: await computeGroupMemberCount(tId, obj) };
}
