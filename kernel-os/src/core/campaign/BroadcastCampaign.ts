import mongoose, { Schema, Document } from 'mongoose';

export type CampaignStatus = 'draft' | 'scheduled' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled';

export interface IBroadcastCampaign extends Document {
  tenantId: mongoose.Types.ObjectId;
  vertical?: 'dental' | 'salon' | 'developer_os' | 'broker_os';
  createdBy: mongoose.Types.ObjectId; // User who created it
  
  name: string;
  description?: string;

  // Template configuration
  templateName: string;
  templateLanguage: string;
  templateParams: string[]; // Body variable values e.g. ['Dr. Sharma', 'Tuesday 10 AM']
  channelPhoneNumberId?: string; // Which number to send from (default: tenant default)
  senderMode?: 'single_channel' | 'assigned_agent_channel' | 'contact_last_channel';
  mediaHeaderUrl?: string; // Attached campaign image / PDF brochure / video

  // Domain & Safety Context
  domainContext?: {
    industry?: string;
    filters?: Record<string, any>;
  };
  pacing?: {
    ratePerSecond?: number;
    quietHoursEnabled?: boolean;
  };

  // Audience Segmentation Filters (MongoDB query conditions applied to Customer collection)
  segmentFilters: {
    customerIds?: string[];       // Optional explicit list of checked contact IDs
    tags?: string[];              // Include customers with ANY of these tags
    leadStages?: string[];        // Include customers in these pipeline stages
    chatStatus?: string[];        // e.g. ['resolved', 'expired']
    excludeOptedOut: boolean;     // Always true :  safety guard
    lastInteractionBeforeDays?: number; // Dormant customers (e.g. >30 days since last message)
    lastInteractionAfterDays?: number;  // Recent customers (e.g. <7 days)
    channelLabel?: string;        // Segment by branch/number
  };

  // Scheduling
  scheduledAt: Date;         // When to start sending
  timezone: string;          // e.g. 'Asia/Kolkata'

  // Live Progress Tracking
  status: CampaignStatus;
  totalRecipients: number;   // Calculated on creation
  queuedCount: number;       // ScheduledMessage records created
  sentCount: number;
  deliveredCount: number;
  readCount: number;
  repliedCount: number;
  failedCount: number;
  optOutCount: number;       // Customers skipped due to optOut
  retargetFromCampaignId?: mongoose.Types.ObjectId;
  retargetSegment?: string;

  // Pre-Flight Validation Results
  estimatedCost: number;     // INR = totalRecipients × 0.85
  walletBalanceAtCreation: number;
  walletSufficientAtCreation: boolean;
  
  // Errors & Audit
  failureReason?: string;    // Why campaign failed (insufficient wallet, API error, etc.)
  startedAt?: Date;
  completedAt?: Date;
  
  createdAt: Date;
  updatedAt: Date;
}

const BroadcastCampaignSchema = new Schema<IBroadcastCampaign>({
  tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  vertical: {
    type: String,
    enum: ['dental', 'salon', 'developer_os', 'broker_os'],
    index: true
  },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  
  name: { type: String, required: true, trim: true },
  description: { type: String, trim: true },
  
  templateName: { type: String, required: true },
  templateLanguage: { type: String, default: 'en' },
  templateParams: [{ type: String }],
  channelPhoneNumberId: { type: String },
  senderMode: {
    type: String,
    enum: ['single_channel', 'assigned_agent_channel', 'contact_last_channel'],
    default: 'single_channel'
  },
  mediaHeaderUrl: { type: String },

  domainContext: {
    industry: { type: String },
    filters: { type: Schema.Types.Mixed }
  },
  pacing: {
    ratePerSecond: { type: Number, default: 80 },
    quietHoursEnabled: { type: Boolean, default: true }
  },

  segmentFilters: {
    customerIds: [{ type: String }],
    tags: [{ type: String }],
    leadStages: [{ type: String }],
    chatStatus: [{ type: String }],
    excludeOptedOut: { type: Boolean, default: true },
    lastInteractionBeforeDays: { type: Number },
    lastInteractionAfterDays: { type: Number },
    channelLabel: { type: String }
  },

  scheduledAt: { type: Date, required: true, index: true },
  timezone: { type: String, default: 'Asia/Kolkata' },

  status: {
    type: String,
    enum: ['draft', 'scheduled', 'running', 'paused', 'completed', 'failed', 'cancelled'],
    default: 'draft',
    index: true
  },
  totalRecipients: { type: Number, default: 0 },
  queuedCount: { type: Number, default: 0 },
  sentCount: { type: Number, default: 0 },
  deliveredCount: { type: Number, default: 0 },
  readCount: { type: Number, default: 0 },
  repliedCount: { type: Number, default: 0 },
  failedCount: { type: Number, default: 0 },
  optOutCount: { type: Number, default: 0 },
  retargetFromCampaignId: { type: Schema.Types.ObjectId, ref: 'BroadcastCampaign' },
  retargetSegment: { type: String },

  estimatedCost: { type: Number, default: 0 },
  walletBalanceAtCreation: { type: Number, default: 0 },
  walletSufficientAtCreation: { type: Boolean, default: false },
  
  failureReason: { type: String },
  startedAt: { type: Date },
  completedAt: { type: Date }
}, { timestamps: true });

BroadcastCampaignSchema.index({ tenantId: 1, status: 1 });
BroadcastCampaignSchema.index({ tenantId: 1, scheduledAt: 1 });

export default mongoose.model<IBroadcastCampaign>('BroadcastCampaign', BroadcastCampaignSchema);
