import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../auth/tenantQueryPlugin';

export interface IScheduledMessage extends Document {
  tenantId: mongoose.Types.ObjectId;
  customerId?: mongoose.Types.ObjectId;
  channelPhoneNumberId?: string; // Specific branch number to send from
  recipientPhone?: string;
  recipientBsuid?: string;

  campaignId?: mongoose.Types.ObjectId; // Optional link to broadcast campaign

  jobType: 'appointment_reminder' | 'review_followup' | 'drip_nurture' | 'broadcast' | 'one_to_one' | 'reminder' | 'ai_auto_reply' | 'coex_history_sync' | 'custom';
  priority: number; // 1 = Highest (Transactional / OTP / Reminders), 10 = Lowest (Bulk Broadcast)
  scheduledAt: Date;
  status: 'pending' | 'processing' | 'paused' | 'sent' | 'failed' | 'cancelled';
  pausedReason?: string;
  pausedAt?: Date;
  deliveryStatus?: 'pending' | 'sent' | 'delivered' | 'read' | 'failed';
  whatsappMessageId?: string;
  deliveredAt?: Date;
  readAt?: Date;
  repliedAt?: Date;
  clickedAt?: Date;
  clickedButtonText?: string;

  payload: {
    templateName?: string;
    templateLanguage?: string;
    components?: any[];
    headerParams?: any[];
    buttonParams?: any[];
    forceTemplate?: boolean;
    customText?: string;
    mediaUrl?: string;
    interactive?: any;
    workflowRunId?: string;
    nextNodeId?: string;
    appointmentId?: string;
    menuContext?: any;
    reminderText?: string;
    createdByUserId?: string;
    mentionedUserIds?: string[];
    abVariant?: 'A' | 'B';
    channelMode?: 'whatsapp' | 'ai_voice_broadcast';
    voiceScript?: string;
    aiReplyContext?: any;
    channelId?: string;
  };

  lockedAt?: Date;       // Timestamp when a ticker node claims the job
  attempts: number;
  maxAttempts: number;
  lastError?: string;
  executedAt?: Date;

  createdAt: Date;
  updatedAt: Date;
}

const ScheduledMessageSchema = new Schema<IScheduledMessage>({
  tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: false, index: true },
  channelPhoneNumberId: { type: String },
  recipientPhone: { type: String, required: false },
  recipientBsuid: { type: String, trim: true },
  campaignId: { type: Schema.Types.ObjectId, ref: 'BroadcastCampaign', index: true },

  jobType: {
    type: String,
    enum: ['appointment_reminder', 'review_followup', 'drip_nurture', 'broadcast', 'one_to_one', 'reminder', 'ai_auto_reply', 'coex_history_sync', 'custom'],
    required: true,
    index: true
  },
  priority: {
    type: Number,
    default: 5,
    index: true
  },
  scheduledAt: { type: Date, required: true, index: true },
  status: {
    type: String,
    enum: ['pending', 'processing', 'paused', 'sent', 'failed', 'cancelled'],
    default: 'pending',
    index: true
  },
  pausedReason: { type: String, trim: true },
  pausedAt: { type: Date },
  deliveryStatus: {
    type: String,
    enum: ['pending', 'sent', 'delivered', 'read', 'failed'],
    default: 'pending',
    index: true
  },
  whatsappMessageId: { type: String, index: true, sparse: true },
  deliveredAt: { type: Date },
  readAt: { type: Date },
  repliedAt: { type: Date },
  clickedAt: { type: Date },
  clickedButtonText: { type: String },

  payload: {
    templateName: { type: String },
    templateLanguage: { type: String, default: 'en' },
    components: { type: [Schema.Types.Mixed], default: [] },
    customText: { type: String },
    mediaUrl: { type: String },
    interactive: { type: Schema.Types.Mixed },
    workflowRunId: { type: String },
    nextNodeId: { type: String },
    appointmentId: { type: String },
    menuContext: { type: Schema.Types.Mixed },
    reminderText: { type: String },
    createdByUserId: { type: String },
    mentionedUserIds: { type: [String], default: [] },
    abVariant: { type: String },
    channelMode: { type: String },
    voiceScript: { type: String },
    aiReplyContext: { type: Schema.Types.Mixed },
  },

  lockedAt: { type: Date },
  attempts: { type: Number, default: 0 },
  maxAttempts: { type: Number, default: 3 },
  lastError: { type: String },
  executedAt: { type: Date }
}, { timestamps: true });

// CRITICAL INDEX: Used by the 1-minute ticker to query and lock due jobs atomically in < 1ms
ScheduledMessageSchema.index({ status: 1, scheduledAt: 1, priority: 1 });
ScheduledMessageSchema.index({ status: 1, lockedAt: 1 });
ScheduledMessageSchema.index({ 'payload.appointmentId': 1, jobType: 1, status: 1 });
ScheduledMessageSchema.index({ 'payload.workflowRunId': 1, status: 1 });
ScheduledMessageSchema.index({ campaignId: 1, status: 1 });
ScheduledMessageSchema.index({ tenantId: 1, jobType: 1, status: 1, executedAt: 1 });
ScheduledMessageSchema.index({ tenantId: 1, customerId: 1, jobType: 1, status: 1 });

// Automated TTL index: Completed/Failed/Cancelled jobs are purged after 30 days to keep DB under 512MB
ScheduledMessageSchema.index({ executedAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });
ScheduledMessageSchema.plugin(tenantQueryPlugin);

export default mongoose.model<IScheduledMessage>('ScheduledMessage', ScheduledMessageSchema);
