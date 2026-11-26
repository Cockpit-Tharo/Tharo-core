import mongoose, { Schema, Document } from 'mongoose';

export interface IWhatsAppChannel {
  channelId: string;          // e.g., 'andheri_branch' | 'sales_desk'
  label: string;              // 'Andheri Clinic' | 'Primary Sales Line'
  wabaId: string;             // Meta WhatsApp Business Account ID
  phoneNumberId: string;      // Specific Meta Phone Number ID (Indexed for Webhook routing)
  displayPhoneNumber: string; // E.164 formatted string (+919004402797)
  accessToken: string;        // Encrypted Meta System User Token
  webhookVerifyToken: string; // Custom token per channel if needed
  qualityRating: 'GREEN' | 'YELLOW' | 'RED' | 'UNKNOWN';
  messagingLimitTier: 'TIER_250' | 'TIER_1K' | 'TIER_10K' | 'TIER_100K' | 'UNLIMITED';
  isDefault: boolean;
  assignedQueues: string[];
  status?: 'CONNECTED' | 'RESTRICTED' | 'RATE_LIMITED' | 'PAYMENT_ISSUE' | 'DISCONNECTED';
  circuitBreakerOpen?: boolean;
  circuitBreakerTrippedAt?: Date;
  circuitBreakerReason?: string;
  dailyUniqueContacts24h?: number;
  dailyUniqueContactsResetAt?: Date;
}

export type DemoDatasetSize = 'no_data' | 'medium' | 'large';
export type DemoOsVertical = 'dental' | 'salon' | 'developer_os' | 'broker_os';

export function normalizeDemoSize(raw: unknown, fallback: DemoDatasetSize = 'medium'): DemoDatasetSize {
  if (typeof raw !== 'string') return fallback;
  const v = raw.trim().toLowerCase();
  if (v === 'no_data' || v === 'no data' || v === 'nodata' || v === 'none' || v === 'empty' || v === 'zero' || v === '0') {
    return 'no_data';
  }
  if (v === 'large' || v === 'full') return 'large';
  return 'medium';
}

export interface ITenant extends Document {
  name: string;
  slug: string;
  vertical: 'dental' | 'salon' | 'clinic' | 'real_estate' | 'retail' | 'general';
  demoSeedState?: {
    dental?: DemoDatasetSize;
    salon?: DemoDatasetSize;
    developer_os?: DemoDatasetSize;
    broker_os?: DemoDatasetSize;
  };
  planTier: 'standard_pro' | 'enterprise';
  billingStatus: 'active' | 'past_due' | 'cancelled';
  
  // Entitlements based on subscription
  entitlements: {
    maxWhatsAppNumbers: number;  // 1 for standard_pro, >1 for enterprise
    maxAgentSeats: number;       // 5 for standard_pro, unlimited for enterprise
    hasMultiBranchRouting: boolean;
    hasCustomDomainAdapter: boolean;
    hasVoiceTranscription: boolean;
  };

  // Multi-Number Architecture Hub
  channels: IWhatsAppChannel[];

  // In-App Prepaid "Meta Credits Wallet" to eliminate provider financial liability
  wallet: {
    balance: number;             // Balance in INR (e.g. 500.00)
    currency: string;
    autoRechargeEnabled: boolean;
    thresholdAlertPaise: number;
  };

  // Operational Guardrails
  settings: {
    slaThresholdMinutes: number;
    autoAssignPolicy: 'round_robin' | 'manual' | 'skill_based';
    developerRoundRobinCursor?: number;
    autoRoundRobinOnSingleLead?: boolean;
    roundRobinOnlineOnly?: boolean;
    humanTakeoverMuteMinutes: number; // Default 45 mins on physical phone reply
    afterHoursAutoReplyEnabled?: boolean;
    afterHoursMessage?: string;
    weeklyOffDays?: number[]; // 0=Sun..6=Sat
    holidays?: Array<{
      date: string;
      name: string;
      isFullDay?: boolean;
      closedFrom?: string;
      closedTo?: string;
    }>;
    defaultSlotDurationMinutes?: number;
    defaultCapacityCount?: number;
    businessHours: {
      start: string; // "09:00"
      end: string;   // "20:00"
      timezone: string;
    };
  };

  // Tax & Invoicing Defaults
  invoicing?: {
    gstin?: string;
    legalName?: string;
    invoicePrefix?: string;
    defaultTaxRate?: number;
    receiptFooterText?: string;
  };

  // Custom AI / Training & Model Configuration
  aiConfig?: {
    enabled: boolean;
    provider: 'groq' | 'openai' | 'custom';
    model: string;
    customEndpoint?: string;
    customApiKey?: string;
    systemPromptOverride?: string;
    knowledgeBaseText?: string;
    temperature: number;
    maxTokens: number;
  };

  // Integrated Payment Gateways (Razorpay & Stripe for customer collections)
  paymentGateways?: {
    razorpay?: {
      enabled: boolean;
      keyId?: string;
      keySecret?: string;
      webhookSecret?: string;
    };
    stripe?: {
      enabled: boolean;
      publishableKey?: string;
      secretKey?: string;
      webhookSecret?: string;
    };
    upiDirect?: {
      enabled: boolean;
      vpa?: string;
      payeeName?: string;
    };
  };

  // Pipo AI Silent Voice Copilot Quota & Usage
  pipoUsage?: {
    tasksUsed: number;
    quota: number;
  };

  // Modular integrations (Meta Ads CAPI, Telephony/Twilio)
  integrations?: {
    metaAds?: {
      enabled: boolean;
      pixelId?: string;
      accessToken?: string;
      testEventCode?: string;
    };
    telephony?: {
      enabled: boolean;
      twilioAccountSid?: string;
      twilioAuthToken?: string;
      twilioPhoneNumber?: string;
    };
  };

  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const WhatsAppChannelSchema = new Schema<IWhatsAppChannel>({
  channelId: { type: String, required: true },
  label: { type: String, required: true },
  wabaId: { type: String, required: true },
  phoneNumberId: { type: String, required: true, index: true },
  displayPhoneNumber: { type: String, required: true },
  accessToken: { type: String, required: true },
  webhookVerifyToken: { type: String, default: 'kernel_verify_token' },
  qualityRating: { type: String, enum: ['GREEN', 'YELLOW', 'RED', 'UNKNOWN'], default: 'GREEN' },
  messagingLimitTier: { type: String, default: 'TIER_250' },
  isDefault: { type: Boolean, default: false },
  assignedQueues: [{ type: String }],
  status: { type: String, enum: ['CONNECTED', 'RESTRICTED', 'RATE_LIMITED', 'PAYMENT_ISSUE', 'DISCONNECTED'], default: 'CONNECTED' },
  circuitBreakerOpen: { type: Boolean, default: false },
  circuitBreakerTrippedAt: { type: Date },
  circuitBreakerReason: { type: String },
  dailyUniqueContacts24h: { type: Number, default: 0 },
  dailyUniqueContactsResetAt: { type: Date, default: Date.now }
}, { _id: false });

const TenantSchema = new Schema<ITenant>({
  name: { type: String, required: true },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  vertical: { 
    type: String, 
    enum: ['dental', 'salon', 'clinic', 'real_estate', 'retail', 'general'], 
    default: 'general' 
  },
  demoSeedState: {
    dental: { type: String, enum: ['no_data', 'medium', 'large'] },
    salon: { type: String, enum: ['no_data', 'medium', 'large'] },
    developer_os: { type: String, enum: ['no_data', 'medium', 'large'] },
    broker_os: { type: String, enum: ['no_data', 'medium', 'large'] }
  },
  planTier: { 
    type: String, 
    enum: ['standard_pro', 'enterprise'], 
    default: 'standard_pro' 
  },
  billingStatus: { 
    type: String, 
    enum: ['active', 'past_due', 'cancelled'], 
    default: 'active' 
  },
  entitlements: {
    maxWhatsAppNumbers: { type: Number, default: 1 },
    maxAgentSeats: { type: Number, default: 5 },
    hasMultiBranchRouting: { type: Boolean, default: false },
    hasCustomDomainAdapter: { type: Boolean, default: true },
    hasVoiceTranscription: { type: Boolean, default: true }
  },
  channels: [WhatsAppChannelSchema],
  wallet: {
    balance: { type: Number, default: 0.0 },
    currency: { type: String, default: 'INR' },
    autoRechargeEnabled: { type: Boolean, default: false },
    thresholdAlertPaise: { type: Number, default: 5000 } // Alert when balance < ₹50
  },
  settings: {
    slaThresholdMinutes: { type: Number, default: 15 },
    autoAssignPolicy: { type: String, enum: ['round_robin', 'manual', 'skill_based'], default: 'round_robin' },
    developerRoundRobinCursor: { type: Number, default: 0 },
    autoRoundRobinOnSingleLead: { type: Boolean, default: false },
    roundRobinOnlineOnly: { type: Boolean, default: false },
    humanTakeoverMuteMinutes: { type: Number, default: 45 },
    afterHoursAutoReplyEnabled: { type: Boolean, default: false },
    afterHoursMessage: { type: String, trim: true, default: '' },
    weeklyOffDays: { type: [Number], default: [0] },
    holidays: [
      {
        date: { type: String, required: true },
        name: { type: String, required: true, trim: true },
        isFullDay: { type: Boolean, default: true },
        closedFrom: { type: String, trim: true },
        closedTo: { type: String, trim: true },
        _id: false
      }
    ],
    defaultSlotDurationMinutes: { type: Number, default: 30 },
    defaultCapacityCount: { type: Number, default: 3 },
    businessHours: {
      start: { type: String, default: '09:00' },
      end: { type: String, default: '20:00' },
      timezone: { type: String, default: 'Asia/Kolkata' }
    }
  },
  invoicing: {
    gstin: { type: String, trim: true, default: '' },
    legalName: { type: String, trim: true, default: '' },
    invoicePrefix: { type: String, trim: true, default: 'TH-INV' },
    defaultTaxRate: { type: Number, default: 18 },
    receiptFooterText: { type: String, trim: true, default: '' }
  },
  aiConfig: {
    enabled: { type: Boolean, default: true },
    provider: { type: String, enum: ['groq', 'openai', 'custom'], default: 'groq' },
    model: { type: String, default: 'llama-3.3-70b-versatile' },
    customEndpoint: { type: String },
    customApiKey: { type: String },
    systemPromptOverride: { type: String },
    knowledgeBaseText: { type: String },
    temperature: { type: Number, default: 0.6 },
    maxTokens: { type: Number, default: 250 }
  },
  paymentGateways: {
    razorpay: {
      enabled: { type: Boolean, default: false },
      keyId: { type: String, trim: true },
      keySecret: { type: String, trim: true },
      webhookSecret: { type: String, trim: true }
    },
    stripe: {
      enabled: { type: Boolean, default: false },
      publishableKey: { type: String, trim: true },
      secretKey: { type: String, trim: true },
      webhookSecret: { type: String, trim: true }
    },
    upiDirect: {
      enabled: { type: Boolean, default: true },
      vpa: { type: String, trim: true },
      payeeName: { type: String, trim: true }
    }
  },
  pipoUsage: {
    tasksUsed: { type: Number, default: 0 },
    quota: { type: Number, default: 1000 }
  },
  integrations: {
    metaAds: {
      enabled: { type: Boolean, default: false },
      pixelId: { type: String, trim: true },
      accessToken: { type: String, trim: true },
      testEventCode: { type: String, trim: true }
    },
    telephony: {
      enabled: { type: Boolean, default: false },
      twilioAccountSid: { type: String, trim: true },
      twilioAuthToken: { type: String, trim: true },
      twilioPhoneNumber: { type: String, trim: true }
    }
  },
  active: { type: Boolean, default: true }
}, { timestamps: true });

export const Tenant = mongoose.model<ITenant>('Tenant', TenantSchema);
export default Tenant;

// ── REDIS DISTRIBUTED CACHING HELPERS FOR HIGH-THROUGHPUT WEBHOOK ROUTING ──────
import { cacheGet, cacheSet, cacheDel } from '../resilience/redisClient';

/**
 * Resolves a Tenant by Meta Phone Number ID with sub-millisecond Redis caching.
 * Falls back transparently to MongoDB if Redis is offline or on cache miss.
 */
export async function getTenantByPhoneNumberIdCached(phoneNumberId: string): Promise<ITenant | null> {
  const cacheKey = `cache:tenant:phone:${phoneNumberId}`;
  
  // 1. Check Redis cache (<1ms)
  try {
    const cached = await cacheGet<any>(cacheKey);
    if (cached) {
      return Tenant.hydrate(cached);
    }
  } catch (err) {
    // Continue to MongoDB on Redis failure
  }

  // 2. Query MongoDB on cache miss
  const tenant = await Tenant.findOne({ 'channels.phoneNumberId': phoneNumberId });
  if (tenant) {
    // Cache for 5 minutes (300 seconds)
    await cacheSet(cacheKey, tenant.toObject(), 300);
  }
  return tenant;
}

/**
 * Invalidates the Redis cache for all phone numbers associated with a tenant.
 */
export async function invalidateTenantCache(tenant: ITenant): Promise<void> {
  if (tenant.channels && Array.isArray(tenant.channels)) {
    for (const ch of tenant.channels) {
      if (ch.phoneNumberId) {
        await cacheDel(`cache:tenant:phone:${ch.phoneNumberId}`);
      }
    }
  }
}

async function resolveTenantDocForSeed(tenantId: string) {
  if (tenantId && mongoose.Types.ObjectId.isValid(tenantId)) {
    const byId = await Tenant.findById(tenantId).select('_id demoSeedState slug').lean();
    if (byId) return byId;
  }
  if (tenantId) {
    const bySlug = await Tenant.findOne({ slug: tenantId.toLowerCase() }).select('_id demoSeedState slug').lean();
    if (bySlug) return bySlug;
  }
  return Tenant.findOne({ slug: 'tharo-demo' }).select('_id demoSeedState slug').lean();
}

export async function isSmallSeedMode(tenantId: string, vertical: DemoOsVertical): Promise<boolean> {
  try {
    const doc = await resolveTenantDocForSeed(tenantId);
    return (doc as any)?.demoSeedState?.[vertical] === 'no_data';
  } catch {
    return false;
  }
}

export async function setTenantSeedMode(
  tenantId: string,
  vertical: DemoOsVertical,
  size: DemoDatasetSize
): Promise<void> {
  try {
    const doc = await resolveTenantDocForSeed(tenantId);
    if (!doc?._id) return;
    await Tenant.updateOne(
      { _id: doc._id },
      { $set: { [`demoSeedState.${vertical}`]: size } }
    );
  } catch (err) {
    console.warn('[Tenant] Could not persist demoSeedState:', err);
  }
}
