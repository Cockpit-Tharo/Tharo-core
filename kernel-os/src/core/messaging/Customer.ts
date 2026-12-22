import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../auth/tenantQueryPlugin';

export interface ICustomer extends Document {
  tenantId: mongoose.Types.ObjectId;
  lastChannelPhoneNumberId?: string; // Specific branch number they interacted with
  channelLabel?: string;             // e.g. "Andheri Branch"
  
  // Identity
  name: string;
  whatsappName?: string;             // Push name received from Meta Webhook
  phone?: string;                    // Normalized E.164 (+919876543210); optional when bsuid is set
  bsuid?: string;                    // Meta Business-Scoped User ID (e.g. "US.13491208655302741918")
  parentBsuid?: string;              // Optional portfolio-level parent BSUID
  whatsappUsername?: string;         // Optional WhatsApp @username handle
  email?: string;
  metaLeadId?: string;               // Meta Lead Ads leadgen_id for CAPI Conversion Leads
  metaAdId?: string;                 // Meta Ad ID (critical for creative-level demographic attribution)
  metaCampaignId?: string;           // Meta Campaign ID
  metaFormId?: string;               // Meta Instant Form ID

  // Assignment & Team
  assignedTo?: mongoose.Types.ObjectId;
  collaborators: mongoose.Types.ObjectId[];
  pinnedBy?: mongoose.Types.ObjectId[];
  manualUnreadBy?: mongoose.Types.ObjectId[];
  tags: string[];

  // Dynamic Custom Fields (Supplied by IVerticalAdapter)
  // Dental: toothNumber, allergies, chiefComplaint
  // Real Estate: propertyType, budgetRange, siteVisitDate
  // Salon: preferredStylist, hairTexture
  customFields: Map<string, any>;

  // Lifecycle & Pipeline State
  chatStatus: 'open' | 'awaiting_reply' | 'resolved' | 'expired';
  leadStage: string;                 // e.g. 'new_lead' | 'consultation_booked' | 'won'
  chatQueue: string;                 // Department routing (e.g. 'Support', 'Billing')

  // Operational Timestamps & Edge Cases
  botMutedUntil?: Date;              // CoEx Human Takeover Lock (45-min snooze)
  botMode?: 'pipo' | 'human';        // Explicit thread-level Pipo AI 24x7 vs Human mode
  snoozedUntil?: Date;               // Inbox conversation snooze alarm
  snoozeReason?: string;
  aiReplyCount?: number;
  aiAutoReplyDisabled?: boolean;
  lastMessageReceivedAt?: Date;      // Critical for Smart 24-Hour Cost Window
  lastMessageSentAt?: Date;
  ctwaFreeEntryPointExpiresAt?: Date; // Active 72-hour Click-to-WhatsApp Ad free window
  lastInteraction: Date;
  resolvedAt?: Date;
  slaBreached: boolean;
  needsReply?: boolean;
  slaReassignedAt?: Date;
  sourceChannel?: 'whatsapp' | 'instagram' | 'web' | 'web_widget' | '99acres' | 'magicbricks' | 'housing' | 'google_ads' | 'meta_ads' | 'manual';
  instagramScopedId?: string;
  cxRisk?: { flagged: boolean; reason?: string; severity?: 'medium' | 'high' | 'critical'; flaggedAt?: Date };
  optOut: boolean;                   // Triggered if customer says 'STOP'
  callPermissionGranted?: boolean;
  callPermissionUpdatedAt?: Date;
  isDeleted: boolean;
  deletedAt?: Date;

  pendingNumericMenu?: {
    templateName?: string;
    workflowKey?: string;
    appointmentId?: string;
    vertical?: string;
    options: Array<{
      index: number;
      label: string;
      actionId: string;
      payload?: Record<string, any>;
    }>;
    createdAt: Date;
    expiresAt: Date;
  };
  
  createdAt: Date;
  updatedAt: Date;
}

const CustomerSchema = new Schema<ICustomer>({
  tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  lastChannelPhoneNumberId: { type: String, index: true },
  channelLabel: { type: String },

  name: { type: String, required: true, trim: true },
  whatsappName: { type: String, trim: true },
  phone: { type: String, required: false, trim: true, index: true },
  bsuid: { type: String, trim: true, index: true },
  parentBsuid: { type: String, trim: true },
  whatsappUsername: { type: String, trim: true },
  email: { type: String, trim: true, lowercase: true },
  metaLeadId: { type: String, trim: true, index: true },
  metaAdId: { type: String, trim: true, index: true },
  metaCampaignId: { type: String, trim: true },
  metaFormId: { type: String, trim: true },

  assignedTo: { type: Schema.Types.ObjectId, ref: 'User' },
  collaborators: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  pinnedBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  manualUnreadBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  tags: [{ type: String, index: true }],

  customFields: { type: Map, of: Schema.Types.Mixed, default: {} },

  chatStatus: {
    type: String,
    enum: ['open', 'awaiting_reply', 'resolved', 'expired'],
    default: 'open',
    index: true
  },
  leadStage: { type: String, default: 'new_lead', index: true },
  chatQueue: { type: String, default: 'General' },

  botMutedUntil: { type: Date },
  botMode: { type: String, enum: ['pipo', 'human'], default: 'pipo' },
  snoozedUntil: { type: Date, index: true },
  snoozeReason: { type: String },
  aiReplyCount: { type: Number, default: 0 },
  aiAutoReplyDisabled: { type: Boolean, default: false },
  lastMessageReceivedAt: { type: Date },
  lastMessageSentAt: { type: Date },
  ctwaFreeEntryPointExpiresAt: { type: Date },
  lastInteraction: { type: Date, default: Date.now },
  resolvedAt: { type: Date, index: true },
  slaBreached: { type: Boolean, default: false, index: true },
  needsReply: { type: Boolean, default: false, index: true },
  slaReassignedAt: { type: Date },
  sourceChannel: {
    type: String,
    enum: ['whatsapp', 'instagram', 'web', 'web_widget', '99acres', 'magicbricks', 'housing', 'google_ads', 'meta_ads', 'manual'],
    default: 'whatsapp',
    index: true
  },
  instagramScopedId: { type: String, trim: true, index: true },
  cxRisk: {
    flagged: { type: Boolean, default: false },
    reason: { type: String },
    severity: { type: String, enum: ['medium', 'high', 'critical'] },
    flaggedAt: { type: Date }
  },
  optOut: { type: Boolean, default: false },
  callPermissionGranted: { type: Boolean, default: false },
  callPermissionUpdatedAt: { type: Date },
  isDeleted: { type: Boolean, default: false, index: true },
  deletedAt: { type: Date },

  pendingNumericMenu: {
    templateName: { type: String },
    workflowKey: { type: String },
    appointmentId: { type: String },
    vertical: { type: String },
    options: [
      {
        index: { type: Number, required: true },
        label: { type: String, required: true },
        actionId: { type: String, required: true },
        payload: { type: Schema.Types.Mixed },
        _id: false
      }
    ],
    createdAt: { type: Date },
    expiresAt: { type: Date }
  }
}, { timestamps: true });

// Require at least one contact/messaging identifier
CustomerSchema.pre('validate', function (next) {
  if (!this.phone && !this.bsuid && !this.instagramScopedId && !this.email) {
    return next(
      new Error('Customer requires at least a phone number, BSUID, Instagram ID, or email.')
    );
  }
  next();
});

// Compound partial indexes guaranteeing phone and BSUID uniqueness per tenant when present
CustomerSchema.index(
  { tenantId: 1, phone: 1 },
  { unique: true, partialFilterExpression: { phone: { $type: 'string', $gt: '' } } }
);
CustomerSchema.index(
  { tenantId: 1, bsuid: 1 },
  { unique: true, partialFilterExpression: { bsuid: { $type: 'string', $gt: '' } } }
);
CustomerSchema.index({ tenantId: 1, chatStatus: 1 });
CustomerSchema.index({ tenantId: 1, leadStage: 1 });
CustomerSchema.index({ tenantId: 1, chatQueue: 1, chatStatus: 1 });
CustomerSchema.index({ tenantId: 1, isDeleted: 1, lastInteraction: -1 });
CustomerSchema.index({ tenantId: 1, assignedTo: 1, chatStatus: 1 });
CustomerSchema.index({ tenantId: 1, instagramScopedId: 1 }, { sparse: true });
CustomerSchema.index({ tenantId: 1, snoozedUntil: 1 }, { sparse: true });
CustomerSchema.index({ chatStatus: 1, lastMessageReceivedAt: 1 });
CustomerSchema.plugin(tenantQueryPlugin);

export default mongoose.model<ICustomer>('Customer', CustomerSchema);
