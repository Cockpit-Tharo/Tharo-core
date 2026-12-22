import axios from 'axios';
import { Types } from 'mongoose';
import Tenant, { ITenant, invalidateTenantCache } from '../tenant/Tenant';
import { resolveChannelAccessToken } from '../security/secretCrypto';
import Message from './Message';
import { broadcastRealtimeEvent } from '../events/pusherService';
import { dispatchOutboundWebhook } from '../webhook/outboundWebhookService';

const GRAPH_VERSION = process.env.META_GRAPH_API_VERSION || 'v24.0';
const META_BILLING_HUB_URL = 'https://business.facebook.com/billing_hub/accounts';
const MONTH_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Indicative India Per-Message Pricing (PMP) reference rates for instant webhook telemetry
 * between Meta Manager Graph API syncs. Actual charges are settled directly between the tenant
 * and Meta via Meta Business Manager.
 */
const INDIA_PMP_ESTIMATE_INR: Record<string, number> = {
  marketing: 0.78,
  utility: 0.115,
  authentication: 0.115,
  authentication_international: 2.3,
  service: 0,
  referral_conversion: 0
};

export interface MetaWebhookPricingPayload {
  billable?: boolean;
  pricing_model?: string;
  category?: string;
  type?: string;
  subtype?: string;
}

export interface MetaWebhookConversationPayload {
  id?: string;
  origin?: {
    type?: string;
  };
}

export interface MetaBillingSummaryResponse {
  mode: 'direct_to_meta';
  paymentStatus: 'active' | 'payment_issue' | 'unknown';
  lastPaymentIssueCode?: number;
  lastPaymentIssueMessage?: string;
  lastPaymentIssueAt?: Date;
  cycleStartAt: Date;
  cycleBillableCount: number;
  cycleFreeTierCount: number;
  cycleCategoryCounts: {
    marketing: number;
    utility: number;
    authentication: number;
    service: number;
  };
  estimatedSpendInr: number;
  syncedSpendAmount?: number;
  syncedCurrency: string;
  syncedVolume?: number;
  syncedCategoryBreakdown: Array<{
    category: string;
    pricingType: string;
    volume: number;
    cost: number;
  }>;
  lastSyncedAt?: Date;
  lastWebhookAt?: Date;
  billingHubUrl: string;
  smartSavings?: {
    savedInr: number;
    freeServiceConversations: number;
    ctwaFreeConversations: number;
    attributedRevenueInr: number;
    paymentsCollectedCount: number;
    bookingsConvertedCount: number;
  };
}

export function getMetaBillingSummary(tenant: ITenant): MetaBillingSummaryResponse {
  const mb = tenant.metaBilling;
  const stats = (tenant as any).metaBillingStats || {};
  return {
    mode: 'direct_to_meta',
    paymentStatus: mb?.paymentStatus || 'active',
    lastPaymentIssueCode: mb?.lastPaymentIssueCode,
    lastPaymentIssueMessage: mb?.lastPaymentIssueMessage,
    lastPaymentIssueAt: mb?.lastPaymentIssueAt,
    cycleStartAt: mb?.cycleStartAt || new Date(),
    cycleBillableCount: Math.max(0, Number(mb?.cycleBillableCount || 0)),
    cycleFreeTierCount: Math.max(0, Number(mb?.cycleFreeTierCount || 0)),
    cycleCategoryCounts: {
      marketing: Math.max(0, Number(mb?.cycleCategoryCounts?.marketing || 0)),
      utility: Math.max(0, Number(mb?.cycleCategoryCounts?.utility || 0)),
      authentication: Math.max(0, Number(mb?.cycleCategoryCounts?.authentication || 0)),
      service: Math.max(0, Number(mb?.cycleCategoryCounts?.service || 0))
    },
    estimatedSpendInr: Number((mb?.estimatedSpendInr || 0).toFixed(2)),
    syncedSpendAmount: typeof mb?.syncedSpendAmount === 'number' ? Number(mb.syncedSpendAmount.toFixed(2)) : undefined,
    syncedCurrency: mb?.syncedCurrency || 'INR',
    syncedVolume: typeof mb?.syncedVolume === 'number' ? mb.syncedVolume : undefined,
    syncedCategoryBreakdown: Array.isArray(mb?.syncedCategoryBreakdown) ? mb.syncedCategoryBreakdown : [],
    lastSyncedAt: mb?.lastSyncedAt,
    lastWebhookAt: mb?.lastWebhookAt,
    billingHubUrl: META_BILLING_HUB_URL,
    smartSavings: {
      savedInr: Number(Number(stats.savedInr || 0).toFixed(2)),
      freeServiceConversations: Math.max(0, Number(stats.freeServiceConversations || 0)),
      ctwaFreeConversations: Math.max(0, Number(stats.ctwaFreeConversations || 0)),
      attributedRevenueInr: Number(Number(stats.attributedRevenueInr || 0).toFixed(2)),
      paymentsCollectedCount: Math.max(0, Number(stats.paymentsCollectedCount || 0)),
      bookingsConvertedCount: Math.max(0, Number(stats.bookingsConvertedCount || 0)),
    },
  };
}

/**
 * Records cumulative cost savings achieved by routing inside Meta's
 * 24-hour free service window (₹0.115 saved) or 72-hour CTWA entry point (₹0.78 saved).
 */
export async function recordSmartSavings(
  tenantId: string | Types.ObjectId,
  kind: 'free_service' | 'ctwa_72h',
  savedInr: number
): Promise<void> {
  const tid = typeof tenantId === 'string' ? tenantId : tenantId.toString();
  const safeSaved = Math.max(0, Number(savedInr || 0));
  if (!tid || safeSaved <= 0) return;

  const updatedTenant = await Tenant.findByIdAndUpdate(
    tid,
    {
      $inc: {
        'metaBillingStats.savedInr': Number(safeSaved.toFixed(3)),
        ...(kind === 'ctwa_72h'
          ? { 'metaBillingStats.ctwaFreeConversations': 1 }
          : { 'metaBillingStats.freeServiceConversations': 1 }),
      },
      $set: { 'metaBillingStats.updatedAt': new Date() },
    },
    { new: true }
  );
  if (updatedTenant) {
    await invalidateTenantCache(updatedTenant);
  }
}

function normalizeCategoryBucket(rawCategory?: string): 'marketing' | 'utility' | 'authentication' | 'service' {
  const c = (rawCategory || '').toLowerCase();
  if (c === 'marketing') return 'marketing';
  if (c === 'utility') return 'utility';
  if (c.startsWith('authentication')) return 'authentication';
  return 'service';
}

/**
 * Idempotently records Meta's `statuses[].pricing` webhook payload on the outbound Message
 * and updates the tenant's real-time Meta Direct Spend counters.
 */
export async function recordMetaWebhookPricing(params: {
  tenantId: string | Types.ObjectId;
  messageId: string | Types.ObjectId;
  pricing?: MetaWebhookPricingPayload;
  conversation?: MetaWebhookConversationPayload;
}): Promise<{ recorded: boolean; estimatedCostInr: number }> {
  const { tenantId, messageId, pricing, conversation } = params;
  if (!pricing) {
    return { recorded: false, estimatedCostInr: 0 };
  }

  const rawCategory = (pricing.category || conversation?.origin?.type || 'service').toLowerCase();
  const billable = Boolean(pricing.billable);
  const pricingType = String(pricing.type || pricing.subtype || (billable ? 'regular' : 'free_tier'));
  const isFree = !billable || pricingType === 'free_tier' || pricingType === 'free_entry_point' || rawCategory === 'referral_conversion';
  // Effective Oct 1, 2026: billable service messages beyond 1,000/month are billed at the Utility rate
  const effectiveCategory = rawCategory === 'service' && !isFree ? 'utility' : rawCategory;
  const estInr = isFree ? 0 : (INDIA_PMP_ESTIMATE_INR[effectiveCategory] ?? INDIA_PMP_ESTIMATE_INR.utility);
  const bucket = normalizeCategoryBucket(rawCategory);
  const now = new Date();

  // Claim once per unique delivered message so duplicate delivered/read webhooks never double-count
  const claimed = await Message.findOneAndUpdate(
    {
      _id: messageId,
      tenantId,
      'metaPricing.recordedAt': { $exists: false }
    },
    {
      $set: {
        metaPricing: {
          billable,
          pricingModel: String(pricing.pricing_model || 'PMP'),
          category: rawCategory,
          pricingType,
          conversationId: conversation?.id,
          conversationOriginType: conversation?.origin?.type,
          estimatedCostInr: estInr,
          recordedAt: now
        }
      }
    },
    { new: true }
  );

  if (!claimed) {
    return { recorded: false, estimatedCostInr: 0 };
  }

  // Ensure monthly cycle reset if needed, then atomically increment category counts & estimate
  const tenantDoc = await Tenant.findById(tenantId);
  if (tenantDoc) {
    const cycleStart = tenantDoc.metaBilling?.cycleStartAt ? new Date(tenantDoc.metaBilling.cycleStartAt).getTime() : 0;
    if (!cycleStart || now.getTime() - cycleStart >= MONTH_MS) {
      await Tenant.updateOne(
        { _id: tenantId },
        {
          $set: {
            'metaBilling.mode': 'direct_to_meta',
            'metaBilling.cycleStartAt': now,
            'metaBilling.cycleBillableCount': 0,
            'metaBilling.cycleFreeTierCount': 0,
            'metaBilling.cycleCategoryCounts': {
              marketing: 0,
              utility: 0,
              authentication: 0,
              service: 0
            },
            'metaBilling.estimatedSpendInr': 0
          }
        }
      );
    }

    await Tenant.updateOne(
      { _id: tenantId },
      {
        $set: {
          'metaBilling.mode': 'direct_to_meta',
          'metaBilling.paymentStatus': 'active',
          'metaBilling.lastWebhookAt': now
        },
        $inc: {
          'metaBilling.cycleBillableCount': isFree ? 0 : 1,
          'metaBilling.cycleFreeTierCount': isFree ? 1 : 0,
          [`metaBilling.cycleCategoryCounts.${bucket}`]: 1,
          'metaBilling.estimatedSpendInr': estInr
        }
      }
    );

    await invalidateTenantCache(tenantDoc);
  }

  if (!isFree && estInr > 0) {
    void dispatchOutboundWebhook(String(tenantId), 'CONVERSATION_COST_DEDUCTED', {
      messageId: String(messageId),
      whatsappMessageId: claimed.whatsappMessageId,
      customerId: claimed.customerId ? String(claimed.customerId) : undefined,
      category: rawCategory,
      effectiveCategory,
      pricingModel: String(pricing.pricing_model || 'PMP'),
      pricingType,
      conversationId: conversation?.id,
      conversationOriginType: conversation?.origin?.type,
      estimatedCostInr: estInr,
      currency: 'INR',
      recordedAt: now.toISOString(),
    }).catch((err) => {
      console.warn('[MetaBilling] CONVERSATION_COST_DEDUCTED webhook error:', err?.message || err);
    });
  }

  return { recorded: true, estimatedCostInr: estInr };
}

/**
 * Flags a Meta Business Manager payment failure (e.g. Meta error 131042 or account_update PAYMENT_ISSUE)
 * without altering any Tharo prepaid wallet balance.
 */
export async function recordMetaWebhookPaymentIssue(params: {
  tenantId: string | Types.ObjectId;
  code?: number;
  message: string;
}): Promise<void> {
  const { tenantId, code, message } = params;
  const now = new Date();
  const tenant = await Tenant.findByIdAndUpdate(
    tenantId,
    {
      $set: {
        'metaBilling.mode': 'direct_to_meta',
        'metaBilling.paymentStatus': 'payment_issue',
        'metaBilling.lastPaymentIssueCode': code,
        'metaBilling.lastPaymentIssueMessage': message,
        'metaBilling.lastPaymentIssueAt': now,
        'metaBilling.lastWebhookAt': now
      }
    },
    { new: true }
  );

  if (tenant) {
    await invalidateTenantCache(tenant);
    await broadcastRealtimeEvent(tenant._id.toString(), 'meta:billing_alert', {
      paymentStatus: 'payment_issue',
      code,
      message,
      billingHubUrl: META_BILLING_HUB_URL
    });
  }
}

/**
 * Queries Meta Graph API `GET /{WABA_ID}?fields=pricing_analytics` for the active cycle
 * to pull official Meta Manager direct billing spend & category breakdown into Tharo.
 */
export async function syncMetaPricingAnalyticsFromGraph(tenant: ITenant): Promise<{
  syncedFromMeta: boolean;
  reason?: string;
  metaBilling: MetaBillingSummaryResponse;
}> {
  const liveChannel = (tenant.channels || []).find(
    (c) => Boolean(c.wabaId && c.accessToken && !c.accessToken.includes('Demo') && !c.accessToken.startsWith('mock_'))
  );

  if (!liveChannel) {
    return {
      syncedFromMeta: false,
      reason: 'Connect a live Meta WABA access token to pull pricing_analytics from Meta Manager. Webhook telemetry remains active.',
      metaBilling: getMetaBillingSummary(tenant)
    };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const startSec = Math.floor(monthStart.getTime() / 1000);

  const fields = `pricing_analytics.start(${startSec}).end(${nowSec}).granularity(MONTHLY).dimensions(["PRICING_CATEGORY","PRICING_TYPE"]).metric_types(["VOLUME","COST"])`;
  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${liveChannel.wabaId}`;

  const response = await axios.get(url, {
    params: { fields },
    headers: { Authorization: `Bearer ${resolveChannelAccessToken(liveChannel)}` },
    timeout: 12000
  });

  const dataPoints: Array<{
    volume?: number;
    cost?: number;
    pricing_category?: string;
    pricing_type?: string;
    currency?: string;
  }> = response.data?.pricing_analytics?.data?.[0]?.data_points || [];

  let totalCost = 0;
  let totalVolume = 0;
  let detectedCurrency = tenant.metaBilling?.syncedCurrency || 'INR';
  const breakdown: Array<{ category: string; pricingType: string; volume: number; cost: number }> = [];

  for (const pt of dataPoints) {
    const cost = Number(pt.cost || 0);
    const volume = Number(pt.volume || 0);
    if (pt.currency) detectedCurrency = pt.currency;
    totalCost += cost;
    totalVolume += volume;
    breakdown.push({
      category: String(pt.pricing_category || 'UNKNOWN').toLowerCase(),
      pricingType: String(pt.pricing_type || 'regular').toLowerCase(),
      volume,
      cost: Number(cost.toFixed(4))
    });
  }

  const updated = await Tenant.findByIdAndUpdate(
    tenant._id,
    {
      $set: {
        'metaBilling.mode': 'direct_to_meta',
        'metaBilling.syncedSpendAmount': Number(totalCost.toFixed(2)),
        'metaBilling.syncedCurrency': detectedCurrency,
        'metaBilling.syncedVolume': totalVolume,
        'metaBilling.syncedCategoryBreakdown': breakdown,
        'metaBilling.lastSyncedAt': new Date()
      }
    },
    { new: true }
  );

  if (updated) {
    await invalidateTenantCache(updated);
    return {
      syncedFromMeta: true,
      metaBilling: getMetaBillingSummary(updated)
    };
  }

  return {
    syncedFromMeta: true,
    metaBilling: getMetaBillingSummary(tenant)
  };
}
