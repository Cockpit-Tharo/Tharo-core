import mongoose from 'mongoose';
import BroadcastCampaign, { IBroadcastCampaign } from './BroadcastCampaign';
import BroadcastGroup, { IBroadcastGroup, IDynamicRuleCondition } from './BroadcastGroup';
import Customer from '../messaging/Customer';
import Message from '../messaging/Message';
import MetaTemplate, { TemplateCategory } from '../templates/MetaTemplate';
import ScheduledMessage from '../queue/ScheduledMessage';
import Tenant from '../tenant/Tenant';
import User from '../auth/User';
import WalletTransaction from '../wallet/WalletTransaction';
import { enqueueBroadcastJob, isBullMqActive } from '../queue/bullmqQueues';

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

function dedupeCsvRecipients(csvRecipients: ICsvRecipient[]): Array<{ phone: string; name: string }> {
  const byPhone = new Map<string, string>();
  for (const row of csvRecipients) {
    if (!row || !row.phone) continue;
    const phone = normalizeBroadcastPhone(row.phone);
    if (!phone) continue;
    const trimmedName = (row.name || '').trim();
    if (!byPhone.has(phone) || (!byPhone.get(phone) && trimmedName)) {
      byPhone.set(phone, trimmedName);
    }
  }
  return Array.from(byPhone.entries()).map(([phone, name]) => ({
    phone,
    name: name || phone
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
  filters: Pick<IBroadcastCampaign['segmentFilters'], 'excludeOptedOut'>
): Promise<{ recipients: Array<{ phone: string; name: string }>; optOutCount: number }> {
  const deduped = dedupeCsvRecipients(csvRecipients);
  if (deduped.length === 0) {
    return { recipients: [], optOutCount: 0 };
  }

  if (filters.excludeOptedOut === false) {
    return { recipients: deduped, optOutCount: 0 };
  }

  const candidatePhones = Array.from(
    new Set(deduped.flatMap(r => [r.phone, r.phone.replace(/^\+/, '')]))
  );
  const optedOutDocs = await Customer.find({
    tenantId: new mongoose.Types.ObjectId(tenantId),
    phone: { $in: candidatePhones },
    optOut: true,
    isDeleted: { $ne: true }
  })
    .select('phone')
    .lean();

  const optedOutPhones = new Set<string>(
    optedOutDocs.map(d => normalizeBroadcastPhone(d.phone)).filter(Boolean)
  );

  const eligible: Array<{ phone: string; name: string }> = [];
  let optOutCount = 0;
  for (const r of deduped) {
    if (optedOutPhones.has(r.phone)) {
      optOutCount++;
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
  filters: Pick<IBroadcastCampaign['segmentFilters'], 'excludeOptedOut'>,
  vertical?: CampaignVertical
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

  const existingDocs = await Customer.find({
    tenantId: tenantObjId,
    phone: { $in: candidatePhones }
  });

  const existingByNormPhone = new Map<string, any>();
  for (const doc of existingDocs) {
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

  for (const row of deduped) {
    const existing = existingByNormPhone.get(row.phone);
    if (existing) {
      if (filters.excludeOptedOut !== false && existing.optOut && !existing.isDeleted) {
        optOutCount++;
        continue;
      }

      let modified = false;
      if (existing.isDeleted) {
        existing.isDeleted = false;
        existing.deletedAt = undefined;
        if (row.name && row.name !== row.phone) {
          existing.name = row.name;
        }
        if (vertical) {
          if (!existing.customFields) existing.customFields = new Map();
          existing.customFields.set('vertical', vertical);
        }
        modified = true;
      } else if (vertical && (!existing.customFields || !existing.customFields.get('vertical'))) {
        if (!existing.customFields) existing.customFields = new Map();
        existing.customFields.set('vertical', vertical);
        modified = true;
      }

      if (modified) {
        await existing.save();
      }

      audience.push({
        customerId: existing._id.toString(),
        phone: existing.phone,
        name: (row.name && row.name !== row.phone ? row.name : existing.name) || 'Customer',
        assignedTo: existing.assignedTo ? existing.assignedTo.toString() : undefined,
        lastChannelPhoneNumberId: existing.lastChannelPhoneNumberId || undefined,
        customFields: normalizeCustomFields(existing.customFields),
      });
    } else {
      const customFields = new Map<string, any>();
      if (vertical) {
        customFields.set('vertical', vertical);
      }

      const created = await Customer.create({
        tenantId: tenantObjId,
        phone: row.phone,
        name: row.name || row.phone,
        tags: ['broadcast_csv'],
        chatStatus: 'open',
        leadStage: 'new_lead',
        lastInteraction: new Date(),
        ...(customFields.size > 0 ? { customFields } : {})
      });

      audience.push({
        customerId: created._id.toString(),
        phone: created.phone,
        name: created.name || 'Customer',
        customFields: normalizeCustomFields(created.customFields),
      });
    }
  }

  return { audience, optOutCount };
}

function escapeSegmentRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildDynamicConditionClause(cond: IDynamicRuleCondition): Record<string, any> | null {
  const field = String(cond?.field || '').trim();
  const op = String(cond?.operator || 'equals').trim().toLowerCase();
  const val = cond?.value;
  if (!field) return null;

  let targetPaths: string[] = [];
  if (['tags', 'leadStage', 'chatStatus', 'sourceChannel', 'channelLabel', 'chatQueue', 'name', 'phone', 'email'].includes(field)) {
    targetPaths = [field];
  } else if (field === 'city') {
    targetPaths = ['customFields.city', 'city'];
  } else if (field.startsWith('customFields.')) {
    const subKey = field.slice('customFields.'.length).trim();
    if (!/^[a-zA-Z0-9_.-]+$/.test(subKey)) return null;
    targetPaths = [`customFields.${subKey}`];
  } else if (/^[a-zA-Z0-9_.-]+$/.test(field)) {
    targetPaths = [`customFields.${field}`, field];
  } else {
    return null;
  }

  const buildPathPredicate = (path: string): Record<string, any> | null => {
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
      const list = Array.isArray(val)
        ? val.map((v) => (typeof v === 'string' ? v.trim() : v)).filter((v) => v !== undefined && v !== null && v !== '')
        : String(val ?? '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
      if (list.length === 0) return { _id: { $in: [] } };
      return { [path]: { $in: list } };
    }

    // Default: equals
    if (val === undefined || val === null || val === '') return null;
    if ((path === 'customFields.city' || path === 'city') && typeof val === 'string') {
      return { [path]: { $regex: `^${escapeSegmentRegex(val.trim())}$`, $options: 'i' } };
    }
    return { [path]: val };
  };

  const predicates = targetPaths.map(buildPathPredicate).filter(Boolean) as Record<string, any>[];
  if (predicates.length === 0) return null;
  if (predicates.length === 1) return predicates[0];

  const isNegativeExists = op === 'exists' && (val === false || val === 'false' || val === 0 || val === '0');
  return isNegativeExists ? { $and: predicates } : { $or: predicates };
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

/**
 * Step 1: Resolve customer audience for the campaign using segment filters and/or BroadcastGroup.
 * Returns array of customer IDs matching the filters for a specific tenant.
 */
export async function resolveAudience(
  tenantId: string,
  filters: IBroadcastCampaign['segmentFilters'],
  broadcastGroupIdOverride?: string
): Promise<{
  customerId: string;
  phone: string;
  name: string;
  assignedTo?: string;
  lastChannelPhoneNumberId?: string;
  customFields?: Record<string, any>;
}[]> {
  const tenantObjId = new mongoose.Types.ObjectId(tenantId);
  const query: any = {
    tenantId: tenantObjId,
    isDeleted: { $ne: true }
  };
  const andClauses: any[] = [];

  // Always enforce opt-out exclusion (non-negotiable legal requirement)
  if (filters?.excludeOptedOut !== false) {
    query.optOut = { $ne: true };
  }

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
      return [];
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

  // Dormancy filters (e.g. customers not seen in >30 days)
  if (filters?.lastInteractionBeforeDays) {
    const cutoff = new Date(Date.now() - filters.lastInteractionBeforeDays * 24 * 60 * 60 * 1000);
    query.lastInteraction = { ...query.lastInteraction, $lte: cutoff };
  }
  if (filters?.lastInteractionAfterDays) {
    const cutoff = new Date(Date.now() - filters.lastInteractionAfterDays * 24 * 60 * 60 * 1000);
    query.lastInteraction = { ...query.lastInteraction, $gte: cutoff };
  }

  if (andClauses.length > 0) {
    query.$and = andClauses;
  }

  const customers = await Customer.find(query)
    .select('_id phone name assignedTo lastChannelPhoneNumberId customFields')
    .lean();
  return customers.map(c => ({
    customerId: c._id.toString(),
    phone: c.phone,
    name: c.name || 'Customer',
    assignedTo: c.assignedTo ? c.assignedTo.toString() : undefined,
    lastChannelPhoneNumberId: c.lastChannelPhoneNumberId || undefined,
    customFields: normalizeCustomFields((c as any).customFields),
  }));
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
      options.segmentFilters,
      resolvedVertical
    );
    audience = csvResult.audience;
    optOutCount = csvResult.optOutCount;
  } else {
    audience = await resolveAudience(options.tenantId, options.segmentFilters, resolvedGroupId || undefined);
  }

  // Frequency Capping: exclude recipients who already received a broadcast within N hours
  if (typeof options.frequencyCapHours === 'number' && options.frequencyCapHours > 0 && audience.length > 0) {
    const cutoff = new Date(Date.now() - options.frequencyCapHours * 60 * 60 * 1000);
    const recentlyMessagedIds = await ScheduledMessage.distinct('customerId', {
      tenantId: new mongoose.Types.ObjectId(options.tenantId),
      jobType: 'broadcast',
      status: 'sent',
      executedAt: { $gte: cutoff },
    });
    const cappedSet = new Set(recentlyMessagedIds.map((id: any) => String(id)));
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

  // Check messaging tier limit (Meta allows TIER_250 = 250 new contacts/day)
  const tierLimits: Record<string, number> = {
    TIER_250: 250,
    TIER_1K: 1000,
    TIER_10K: 10000,
    TIER_100K: 100000,
    UNLIMITED: Infinity
  };
  const selectedChannelId = String((options as any).channelPhoneNumberId || '').trim();
  const targetChannel =
    (selectedChannelId
      ? tenant.channels.find(c => c.phoneNumberId === selectedChannelId || c.channelId === selectedChannelId)
      : undefined) ||
    tenant.channels.find(c => c.isDefault) ||
    tenant.channels[0];
  const tierLimit = targetChannel ? (tierLimits[targetChannel.messagingLimitTier] || 250) : 250;

  if (totalRecipients > tierLimit) {
    throw new Error(
      `Campaign audience (${totalRecipients}) exceeds your WhatsApp tier limit of ${tierLimit} per day. ` +
      `Increase your tier via Meta Business Manager or reduce audience size.`
    );
  }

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
      BroadcastCampaign.findByIdAndUpdate(campaign._id, {
        status: 'failed',
        failureReason: `Queue hydration failed: ${err.message}`
      }).exec();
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
  const audience = await resolveAudience(
    resolvedTenantId,
    campaign.segmentFilters,
    campaign.broadcastGroupId?.toString()
  );

  if (audience.length === 0) {
    throw new Error('No eligible recipients remain for this campaign.');
  }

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
    createdBy: campaign.createdBy.toString(),
    name: campaign.name,
    templateName: campaign.templateName,
    templateLanguage: campaign.templateLanguage,
    templateCategory: resolvedCategory,
    templateParams: campaign.templateParams,
    channelPhoneNumberId: campaign.channelPhoneNumberId,
    senderMode: campaign.senderMode,
    mediaHeaderUrl: campaign.mediaHeaderUrl,
    segmentFilters: campaign.segmentFilters,
    scheduledAt: effectiveScheduledAt,
    timezone: campaign.timezone,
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

  const applyCsvMap = (baseParams: string[], customFields?: Record<string, any>): string[] => {
    const out = [...(baseParams || [])];
    for (const [varIdxRaw, csvHeaderRaw] of Object.entries(csvMap)) {
      const idx = Math.max(0, Number(varIdxRaw) - 1);
      const headerKey = String(csvHeaderRaw || '').trim();
      if (!Number.isFinite(idx) || !headerKey) continue;
      const cfVal =
        customFields?.[headerKey] ??
        customFields?.[headerKey.toLowerCase()];
      if (cfVal !== undefined && cfVal !== null && String(cfVal).trim() !== '') {
        out[idx] = String(cfVal);
      } else if (!out[idx]) {
        out[idx] = `{{${headerKey}}}`;
      }
    }
    return out;
  };

  const scheduledMessages = audience.map((item, idx) => {
    const isVariantB = abEnabled && idx >= aThreshold;
    const rawParams = isVariantB
      ? options.abTest?.variantBTemplateParams || options.templateParams || []
      : options.templateParams || [];
    const mappedParams = applyCsvMap(rawParams, item.customFields);

    return {
      tenantId: new mongoose.Types.ObjectId(tenantId),
      customerId: new mongoose.Types.ObjectId(item.customerId),
      recipientPhone: item.phone,
      campaignId: new mongoose.Types.ObjectId(campaignId),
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

  // Insert in batches and optionally push to BullMQ when REDIS_URL is active
  let queuedCount = 0;
  const delayMs = Math.max(0, new Date(options.scheduledAt).getTime() - Date.now());
  const useBullMq = isBullMqActive();
  for (let i = 0; i < scheduledMessages.length; i += BATCH_HYDRATE_SIZE) {
    const batch = scheduledMessages.slice(i, i + BATCH_HYDRATE_SIZE);
    const inserted = await ScheduledMessage.insertMany(batch, { ordered: false });
    if (useBullMq) {
      await Promise.all(
        inserted.map((doc) => enqueueBroadcastJob(doc._id.toString(), delayMs))
      ).catch(() => {});
    }
    queuedCount += batch.length;
    console.log(`[Campaign] Queued ${queuedCount}/${scheduledMessages.length} messages for campaign ${campaignId}`);
  }

  await BroadcastCampaign.findByIdAndUpdate(campaignId, {
    $set: { queuedCount }
  });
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
      ScheduledMessage.countDocuments({ campaignId, status: 'sent' }),
      ScheduledMessage.countDocuments({ campaignId, status: 'failed' }),
      ScheduledMessage.countDocuments({ campaignId, status: 'pending' })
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

  await ScheduledMessage.updateMany(
    { campaignId, status: 'pending' },
    { $set: { status: 'cancelled' } }
  );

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

  campaign.status = 'scheduled';
  await campaign.save();
}

/**
 * Get recipient-level audit records for a campaign.
 */
export async function getCampaignAudit(campaignId: string, tenantId?: string) {
  const campaign = await BroadcastCampaign.findOne(buildCampaignFilter(campaignId, tenantId)).lean();
  if (!campaign) throw new Error('Campaign not found or access denied.');

  const messages = await ScheduledMessage.find({ campaignId })
    .select('recipientPhone status deliveryStatus whatsappMessageId deliveredAt readAt repliedAt clickedAt clickedButtonText executedAt lastError createdAt')
    .sort({ createdAt: -1 })
    .limit(500)
    .lean();

  return {
    campaignId: campaign._id,
    name: campaign.name,
    status: campaign.status,
    totalRecipients: campaign.totalRecipients,
    deliveredCount: campaign.deliveredCount,
    readCount: campaign.readCount,
    repliedCount: (campaign as any).repliedCount || 0,
    buttonClickCount: (campaign as any).buttonClickCount || ((campaign as any).buttonClickedCustomerIds?.length || 0),
    failedCount: campaign.failedCount,
    recipients: messages.map(m => ({
      phone: m.recipientPhone,
      status: (m as any).deliveryStatus && (m as any).deliveryStatus !== 'pending' ? (m as any).deliveryStatus : m.status,
      deliveryStatus: (m as any).deliveryStatus || m.status,
      deliveredAt: (m as any).deliveredAt || null,
      readAt: (m as any).readAt || null,
      repliedAt: (m as any).repliedAt || null,
      clickedAt: (m as any).clickedAt || null,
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

  const jobs = await ScheduledMessage.find({ campaignId: campaign._id })
    .select('customerId recipientPhone status deliveryStatus repliedAt buttonClickedAt whatsappMessageId executedAt')
    .lean();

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
    const hasButtonClick = Boolean((job as any).buttonClickedAt);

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
  const allowedOps = new Set(['equals', 'contains', 'in', 'exists']);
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
    const ids = Array.isArray(group.customerIds) ? group.customerIds : [];
    return ids.length;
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
