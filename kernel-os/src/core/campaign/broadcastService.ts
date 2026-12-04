import mongoose from 'mongoose';
import BroadcastCampaign, { IBroadcastCampaign } from './BroadcastCampaign';
import Customer from '../messaging/Customer';
import ScheduledMessage from '../queue/ScheduledMessage';
import Tenant from '../tenant/Tenant';
import WalletTransaction from '../wallet/WalletTransaction';

const TEMPLATE_COST_INR = 0.85; // Per-message Meta template cost (utility category)
const BATCH_HYDRATE_SIZE = 500;  // ScheduledMessage records created per batch

export type CampaignVertical = 'dental' | 'salon' | 'developer_os' | 'broker_os';

export interface ICsvRecipient {
  phone: string;
  name?: string;
}

export interface ICreateCampaignOptions {
  tenantId: string;
  vertical?: CampaignVertical;
  createdBy: string;
  name: string;
  description?: string;
  templateName: string;
  templateLanguage?: string;
  templateParams?: string[];
  channelPhoneNumberId?: string;
  mediaHeaderUrl?: string;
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
): Promise<{ audience: { customerId: string; phone: string; name: string }[]; optOutCount: number }> {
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

  const audience: { customerId: string; phone: string; name: string }[] = [];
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
        name: (row.name && row.name !== row.phone ? row.name : existing.name) || 'Customer'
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
        name: created.name || 'Customer'
      });
    }
  }

  return { audience, optOutCount };
}

/**
 * Step 1: Resolve customer audience for the campaign using segment filters.
 * Returns array of customer IDs matching the filters for a specific tenant.
 */
export async function resolveAudience(
  tenantId: string,
  filters: IBroadcastCampaign['segmentFilters']
): Promise<{ customerId: string; phone: string; name: string }[]> {
  const query: any = {
    tenantId: new mongoose.Types.ObjectId(tenantId),
    isDeleted: { $ne: true }
  };

  // Always enforce opt-out exclusion (non-negotiable legal requirement)
  if (filters.excludeOptedOut !== false) {
    query.optOut = { $ne: true };
  }

  if (filters.customerIds && filters.customerIds.length > 0) {
    const validIds = filters.customerIds
      .filter(id => mongoose.Types.ObjectId.isValid(id))
      .map(id => new mongoose.Types.ObjectId(id));
    query._id = { $in: validIds };
  }

  if (filters.tags && filters.tags.length > 0) {
    query.tags = { $in: filters.tags };
  }

  if (filters.leadStages && filters.leadStages.length > 0) {
    query.leadStage = { $in: filters.leadStages };
  }

  if (filters.chatStatus && filters.chatStatus.length > 0) {
    query.chatStatus = { $in: filters.chatStatus };
  }

  if (filters.channelLabel) {
    query.channelLabel = filters.channelLabel;
  }

  // Dormancy filters (e.g. customers not seen in >30 days)
  if (filters.lastInteractionBeforeDays) {
    const cutoff = new Date(Date.now() - filters.lastInteractionBeforeDays * 24 * 60 * 60 * 1000);
    query.lastInteraction = { ...query.lastInteraction, $lte: cutoff };
  }
  if (filters.lastInteractionAfterDays) {
    const cutoff = new Date(Date.now() - filters.lastInteractionAfterDays * 24 * 60 * 60 * 1000);
    query.lastInteraction = { ...query.lastInteraction, $gte: cutoff };
  }

  const customers = await Customer.find(query).select('_id phone name').lean();
  return customers.map(c => ({
    customerId: c._id.toString(),
    phone: c.phone,
    name: c.name || 'Customer'
  }));
}

/**
 * Step 2: Create campaign record + pre-flight wallet check.
 */
export async function createCampaign(options: ICreateCampaignOptions): Promise<IBroadcastCampaign> {
  const tenant = await Tenant.findById(options.tenantId);
  if (!tenant) throw new Error(`Tenant not found: ${options.tenantId}`);
  if (tenant.billingStatus !== 'active') {
    throw new Error(`Cannot create campaign: tenant billing status is "${tenant.billingStatus}".`);
  }

  const resolvedVertical = options.vertical || normalizeCampaignVertical(options.domainContext?.industry);
  const hasCsvRecipients = Array.isArray(options.csvRecipients) && options.csvRecipients.length > 0;

  // Resolve audience first to get count (supports explicit CSV upload or CRM segment query)
  let audience: { customerId: string; phone: string; name: string }[] = [];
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
    audience = await resolveAudience(options.tenantId, options.segmentFilters);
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
  const defaultChannel = tenant.channels.find(c => c.isDefault) || tenant.channels[0];
  const tierLimit = defaultChannel ? (tierLimits[defaultChannel.messagingLimitTier] || 250) : 250;

  if (totalRecipients > tierLimit) {
    throw new Error(
      `Campaign audience (${totalRecipients}) exceeds your WhatsApp tier limit of ${tierLimit} per day. ` +
      `Increase your tier via Meta Business Manager or reduce audience size.`
    );
  }

  // Estimated Meta direct spend (paid to Meta Business Manager, never debited from Tharo credits)
  const estimatedCost = totalRecipients * TEMPLATE_COST_INR;
  const currentBalance = tenant.wallet?.balance ?? 0;
  const walletSufficient = true;

  const { csvRecipients: _csvRecipients, ...campaignFields } = options;

  const campaign = await BroadcastCampaign.create({
    ...campaignFields,
    ...(resolvedVertical ? { vertical: resolvedVertical } : {}),
    totalRecipients,
    optOutCount,
    estimatedCost,
    walletBalanceAtCreation: currentBalance,
    walletSufficientAtCreation: walletSufficient,
    status: 'scheduled'
  });

  // Async: Hydrate ScheduledMessage records in batches (non-blocking, uses the ticker)
  hydrateCampaignQueue(campaign._id.toString(), options.tenantId, audience, options).catch(err => {
    console.error(`[Campaign] Failed to hydrate queue for campaign ${campaign._id}:`, err.message);
    BroadcastCampaign.findByIdAndUpdate(campaign._id, { 
      status: 'failed', 
      failureReason: `Queue hydration failed: ${err.message}` 
    }).exec();
  });

  return campaign;
}

function personalizeParams(params: string[] | undefined, name: string, phone: string): string[] {
  const base = params || [];
  const fullName = name.trim() || 'Customer';
  const firstName = fullName.split(/\s+/)[0] || fullName;
  return base.map(p =>
    p
      .replace(/\{\{\s*name\s*\}\}/gi, fullName)
      .replace(/\{\{\s*first_name\s*\}\}/gi, firstName)
      .replace(/\{\{\s*phone\s*\}\}/gi, phone)
  );
}

/**
 * Step 3: Hydrate ScheduledMessage records for all recipients (batched to avoid memory spikes).
 */
async function hydrateCampaignQueue(
  campaignId: string,
  tenantId: string,
  audience: { customerId: string; phone: string; name: string }[],
  options: ICreateCampaignOptions
): Promise<void> {
  const mediaUrl = options.mediaHeaderUrl?.trim() || undefined;
  const scheduledMessages = audience.map(({ customerId, phone, name }) => ({
    tenantId: new mongoose.Types.ObjectId(tenantId),
    customerId: new mongoose.Types.ObjectId(customerId),
    recipientPhone: phone,
    campaignId: new mongoose.Types.ObjectId(campaignId),
    channelPhoneNumberId: options.channelPhoneNumberId,
    jobType: 'broadcast' as const,
    scheduledAt: options.scheduledAt,
    payload: {
      templateName: options.templateName,
      templateLanguage: options.templateLanguage || 'en',
      components: personalizeParams(options.templateParams, name, phone),
      ...(mediaUrl ? { mediaUrl } : {}),
    },
    status: 'pending' as const,
  }));

  // Insert in batches
  let queuedCount = 0;
  for (let i = 0; i < scheduledMessages.length; i += BATCH_HYDRATE_SIZE) {
    const batch = scheduledMessages.slice(i, i + BATCH_HYDRATE_SIZE);
    await ScheduledMessage.insertMany(batch, { ordered: false });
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

  if (['completed', 'failed', 'cancelled'].includes(campaign.status)) {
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
    .select('recipientPhone status executedAt lastError createdAt')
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
    failedCount: campaign.failedCount,
    recipients: messages.map(m => ({
      phone: m.recipientPhone,
      status: m.status,
      error: m.lastError || null,
      timestamp: m.executedAt || m.createdAt
    }))
  };
}
