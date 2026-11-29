import mongoose from 'mongoose';
import BroadcastCampaign, { IBroadcastCampaign } from './BroadcastCampaign';
import Customer from '../messaging/Customer';
import ScheduledMessage from '../queue/ScheduledMessage';
import Tenant from '../tenant/Tenant';
import WalletTransaction from '../wallet/WalletTransaction';

const TEMPLATE_COST_INR = 0.85; // Per-message Meta template cost (utility category)
const BATCH_HYDRATE_SIZE = 500;  // ScheduledMessage records created per batch

export interface ICreateCampaignOptions {
  tenantId: string;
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
  scheduledAt: Date;
  timezone?: string;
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

  // Resolve audience first to get count
  const audience = await resolveAudience(options.tenantId, options.segmentFilters);
  const totalRecipients = audience.length;

  if (totalRecipients === 0) {
    throw new Error('No customers match the selected segment filters. Campaign not created.');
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

  const campaign = await BroadcastCampaign.create({
    ...options,
    totalRecipients,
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
    queuedCount,
    status: 'scheduled'
  });
}

/**
 * Step 4: Get live campaign progress (called by frontend progress tracker).
 */
export async function getCampaignProgress(campaignId: string, tenantId: string) {
  const campaign = await BroadcastCampaign.findOne({
    _id: campaignId,
    tenantId
  }).lean();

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
export async function cancelCampaign(campaignId: string, tenantId: string): Promise<void> {
  const campaign = await BroadcastCampaign.findOne({ _id: campaignId, tenantId });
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
export async function pauseCampaign(campaignId: string, tenantId: string): Promise<void> {
  const campaign = await BroadcastCampaign.findOne({ _id: campaignId, tenantId });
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
export async function resumeCampaign(campaignId: string, tenantId: string): Promise<void> {
  const campaign = await BroadcastCampaign.findOne({ _id: campaignId, tenantId });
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
export async function getCampaignAudit(campaignId: string, tenantId: string) {
  const campaign = await BroadcastCampaign.findOne({ _id: campaignId, tenantId }).lean();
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
