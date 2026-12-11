import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../auth/tenantQueryPlugin';

export type CampaignStatus =
  | 'draft'
  | 'pending_approval'
  | 'scheduled'
  | 'running'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'rejected';

export interface IBroadcastCampaign extends Document {
  tenantId: mongoose.Types.ObjectId;
  vertical?: 'dental' | 'salon' | 'developer_os' | 'broker_os';
  createdBy: mongoose.Types.ObjectId; // User who created it
  
  name: string;
  description?: string;

  // Template configuration
  templateName: string;
  templateLanguage: string;
  templateCategory?: 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';
  templateParams: string[]; // Body variable values e.g. ['Dr. Sharma', 'Tuesday 10 AM']
  channelPhoneNumberId?: string; // Which number to send from (default: tenant default)
  senderMode?: 'single_channel' | 'assigned_agent_channel' | 'contact_last_channel';
  mediaHeaderUrl?: string; // Attached campaign image / PDF brochure / video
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
    winner?: 'A' | 'B' | null;
    stats?: {
      aSent: number;
      bSent: number;
      aReads: number;
      bReads: number;
      aReplies: number;
      bReplies: number;
    };
  };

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
  broadcastGroupId?: mongoose.Types.ObjectId;
  segmentFilters: {
    broadcastGroupId?: string;
    customerIds?: string[];       // Optional explicit list of checked contact IDs
    tags?: string[];              // Include customers with ANY of these tags
    leadStages?: string[];        // Include customers in these pipeline stages
    chatStatus?: string[];        // e.g. ['resolved', 'expired']
    excludeOptedOut: boolean;     // Always true :  safety guard
    lastInteractionBeforeDays?: number; // Dormant customers (e.g. >30 days since last message)
    lastInteractionAfterDays?: number;  // Recent customers (e.g. <7 days)
    channelLabel?: string;        // Segment by branch/number
    dynamicRules?: {
      logic?: 'AND' | 'OR';
      conditions?: Array<{
        field: string;
        operator: string;
        value?: any;
      }>;
    };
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
  buttonClickCount: number;
  buttonClickedCustomerIds: string[];
  failedCount: number;
  optOutCount: number;       // Customers skipped due to optOut
  retargetFromCampaignId?: mongoose.Types.ObjectId;
  retargetSegment?: string;

  // Pre-Flight Validation Results
  estimatedCost: number;     // INR = totalRecipients × category rate
  walletBalanceAtCreation: number;
  walletSufficientAtCreation: boolean;
  
  // Errors & Audit
  approvedBy?: mongoose.Types.ObjectId;
  approvedAt?: Date;
  rejectedBy?: mongoose.Types.ObjectId;
  rejectedAt?: Date;
  rejectedReason?: string;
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
  templateCategory: { type: String, enum: ['MARKETING', 'UTILITY', 'AUTHENTICATION'] },
  templateParams: [{ type: String }],
  channelPhoneNumberId: { type: String },
  senderMode: {
    type: String,
    enum: ['single_channel', 'assigned_agent_channel', 'contact_last_channel'],
    default: 'single_channel'
  },
  mediaHeaderUrl: { type: String },
  channelMode: {
    type: String,
    enum: ['whatsapp', 'ai_voice_broadcast'],
    default: 'whatsapp',
  },
  voiceScript: { type: String },
  frequencyCapHours: { type: Number, min: 0, max: 720 },
  csvVariableMap: { type: Schema.Types.Mixed },
  abTest: {
    enabled: { type: Boolean, default: false },
    splitPercent: { type: Number, min: 10, max: 90, default: 50 },
    variantBTemplateName: { type: String },
    variantBTemplateParams: { type: [String], default: [] },
    metric: { type: String, enum: ['read_rate', 'reply_rate', 'click_rate'], default: 'reply_rate' },
    winner: { type: String, enum: ['A', 'B', null], default: null },
    stats: {
      aSent: { type: Number, default: 0 },
      bSent: { type: Number, default: 0 },
      aReads: { type: Number, default: 0 },
      bReads: { type: Number, default: 0 },
      aReplies: { type: Number, default: 0 },
      bReplies: { type: Number, default: 0 },
    },
  },

  domainContext: {
    industry: { type: String },
    filters: { type: Schema.Types.Mixed }
  },
  pacing: {
    ratePerSecond: { type: Number, default: 80 },
    quietHoursEnabled: { type: Boolean, default: true }
  },

  broadcastGroupId: { type: Schema.Types.ObjectId, ref: 'BroadcastGroup', index: true },
  segmentFilters: {
    broadcastGroupId: { type: String },
    customerIds: [{ type: String }],
    tags: [{ type: String }],
    leadStages: [{ type: String }],
    chatStatus: [{ type: String }],
    excludeOptedOut: { type: Boolean, default: true },
    lastInteractionBeforeDays: { type: Number },
    lastInteractionAfterDays: { type: Number },
    channelLabel: { type: String },
    dynamicRules: { type: Schema.Types.Mixed },
  },

  scheduledAt: { type: Date, required: true, index: true },
  timezone: { type: String, default: 'Asia/Kolkata' },

  status: {
    type: String,
    enum: ['draft', 'pending_approval', 'scheduled', 'running', 'paused', 'completed', 'failed', 'cancelled', 'rejected'],
    default: 'draft',
    index: true
  },
  totalRecipients: { type: Number, default: 0 },
  queuedCount: { type: Number, default: 0 },
  sentCount: { type: Number, default: 0 },
  deliveredCount: { type: Number, default: 0 },
  readCount: { type: Number, default: 0 },
  repliedCount: { type: Number, default: 0 },
  buttonClickCount: { type: Number, default: 0 },
  buttonClickedCustomerIds: { type: [String], default: [] },
  failedCount: { type: Number, default: 0 },
  optOutCount: { type: Number, default: 0 },
  retargetFromCampaignId: { type: Schema.Types.ObjectId, ref: 'BroadcastCampaign' },
  retargetSegment: { type: String },

  estimatedCost: { type: Number, default: 0 },
  walletBalanceAtCreation: { type: Number, default: 0 },
  walletSufficientAtCreation: { type: Boolean, default: false },
  
  approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  approvedAt: { type: Date },
  rejectedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  rejectedAt: { type: Date },
  rejectedReason: { type: String },
  failureReason: { type: String },
  startedAt: { type: Date },
  completedAt: { type: Date }
}, { timestamps: true });

BroadcastCampaignSchema.index({ tenantId: 1, status: 1 });
BroadcastCampaignSchema.index({ tenantId: 1, scheduledAt: 1 });
BroadcastCampaignSchema.plugin(tenantQueryPlugin);

export default mongoose.model<IBroadcastCampaign>('BroadcastCampaign', BroadcastCampaignSchema);
