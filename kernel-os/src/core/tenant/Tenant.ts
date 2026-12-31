import mongoose, { Schema, Document } from 'mongoose';
import { invalidateAuthStatusCache, clearTenantAuthStatusCache } from '../auth/authStatusCache';
import type { ISalonPolicy } from '../salon/salonPolicy';

export type WhatsAppConnectionMode = 'cloud_api' | 'coex' | 'cloud_api_only' | 'coexistence';
export type TenantVertical =
  | 'dental'
  | 'salon'
  | 'clinic'
  | 'real_estate'
  | 'developer_os'
  | 'broker_os'
  | 'wedding'
  | 'retail'
  | 'general';
export type TenantBillingStatus = 'active' | 'past_due' | 'cancelled';
export type TenantSubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'cancelled' | 'paused';
export type TenantSubscriptionProvider = 'cashfree' | 'razorpay' | 'stripe' | 'manual' | 'coupon_comp';

export type CoexHistorySyncStatus =
  | 'not_requested'
  | 'pending'
  | 'in_progress'
  | 'completed'
  | 'declined'
  | 'failed';
export type ChannelHealthStatus = 'active' | 'needs_reauth' | 'disconnected';

export function isCoexConnectionMode(mode?: string | null): boolean {
  const m = String(mode || '').trim().toLowerCase();
  return m === 'coex' || m === 'coexistence';
}

export function normalizeConnectionMode(mode?: string | null): 'coexistence' | 'cloud_api_only' {
  return isCoexConnectionMode(mode) ? 'coexistence' : 'cloud_api_only';
}

export function toLegacyConnectionMode(mode?: string | null): 'coex' | 'cloud_api' {
  return isCoexConnectionMode(mode) ? 'coex' : 'cloud_api';
}

export function mapSubscriptionStatusToBillingStatus(subStatus?: string | null): TenantBillingStatus {
  const s = String(subStatus || '').trim().toLowerCase();
  if (s === 'cancelled') return 'cancelled';
  if (s === 'past_due' || s === 'paused') return 'past_due';
  return 'active';
}

export function mapBillingStatusToSubscriptionStatus(billStatus?: string | null): TenantSubscriptionStatus {
  const b = String(billStatus || '').trim().toLowerCase();
  if (b === 'cancelled') return 'cancelled';
  if (b === 'past_due') return 'past_due';
  return 'active';
}

export interface IWhatsAppChannel {
  channelId: string;          // e.g., 'andheri_branch' | 'sales_desk'
  label: string;              // 'Andheri Clinic' | 'Primary Sales Line'
  branchId?: string;          // Optional physical branch ID (e.g., 'main', 'branch_hansnagar')
  wabaId: string;             // Meta WhatsApp Business Account ID
  phoneNumberId: string;      // Specific Meta Phone Number ID (Indexed for Webhook routing)
  displayPhoneNumber: string; // E.164 formatted string (+919004402797)
  accessToken: string;        // Encrypted Meta System User Token
  webhookVerifyToken: string; // Custom token per channel if needed
  qualityRating: 'GREEN' | 'YELLOW' | 'RED' | 'UNKNOWN';
  messagingLimitTier: 'TIER_250' | 'TIER_1K' | 'TIER_2K' | 'TIER_10K' | 'TIER_100K' | 'TIER_UNLIMITED' | 'UNLIMITED';
  portfolioMessagingLimit?: string;
  portfolioMessagingLimitUpdatedAt?: Date;
  verifiedName?: string;
  nameStatus?: string;
  pendingDisplayName?: string;
  newNameStatus?: string;
  displayNameApprovedAt?: Date;
  marketingMessagesApiEnabled?: boolean;
  coexSyncMode?: 'all' | 'existing_customers_only';
  coexExcludedPhones?: string[];
  isDefault: boolean;
  assignedQueues: string[];
  status?: 'CONNECTED' | 'RESTRICTED' | 'RATE_LIMITED' | 'PAYMENT_ISSUE' | 'DISCONNECTED' | 'OFFBOARDED_RECONNECTING' | 'offboarded_reconnecting';
  offboardedAt?: Date;
  circuitBreakerOpen?: boolean;
  circuitBreakerTrippedAt?: Date;
  circuitBreakerReason?: string;
  dailyUniqueContacts24h?: number;
  dailyUniqueContactsResetAt?: Date;
  monthlyFreeServiceUsed?: number;
  monthlyFreeServiceResetAt?: Date;
  connectionMode?: WhatsAppConnectionMode;
  assignedAgentId?: mongoose.Types.ObjectId;
  throughputMps?: number;
  coexStatus?: 'active' | 'pending_qr' | 'disconnected';
  webhookSubscribed?: boolean;
  historySyncRequestedAt?: Date;
  historySyncStatus?: CoexHistorySyncStatus;
  healthStatus?: ChannelHealthStatus;
  lastAppActivityAt?: Date;
  connectedAt?: Date;
  signupSessionId?: string;
  whatsappCallingEligible?: boolean;
  businessProfile?: {
    about?: string;
    address?: string;
    description?: string;
    email?: string;
    vertical?: string;
    websites?: string[];
    profilePictureUrl?: string;
    updatedAt?: Date;
  };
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

export type WebhookHttpMethod = 'POST' | 'GET' | 'PUT' | 'PATCH' | 'DELETE';
export type WebhookPayloadFormat = 'JSON' | 'FORM_DATA';

export interface IWebhookEndpoint {
  id: string;
  name: string;
  url: string;
  secret: string;
  events: string[];
  enabled: boolean;
  httpMethod: WebhookHttpMethod;
  payloadFormat: WebhookPayloadFormat;
  customHeaders?: Record<string, string>;
  queryParams?: Record<string, string>;
  lastStatusCode?: number;
  lastTriggeredAt?: Date;
  lastError?: string;
  failureCount?: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export type StoredTenantPlanTier = 'basic' | 'pro' | 'ultra' | 'custom' | 'standard_pro' | 'enterprise';

export interface ITenant extends Document {
  name: string;
  slug: string;
  vertical: TenantVertical;
  demoSeedState?: {
    dental?: DemoDatasetSize;
    salon?: DemoDatasetSize;
    developer_os?: DemoDatasetSize;
    broker_os?: DemoDatasetSize;
  };
  planTier: StoredTenantPlanTier;
  billingStatus: TenantBillingStatus;
  subscriptionStatus?: TenantSubscriptionStatus;
  subscriptionProvider?: TenantSubscriptionProvider;
  subscriptionExternalId?: string;
  metaBusinessPortfolioId?: string;
  hqNotes?: string;
  suspendedReason?: string;
  
  // Entitlements based on subscription
  entitlements: {
    maxBranches?: number;
    maxWhatsAppNumbers: number;  // 1 basic, 3 pro, 15 ultra
    maxAgentSeats: number;       // 5 basic, 15 pro, 50 ultra
    maxRosterStaff?: number;     // 12 basic, 45 pro, unlimited ultra
    maxAutomationWorkflows?: number; // 4 basic, 15 pro, unlimited ultra
    hasMultiBranchRouting: boolean;
    hasCustomDomainAdapter: boolean;
    hasVoiceTranscription: boolean;
    disabledPages?: string[];
    readOnlyPages?: string[];
    featureOverrides?: Record<string, boolean>;
  };

  // Lightweight R2 storage & operation metering counters (COGS telemetry)
  storageUsage?: {
    r2StorageBytes: number;
    r2ClassAOps: number;
    r2ClassBOps: number;
    lastUpdatedAt?: Date;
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
    slaAlertsEnabled?: boolean;
    slaEscalationPhone?: string;
    slaAutoWebhookEnabled?: boolean;
    autoAssignPolicy: 'round_robin' | 'manual' | 'skill_based';
    developerRoundRobinCursor?: number;
    leadRoundRobinCursor?: number;
    autoRoundRobinOnSingleLead?: boolean;
    roundRobinOnlineOnly?: boolean;
    multiNumberEnabled?: boolean;
    allowMemberSelfConnectWhatsapp?: boolean;
    leadAssignmentEnabled?: boolean;
    chatVisibilityMode?: 'all_team' | 'assigned_and_collaborating' | 'assigned_and_unassigned' | 'channel_only';
    slaAutoReassignEnabled?: boolean;
    slaReassignMinutes?: number;
    routingRules?: Array<{ language?: string; project?: string; agentId: mongoose.Types.ObjectId }>;
    missedCallWhatsappFallbackEnabled?: boolean;
    missedCallFallbackDelaySec?: number;
    quickReplyPresets?: Array<{ id: string; title: string; tone?: string; text: string }>;
    whatsappCallingEligible?: boolean;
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
    twoFactorEnabled?: boolean;
    supportAccessAllowed?: boolean;
    campaignRequireApproval?: boolean;
    salonPolicy?: Partial<ISalonPolicy>;
    businessHours: {
      start: string; // "09:00"
      end: string;   // "20:00"
      timezone: string;
    };
  };

  // Website Chat Widget configuration
  widgetConfig?: {
    enabled: boolean;
    accentColor?: string;
    welcomeText?: string;
    position?: 'bottom-right' | 'bottom-left';
  };

  // Tax & Invoicing Defaults
  invoicing?: {
    gstin?: string;
    legalName?: string;
    address?: string;
    phone?: string;
    email?: string;
    invoicePrefix?: string;
    defaultTaxRate?: number;
    receiptFooterText?: string;
  };

  // Custom AI / Training & Model Configuration
  aiConfig?: {
    enabled: boolean;
    keyMode?: 'default_pipo' | 'byok';
    provider: 'gemini' | 'openai' | 'anthropic' | 'groq' | 'custom';
    model: string;
    customEndpoint?: string;
    customApiKey?: string;
    autoReplyMaxPerConversation?: number;
    handoffAgentId?: string;
    systemPromptOverride?: string;
    knowledgeBaseText?: string;
    temperature: number;
    maxTokens: number;
    contextMessageCount?: number;
    replyDelaySeconds?: number;
    humanProxyEnabled?: boolean;
    humanProxyDraftOnly?: boolean;
    tonePreset?: 'warm_concierge' | 'clinical_professional' | 'consultative_sales' | 'crisp_direct';
    responseLength?: 'short' | 'balanced' | 'detailed';
    habits?: string[];
    customHabitsText?: string;
    extraKnowledge?: Array<{
      id: string;
      title: string;
      category?: string;
      content: string;
      enabled: boolean;
    }>;
  };

  // Integrated Payment Gateways (Cashfree India Primary, Razorpay, Stripe & Direct UPI)
  paymentGateways?: {
    cashfree?: {
      enabled: boolean;
      environment?: 'sandbox' | 'production';
      appId?: string;
      secretKey?: string;
      webhookSecret?: string;
      whatsappPayConfigName?: string;
    };
    razorpay?: {
      enabled: boolean;
      keyId?: string;
      keySecret?: string;
      webhookSecret?: string;
    };
    phonepe?: {
      enabled: boolean;
      environment?: 'sandbox' | 'production';
      merchantId?: string;
      saltKey?: string;
      saltIndex?: string;
    };
    payu?: {
      enabled: boolean;
      environment?: 'sandbox' | 'production';
      merchantKey?: string;
      merchantSalt?: string;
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
    bankDetails?: {
      enabled: boolean;
      accountHolderName?: string;
      bankName?: string;
      accountNumberEnc?: string;
      accountNumberLast4?: string;
      ifscCode?: string;
      accountType?: 'current' | 'savings';
      branchName?: string;
      settlementNote?: string;
    };
    vaultLock?: {
      locked: boolean;
      lockedAt?: Date;
      lockedByEmail?: string;
      unlockedUntil?: Date | null;
      lastUnlockedByEmail?: string;
    };
  };

  ecosystemConnectors?: {
    googleSheets?: {
      enabled: boolean;
      spreadsheetId?: string;
      sheetName?: string;
      serviceAccountEmail?: string;
      privateKeyEnc?: string;
      webhookUrl?: string;
      lastSyncedAt?: Date;
    };
    metaCatalog?: {
      enabled: boolean;
      catalogId?: string;
      itemCount?: number;
      lastSyncedAt?: Date;
    };
    tally?: {
      enabled: boolean;
      companyName?: string;
      gstin?: string;
    };
    googleCalendar?: {
      enabled: boolean;
      calendarId?: string;
    };
    googleReviews?: {
      enabled: boolean;
      placeId?: string;
      reviewUrl?: string;
    };
    zapierPabbly?: {
      enabled: boolean;
      inboundHookUrl?: string;
    };
    shopify?: {
      optInEnabled: boolean;
      shopDomain?: string;
      accessTokenEnc?: string;
    };
    woocommerce?: {
      optInEnabled: boolean;
      storeUrl?: string;
      consumerKeyEnc?: string;
      consumerSecretEnc?: string;
    };
  };

  metaBillingStats?: {
    savedInr: number;
    freeServiceConversations: number;
    ctwaFreeConversations: number;
    attributedRevenueInr: number;
    paymentsCollectedCount: number;
    bookingsConvertedCount: number;
    updatedAt?: Date;
  };

  securityPolicy?: {
    allowedCidrs: string[];
    enforceIpAllowlist: boolean;
    ssoProvider: 'none' | 'oidc' | 'saml';
    ssoIssuerUrl?: string;
    ssoClientId?: string;
    ssoEntityId?: string;
    ssoEnforced?: boolean;
  };

  // Pipo AI Silent Voice Copilot Quota & Usage (Legacy mirror kept synced)
  pipoUsage?: {
    tasksUsed: number;
    quota: number;
  };

  // Wallet 1: Unified Normal Pipo AI Credits (Separated strictly from Live Cloud Calling)
  pipoCredits?: {
    planTierKey: 'starter_2499' | 'growth_4999' | 'scale_9999' | 'custom_19999';
    monthlyQuota: number;
    monthlyRemaining: number;
    topUpBalance: number;
    usedThisCycle: number;
    lifetimeUsed: number;
    cycleResetAt: Date;
    /** When true, each branch (e.g. Salon A / B / C) debits strictly from its own allocated sub-wallet */
    branchAllocationEnabled?: boolean;
    branchAllocations?: Array<{
      branchId: string;
      branchName?: string;
      balance: number;
      allocatedTotal: number;
      usedThisCycle: number;
      lifetimeUsed: number;
      updatedAt?: Date;
    }>;
  };

  // Wallet 2: Separate India Cloud Calling + Call AI Wallet (Unlocked on Plivo DID)
  callingCredits?: {
    didActive: boolean;
    didCount: number;
    monthlyQuota: number;
    monthlyRemaining: number;
    topUpBalance: number;
    usedThisCycle: number;
    lifetimeCreditsUsed: number;
    lifetimeMinutesUsed: number;
    cycleResetAt: Date;
  };

  // Direct-to-Meta Billing Telemetry (Zero Tharo Markup · Synced from Meta Webhooks & Graph API)
  metaBilling?: {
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
    syncedCurrency?: string;
    syncedVolume?: number;
    syncedCategoryBreakdown?: Array<{
      category: string;
      pricingType: string;
      volume: number;
      cost: number;
    }>;
    lastSyncedAt?: Date;
    lastWebhookAt?: Date;
  };

  // Outbound Webhook Endpoints (DoubleTick §8.15 configurable delivery rules)
  webhookEndpoints?: IWebhookEndpoint[];

  // Modular integrations (Meta Ads CAPI, Telephony/Plivo/Twilio)
  integrations?: {
    metaAds?: {
      enabled: boolean;
      pixelId?: string;
      accessToken?: string;
      testEventCode?: string;
      pageId?: string;
      adAccountId?: string;
    };
    telephony?: {
      enabled: boolean;
      provider?: 'plivo' | 'twilio';
      plivoAuthId?: string;
      plivoAuthToken?: string;
      plivoAppId?: string;
      plivoPhoneNumber?: string;
      didMonthlyFeeInr?: number;
      didSetupFeeInr?: number;
      didSetupPaid?: boolean;
      kycStatus?: 'unverified' | 'pending' | 'verified';
      simForwardingEnabled?: boolean;
      specialSeriesType?: 'none' | '1800' | '140' | '1600';
      customQuoteRequired?: boolean;
      twilioAccountSid?: string;
      twilioAuthToken?: string;
      twilioPhoneNumber?: string;
    };
  };

  dbClusterUriKey?: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const WhatsAppChannelSchema = new Schema<IWhatsAppChannel>({
  channelId: { type: String, required: true },
  label: { type: String, required: true },
  branchId: { type: String, trim: true },
  wabaId: { type: String, required: true },
  phoneNumberId: { type: String, required: true, index: true },
  displayPhoneNumber: { type: String, required: true },
  accessToken: { type: String, required: true },
  webhookVerifyToken: { type: String, default: 'kernel_verify_token' },
  qualityRating: { type: String, enum: ['GREEN', 'YELLOW', 'RED', 'UNKNOWN'], default: 'GREEN' },
  messagingLimitTier: { type: String, default: 'TIER_250' },
  portfolioMessagingLimit: { type: String, trim: true },
  portfolioMessagingLimitUpdatedAt: { type: Date },
  verifiedName: { type: String, trim: true },
  nameStatus: { type: String, trim: true },
  pendingDisplayName: { type: String, trim: true },
  newNameStatus: { type: String, trim: true },
  displayNameApprovedAt: { type: Date },
  marketingMessagesApiEnabled: { type: Boolean, default: false },
  coexSyncMode: {
    type: String,
    enum: ['all', 'existing_customers_only'],
    default: 'all',
  },
  coexExcludedPhones: { type: [String], default: [] },
  isDefault: { type: Boolean, default: false },
  assignedQueues: [{ type: String }],
  status: {
    type: String,
    enum: ['CONNECTED', 'RESTRICTED', 'RATE_LIMITED', 'PAYMENT_ISSUE', 'DISCONNECTED', 'OFFBOARDED_RECONNECTING', 'offboarded_reconnecting'],
    default: 'CONNECTED',
  },
  offboardedAt: { type: Date },
  circuitBreakerOpen: { type: Boolean, default: false },
  circuitBreakerTrippedAt: { type: Date },
  circuitBreakerReason: { type: String },
  dailyUniqueContacts24h: { type: Number, default: 0 },
  dailyUniqueContactsResetAt: { type: Date, default: Date.now },
  monthlyFreeServiceUsed: { type: Number, default: 0 },
  monthlyFreeServiceResetAt: { type: Date, default: Date.now },
  connectionMode: { type: String, enum: ['cloud_api', 'coex', 'cloud_api_only', 'coexistence'], default: 'cloud_api' },
  assignedAgentId: { type: Schema.Types.ObjectId, ref: 'User' },
  throughputMps: { type: Number, default: 80 },
  coexStatus: { type: String, enum: ['active', 'pending_qr', 'disconnected'], default: 'active' },
  webhookSubscribed: { type: Boolean, default: false },
  historySyncRequestedAt: { type: Date },
  historySyncStatus: {
    type: String,
    enum: ['not_requested', 'pending', 'in_progress', 'completed', 'declined', 'failed'],
    default: 'not_requested',
  },
  healthStatus: {
    type: String,
    enum: ['active', 'needs_reauth', 'disconnected'],
    default: 'active',
  },
  lastAppActivityAt: { type: Date },
  connectedAt: { type: Date },
  signupSessionId: { type: String },
  whatsappCallingEligible: { type: Boolean, default: false },
  businessProfile: {
    about: { type: String, trim: true, maxlength: 139 },
    address: { type: String, trim: true, maxlength: 256 },
    description: { type: String, trim: true, maxlength: 512 },
    email: { type: String, trim: true, maxlength: 128 },
    vertical: { type: String, trim: true },
    websites: [{ type: String, trim: true }],
    profilePictureUrl: { type: String, trim: true },
    updatedAt: { type: Date }
  }
}, { _id: false });

const TenantSchema = new Schema<ITenant>({
  name: { type: String, required: true },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  vertical: {
    type: String,
    enum: ['dental', 'salon', 'clinic', 'real_estate', 'developer_os', 'broker_os', 'wedding', 'retail', 'general'],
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
    enum: ['basic', 'pro', 'ultra', 'custom', 'standard_pro', 'enterprise'],
    default: 'basic'
  },
  billingStatus: {
    type: String,
    enum: ['active', 'past_due', 'cancelled'],
    default: 'active'
  },
  subscriptionStatus: {
    type: String,
    enum: ['trialing', 'active', 'past_due', 'cancelled', 'paused'],
    default: 'active'
  },
  subscriptionProvider: {
    type: String,
    enum: ['cashfree', 'razorpay', 'stripe', 'manual', 'coupon_comp']
  },
  subscriptionExternalId: { type: String, trim: true },
  metaBusinessPortfolioId: { type: String, trim: true },
  hqNotes: { type: String, trim: true, default: '' },
  suspendedReason: { type: String, trim: true, default: '' },
  entitlements: {
    maxBranches: { type: Number },
    maxWhatsAppNumbers: { type: Number, default: 1 },
    maxAgentSeats: { type: Number, default: 5 },
    maxRosterStaff: { type: Number },
    maxAutomationWorkflows: { type: Number },
    hasMultiBranchRouting: { type: Boolean, default: false },
    hasCustomDomainAdapter: { type: Boolean, default: true },
    hasVoiceTranscription: { type: Boolean, default: true },
    disabledPages: { type: [String], default: [] },
    readOnlyPages: { type: [String], default: [] },
    featureOverrides: { type: Schema.Types.Mixed, default: {} }
  },
  storageUsage: {
    r2StorageBytes: { type: Number, default: 0 },
    r2ClassAOps: { type: Number, default: 0 },
    r2ClassBOps: { type: Number, default: 0 },
    lastUpdatedAt: { type: Date }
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
    slaAlertsEnabled: { type: Boolean, default: true },
    slaEscalationPhone: { type: String, trim: true, default: '' },
    slaAutoWebhookEnabled: { type: Boolean, default: true },
    autoAssignPolicy: { type: String, enum: ['round_robin', 'manual', 'skill_based'], default: 'round_robin' },
    developerRoundRobinCursor: { type: Number, default: 0 },
    leadRoundRobinCursor: { type: Number, default: 0 },
    autoRoundRobinOnSingleLead: { type: Boolean, default: false },
    roundRobinOnlineOnly: { type: Boolean, default: false },
    multiNumberEnabled: { type: Boolean, default: false },
    allowMemberSelfConnectWhatsapp: { type: Boolean, default: true },
    leadAssignmentEnabled: { type: Boolean, default: false },
    chatVisibilityMode: {
      type: String,
      enum: ['all_team', 'assigned_and_collaborating', 'assigned_and_unassigned', 'channel_only'],
      default: 'all_team'
    },
    slaAutoReassignEnabled: { type: Boolean, default: false },
    slaReassignMinutes: { type: Number, default: 5, min: 1, max: 240 },
    routingRules: [
      {
        language: { type: String, trim: true },
        project: { type: String, trim: true },
        agentId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        _id: false
      }
    ],
    missedCallWhatsappFallbackEnabled: { type: Boolean, default: true },
    missedCallFallbackDelaySec: { type: Number, default: 10, min: 0, max: 600 },
    quickReplyPresets: [
      {
        id: { type: String, required: true, trim: true },
        title: { type: String, required: true, trim: true },
        tone: { type: String, trim: true, default: 'Custom' },
        text: { type: String, required: true, trim: true },
        _id: false
      }
    ],
    whatsappCallingEligible: { type: Boolean, default: false },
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
    twoFactorEnabled: { type: Boolean, default: false },
    supportAccessAllowed: { type: Boolean, default: false },
    campaignRequireApproval: { type: Boolean, default: false },
    salonPolicy: { type: Schema.Types.Mixed, default: {} },
    businessHours: {
      start: { type: String, default: '09:00' },
      end: { type: String, default: '20:00' },
      timezone: { type: String, default: 'Asia/Kolkata' }
    }
  },
  widgetConfig: {
    enabled: { type: Boolean, default: false },
    accentColor: { type: String, trim: true, default: '#25D366' },
    welcomeText: { type: String, trim: true, maxlength: 300, default: 'Hi! Chat with us on WhatsApp.' },
    position: { type: String, enum: ['bottom-right', 'bottom-left'], default: 'bottom-right' }
  },
  invoicing: {
    gstin: { type: String, trim: true, default: '' },
    legalName: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, default: '' },
    invoicePrefix: { type: String, trim: true, default: 'TH-INV' },
    defaultTaxRate: { type: Number, default: 18 },
    receiptFooterText: { type: String, trim: true, default: '' }
  },
  aiConfig: {
    enabled: { type: Boolean, default: true },
    keyMode: { type: String, enum: ['default_pipo', 'byok'], default: 'default_pipo' },
    provider: { type: String, enum: ['gemini', 'openai', 'anthropic', 'groq', 'custom'], default: 'gemini' },
    model: { type: String, default: 'gemini-3.1-flash-lite' },
    customEndpoint: { type: String },
    customApiKey: { type: String },
    autoReplyMaxPerConversation: { type: Number, default: 0, min: 0 },
    handoffAgentId: { type: String, trim: true },
    systemPromptOverride: { type: String },
    knowledgeBaseText: { type: String },
    temperature: { type: Number, default: 0.2 },
    maxTokens: { type: Number, default: 220 },
    contextMessageCount: { type: Number, default: 6, min: 1, max: 30 },
    replyDelaySeconds: { type: Number, default: 3, min: 0, max: 120 },
    humanProxyEnabled: { type: Boolean, default: true },
    humanProxyDraftOnly: { type: Boolean, default: false },
    tonePreset: {
      type: String,
      enum: ['warm_concierge', 'clinical_professional', 'consultative_sales', 'crisp_direct'],
      default: 'warm_concierge'
    },
    responseLength: {
      type: String,
      enum: ['short', 'balanced', 'detailed'],
      default: 'short'
    },
    habits: {
      type: [String],
      default: ['match_language', 'booking_nudge', 'no_unlisted_discounts']
    },
    customHabitsText: { type: String, default: '' },
    extraKnowledge: [
      {
        id: { type: String, required: true },
        title: { type: String, required: true, trim: true },
        category: { type: String, trim: true, default: 'General' },
        content: { type: String, required: true },
        enabled: { type: Boolean, default: true },
        _id: false
      }
    ]
  },
  paymentGateways: {
    cashfree: {
      enabled: { type: Boolean, default: false },
      environment: { type: String, enum: ['sandbox', 'production'] },
      appId: { type: String, trim: true },
      secretKey: { type: String, trim: true },
      webhookSecret: { type: String, trim: true },
      whatsappPayConfigName: { type: String, trim: true }
    },
    razorpay: {
      enabled: { type: Boolean, default: false },
      keyId: { type: String, trim: true },
      keySecret: { type: String, trim: true },
      webhookSecret: { type: String, trim: true }
    },
    phonepe: {
      enabled: { type: Boolean, default: false },
      environment: { type: String, enum: ['sandbox', 'production'], default: 'sandbox' },
      merchantId: { type: String, trim: true },
      saltKey: { type: String, trim: true },
      saltIndex: { type: String, trim: true, default: '1' }
    },
    payu: {
      enabled: { type: Boolean, default: false },
      environment: { type: String, enum: ['sandbox', 'production'], default: 'sandbox' },
      merchantKey: { type: String, trim: true },
      merchantSalt: { type: String, trim: true }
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
    },
    bankDetails: {
      enabled: { type: Boolean, default: false },
      accountHolderName: { type: String, trim: true },
      bankName: { type: String, trim: true },
      accountNumberEnc: { type: String, trim: true },
      accountNumberLast4: { type: String, trim: true },
      ifscCode: { type: String, trim: true, uppercase: true },
      accountType: { type: String, enum: ['current', 'savings'], default: 'current' },
      branchName: { type: String, trim: true },
      settlementNote: { type: String, trim: true }
    },
    vaultLock: {
      locked: { type: Boolean, default: false },
      lockedAt: { type: Date },
      lockedByEmail: { type: String, trim: true, lowercase: true },
      unlockedUntil: { type: Date, default: null },
      lastUnlockedByEmail: { type: String, trim: true, lowercase: true }
    }
  },
  ecosystemConnectors: {
    googleSheets: {
      enabled: { type: Boolean, default: false },
      spreadsheetId: { type: String, trim: true },
      sheetName: { type: String, trim: true, default: 'Leads' },
      serviceAccountEmail: { type: String, trim: true },
      privateKeyEnc: { type: String },
      webhookUrl: { type: String, trim: true },
      lastSyncedAt: { type: Date }
    },
    metaCatalog: {
      enabled: { type: Boolean, default: false },
      catalogId: { type: String, trim: true },
      itemCount: { type: Number, default: 0 },
      lastSyncedAt: { type: Date }
    },
    tally: {
      enabled: { type: Boolean, default: false },
      companyName: { type: String, trim: true },
      gstin: { type: String, trim: true }
    },
    googleCalendar: {
      enabled: { type: Boolean, default: false },
      calendarId: { type: String, trim: true }
    },
    googleReviews: {
      enabled: { type: Boolean, default: false },
      placeId: { type: String, trim: true },
      reviewUrl: { type: String, trim: true }
    },
    zapierPabbly: {
      enabled: { type: Boolean, default: false },
      inboundHookUrl: { type: String, trim: true }
    },
    shopify: {
      optInEnabled: { type: Boolean, default: false },
      shopDomain: { type: String, trim: true },
      accessTokenEnc: { type: String }
    },
    woocommerce: {
      optInEnabled: { type: Boolean, default: false },
      storeUrl: { type: String, trim: true },
      consumerKeyEnc: { type: String },
      consumerSecretEnc: { type: String }
    }
  },
  metaBillingStats: {
    savedInr: { type: Number, default: 0 },
    freeServiceConversations: { type: Number, default: 0 },
    ctwaFreeConversations: { type: Number, default: 0 },
    attributedRevenueInr: { type: Number, default: 0 },
    paymentsCollectedCount: { type: Number, default: 0 },
    bookingsConvertedCount: { type: Number, default: 0 },
    updatedAt: { type: Date }
  },
  securityPolicy: {
    allowedCidrs: { type: [String], default: [] },
    enforceIpAllowlist: { type: Boolean, default: false },
    ssoProvider: { type: String, enum: ['none', 'oidc', 'saml'], default: 'none' },
    ssoIssuerUrl: { type: String, trim: true },
    ssoClientId: { type: String, trim: true },
    ssoEntityId: { type: String, trim: true },
    ssoEnforced: { type: Boolean, default: false }
  },
  pipoUsage: {
    tasksUsed: { type: Number, default: 0 },
    quota: { type: Number, default: 1000 }
  },
  pipoCredits: {
    planTierKey: {
      type: String,
      enum: ['starter_2499', 'growth_4999', 'scale_9999', 'custom_19999'],
      default: 'starter_2499'
    },
    monthlyQuota: { type: Number, default: 1000 },
    monthlyRemaining: { type: Number, default: 1000 },
    topUpBalance: { type: Number, default: 0 },
    usedThisCycle: { type: Number, default: 0 },
    lifetimeUsed: { type: Number, default: 0 },
    cycleResetAt: { type: Date, default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) },
    branchAllocationEnabled: { type: Boolean, default: false },
    branchAllocations: [
      {
        branchId: { type: String, required: true, trim: true },
        branchName: { type: String, trim: true },
        balance: { type: Number, default: 0, min: 0 },
        allocatedTotal: { type: Number, default: 0, min: 0 },
        usedThisCycle: { type: Number, default: 0, min: 0 },
        lifetimeUsed: { type: Number, default: 0, min: 0 },
        updatedAt: { type: Date, default: Date.now }
      }
    ]
  },
  callingCredits: {
    didActive: { type: Boolean, default: false },
    didCount: { type: Number, default: 0 },
    monthlyQuota: { type: Number, default: 0 },
    monthlyRemaining: { type: Number, default: 0 },
    topUpBalance: { type: Number, default: 0 },
    usedThisCycle: { type: Number, default: 0 },
    lifetimeCreditsUsed: { type: Number, default: 0 },
    lifetimeMinutesUsed: { type: Number, default: 0 },
    cycleResetAt: { type: Date, default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) }
  },
  metaBilling: {
    mode: { type: String, enum: ['direct_to_meta'], default: 'direct_to_meta' },
    paymentStatus: { type: String, enum: ['active', 'payment_issue', 'unknown'], default: 'active' },
    lastPaymentIssueCode: { type: Number },
    lastPaymentIssueMessage: { type: String },
    lastPaymentIssueAt: { type: Date },
    cycleStartAt: { type: Date, default: () => new Date() },
    cycleBillableCount: { type: Number, default: 0 },
    cycleFreeTierCount: { type: Number, default: 0 },
    cycleCategoryCounts: {
      marketing: { type: Number, default: 0 },
      utility: { type: Number, default: 0 },
      authentication: { type: Number, default: 0 },
      service: { type: Number, default: 0 }
    },
    estimatedSpendInr: { type: Number, default: 0 },
    syncedSpendAmount: { type: Number },
    syncedCurrency: { type: String, default: 'INR' },
    syncedVolume: { type: Number },
    syncedCategoryBreakdown: [
      {
        category: { type: String },
        pricingType: { type: String },
        volume: { type: Number, default: 0 },
        cost: { type: Number, default: 0 },
        _id: false
      }
    ],
    lastSyncedAt: { type: Date },
    lastWebhookAt: { type: Date }
  },
  webhookEndpoints: [
    {
      id: { type: String, required: true, trim: true },
      name: { type: String, required: true, trim: true, maxlength: 100 },
      url: { type: String, required: true, trim: true, maxlength: 500 },
      secret: { type: String, required: true, trim: true },
      events: [{ type: String, trim: true }],
      enabled: { type: Boolean, default: true },
      httpMethod: {
        type: String,
        enum: ['POST', 'GET', 'PUT', 'PATCH', 'DELETE'],
        default: 'POST'
      },
      payloadFormat: {
        type: String,
        enum: ['JSON', 'FORM_DATA'],
        default: 'JSON'
      },
      customHeaders: { type: Schema.Types.Mixed, default: {} },
      queryParams: { type: Schema.Types.Mixed, default: {} },
      lastStatusCode: { type: Number },
      lastTriggeredAt: { type: Date },
      lastError: { type: String },
      failureCount: { type: Number, default: 0 },
      createdAt: { type: Date, default: Date.now },
      updatedAt: { type: Date, default: Date.now },
      _id: false
    }
  ],
  integrations: {
    metaAds: {
      enabled: { type: Boolean, default: false },
      pixelId: { type: String, trim: true },
      accessToken: { type: String, trim: true },
      testEventCode: { type: String, trim: true },
      pageId: { type: String, trim: true },
      adAccountId: { type: String, trim: true }
    },
    telephony: {
      enabled: { type: Boolean, default: false },
      provider: { type: String, enum: ['plivo', 'twilio'], default: 'plivo' },
      plivoAuthId: { type: String, trim: true },
      plivoAuthToken: { type: String, trim: true },
      plivoAppId: { type: String, trim: true },
      plivoPhoneNumber: { type: String, trim: true },
      didMonthlyFeeInr: { type: Number, default: 279 },
      didSetupFeeInr: { type: Number, default: 400 },
      didSetupPaid: { type: Boolean, default: false },
      kycStatus: { type: String, enum: ['unverified', 'pending', 'verified'], default: 'unverified' },
      simForwardingEnabled: { type: Boolean, default: false },
      specialSeriesType: { type: String, enum: ['none', '1800', '140', '1600'], default: 'none' },
      customQuoteRequired: { type: Boolean, default: false },
      twilioAccountSid: { type: String, trim: true },
      twilioAuthToken: { type: String, trim: true },
      twilioPhoneNumber: { type: String, trim: true }
    }
  },
  dbClusterUriKey: { type: String, trim: true },
  active: { type: Boolean, default: true }
}, { timestamps: true });

// Keep legacy billingStatus and normalized subscriptionStatus synchronized so
// requireActiveBilling checks and Cashfree/SaaS subscription lifecycles never drift.
TenantSchema.pre('save', function (next) {
  if (this.isModified('subscriptionStatus') && this.subscriptionStatus) {
    const derivedBilling = mapSubscriptionStatusToBillingStatus(this.subscriptionStatus);
    if (!this.isModified('billingStatus')) {
      this.billingStatus = derivedBilling;
    }
  } else if (this.isModified('billingStatus') && this.billingStatus) {
    if (!this.isModified('subscriptionStatus')) {
      this.subscriptionStatus = mapBillingStatusToSubscriptionStatus(this.billingStatus);
    }
  } else if (this.isNew) {
    if (this.subscriptionStatus && this.subscriptionStatus !== 'active' && this.billingStatus === 'active') {
      this.billingStatus = mapSubscriptionStatusToBillingStatus(this.subscriptionStatus);
    } else if (!this.subscriptionStatus && this.billingStatus) {
      this.subscriptionStatus = mapBillingStatusToSubscriptionStatus(this.billingStatus);
    }
  }
  next();
});

function syncUpdateSubscriptionBilling(query: any) {
  const upd = query?.getUpdate?.();
  if (!upd || typeof upd !== 'object' || Array.isArray(upd)) return;

  const setTarget = upd.$set && typeof upd.$set === 'object' ? upd.$set : null;
  const subVal = setTarget?.subscriptionStatus ?? upd.subscriptionStatus;
  const billVal = setTarget?.billingStatus ?? upd.billingStatus;

  if (subVal && !billVal) {
    const derivedBilling = mapSubscriptionStatusToBillingStatus(String(subVal));
    if (setTarget) setTarget.billingStatus = derivedBilling;
    else upd.billingStatus = derivedBilling;
  } else if (billVal && !subVal) {
    const derivedSub = mapBillingStatusToSubscriptionStatus(String(billVal));
    if (setTarget) setTarget.subscriptionStatus = derivedSub;
    else upd.subscriptionStatus = derivedSub;
  }
}

TenantSchema.pre('findOneAndUpdate', function () {
  syncUpdateSubscriptionBilling(this);
});
TenantSchema.pre('updateOne', function () {
  syncUpdateSubscriptionBilling(this);
});
TenantSchema.pre('updateMany', function () {
  syncUpdateSubscriptionBilling(this);
});

TenantSchema.post('save', function (doc: any) {
  if (doc?._id) invalidateAuthStatusCache({ tenantId: String(doc._id) });
});
TenantSchema.post('findOneAndUpdate', function (doc: any) {
  if (doc?._id) invalidateAuthStatusCache({ tenantId: String(doc._id) });
  else clearTenantAuthStatusCache();
});
TenantSchema.post('updateOne', function (this: any) {
  const f = this?.getFilter?.() || {};
  if (f._id) invalidateAuthStatusCache({ tenantId: String(f._id) });
  else clearTenantAuthStatusCache();
});
TenantSchema.post('updateMany', function () {
  clearTenantAuthStatusCache();
});

export const Tenant = mongoose.model<ITenant>('Tenant', TenantSchema);
export default Tenant;

// ── REDIS DISTRIBUTED CACHING HELPERS FOR HIGH-THROUGHPUT WEBHOOK ROUTING ──────
import { cacheGet, cacheSet, cacheDel } from '../resilience/redisClient';

/**
 * Strips all sensitive credentials & secrets from a Tenant plain object before
 * storing it in Redis so cache compromise never leaks API keys or webhook secrets.
 */
export function sanitizeTenantForCache(rawTenant: any): any {
  if (!rawTenant || typeof rawTenant !== 'object') return rawTenant;
  const clone: any = JSON.parse(JSON.stringify(rawTenant));

  if (Array.isArray(clone.channels)) {
    clone.channels = clone.channels.map((ch: any) => ({
      ...ch,
      accessToken: '',
    }));
  }

  if (clone.aiConfig && typeof clone.aiConfig === 'object') {
    clone.aiConfig.customApiKey = '';
  }

  if (clone.paymentGateways && typeof clone.paymentGateways === 'object') {
    if (clone.paymentGateways.cashfree) {
      clone.paymentGateways.cashfree.secretKey = '';
      clone.paymentGateways.cashfree.webhookSecret = '';
    }
    if (clone.paymentGateways.razorpay) {
      clone.paymentGateways.razorpay.keySecret = '';
      clone.paymentGateways.razorpay.webhookSecret = '';
    }
    if (clone.paymentGateways.phonepe) {
      clone.paymentGateways.phonepe.saltKey = '';
    }
    if (clone.paymentGateways.payu) {
      clone.paymentGateways.payu.merchantSalt = '';
    }
    if (clone.paymentGateways.stripe) {
      clone.paymentGateways.stripe.secretKey = '';
      clone.paymentGateways.stripe.webhookSecret = '';
    }
    if (clone.paymentGateways.bankDetails) {
      clone.paymentGateways.bankDetails.accountNumberEnc = '';
    }
  }

  if (clone.integrations && typeof clone.integrations === 'object') {
    if (clone.integrations.telephony) {
      clone.integrations.telephony.twilioAuthToken = '';
      clone.integrations.telephony.plivoAuthToken = '';
    }
    if (clone.integrations.metaAds) {
      clone.integrations.metaAds.accessToken = '';
    }
  }

  if (Array.isArray(clone.webhookEndpoints)) {
    clone.webhookEndpoints = clone.webhookEndpoints.map((ep: any) => ({
      ...ep,
      secret: '',
    }));
  }

  if (clone.ecosystemConnectors && typeof clone.ecosystemConnectors === 'object') {
    for (const connectorVal of Object.values(clone.ecosystemConnectors)) {
      if (connectorVal && typeof connectorVal === 'object') {
        for (const k of Object.keys(connectorVal as Record<string, any>)) {
          if (/secret|token|key|password/i.test(k)) {
            (connectorVal as Record<string, any>)[k] = '';
          }
        }
      }
    }
  }

  return clone;
}

/**
 * Resolves a Tenant by Meta Phone Number ID with sub-millisecond Redis caching.
 * Falls back transparently to MongoDB if Redis is offline or on cache miss.
 * Never stores secrets in Redis cache.
 */
export async function getTenantByPhoneNumberIdCached(phoneNumberId: string): Promise<ITenant | null> {
  const cacheKey = `cache:tenant:phone:${phoneNumberId}`;

  // 1. Check Redis cache (<1ms)
  try {
    const cached = await cacheGet<any>(cacheKey);
    if (cached && cached.__notFound === true) {
      return null;
    }
    if (cached) {
      return Tenant.hydrate(cached);
    }
  } catch (err) {
    // Continue to MongoDB on Redis failure
  }

  // 2. Query MongoDB on cache miss (active tenants only)
  const tenant = await Tenant.findOne({ 'channels.phoneNumberId': phoneNumberId, active: { $ne: false } });
  if (tenant) {
    // Cache strictly sanitized non-secret projection for 5 minutes (300 seconds)
    await cacheSet(cacheKey, sanitizeTenantForCache(tenant.toObject()), 300);
  } else {
    // Negative-cache misses for 60s to shield MongoDB from unknown-phone webhook floods
    await cacheSet(cacheKey, { __notFound: true }, 60);
  }
  return tenant;
}

/**
 * Invalidates the Redis cache for all phone numbers associated with a tenant,
 * plus any explicitly provided extra/removed phoneNumberIds.
 */
export async function invalidateTenantCache(
  tenant: ITenant,
  opts?: { extraPhoneNumberIds?: string[] }
): Promise<void> {
  const phoneIds = new Set<string>();
  if (tenant.channels && Array.isArray(tenant.channels)) {
    for (const ch of tenant.channels) {
      if (ch.phoneNumberId) {
        phoneIds.add(ch.phoneNumberId);
      }
    }
  }
  if (opts?.extraPhoneNumberIds) {
    for (const id of opts.extraPhoneNumberIds) {
      if (id) phoneIds.add(id);
    }
  }
  for (const id of phoneIds) {
    await cacheDel(`cache:tenant:phone:${id}`);
  }
  if (tenant?._id) {
    invalidateAuthStatusCache({ tenantId: String(tenant._id) });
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
