import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export type MessageJobAutoStage =
  | 'invite'
  | 'rsvp_nudge'
  | 'travel_nudge'
  | 'daily_brief'
  | 'prep_t2h'
  | 'pickup_t3h'
  | 'delay_alert'
  | 'venue_swap'
  | 'room_published'
  | 'memories_ready'
  | 'retention_warning'
  | 'custom_group'
  | 'live_chained_update'
  | 'host_daily_digest'
  | 'crew_driver_waiting'
  | 'crew_pass_briefing'
  | 'vendor_snapshot'
  | 'automation_rule'
  | 'pipo_concierge';

export type MessageJobStatus =
  | 'queued'
  | 'processing'
  | 'paused_sender_offboarded'
  | 'sent'
  | 'cancelled'
  | 'failed'
  | 'simulated';

export interface IMessageJob extends Document {
  agencyId: Types.ObjectId;
  weddingId: Types.ObjectId;
  campaignId?: string;
  campaignTitle?: string;
  pricingCategory?: 'UTILITY' | 'MARKETING' | 'SERVICE';
  householdId?: Types.ObjectId;
  memberId?: Types.ObjectId;
  recipientPhoneE164: string;
  recipientName?: string;
  idempotencyKey: string;
  triggerType: 'auto' | 'manual_custom';
  autoStage: MessageJobAutoStage;
  ceremonyId?: Types.ObjectId;
  templateCategory: 'service_24h' | 'utility_template' | 'wa_me_fallback';
  templateName?: string;
  templateLanguage?: string;
  clientMessageId?: string;
  resolvedBody: string;
  templateVariables: string[];
  portalLink?: string;
  scheduledFor: Date;
  priority: number; // 1 = live alert/OTP, 2 = logistics, 3 = manual custom, 4 = nudge
  status: MessageJobStatus;
  lockedAt?: Date;
  pausedReason?: string;
  pausedAt?: Date;
  attempts: number;
  lastError?: string;
  wamid?: string;
  replyToWamid?: string;
  quotedText?: string;
  quotedSender?: string;
  plannerReaction?: string;
  guestReaction?: string;
  deliveryStatus?: 'sent' | 'delivered' | 'read' | 'failed' | 'simulated';
  sentAt?: Date;
  deliveredAt?: Date;
  readAt?: Date;
  hiddenInCrm?: boolean;
  isDemoSimulated: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const MessageJobSchema = new Schema<IMessageJob>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    weddingId: { type: Schema.Types.ObjectId, required: true, index: true },
    campaignId: { type: String, index: true, sparse: true },
    campaignTitle: { type: String, trim: true },
    pricingCategory: { type: String, enum: ['UTILITY', 'MARKETING', 'SERVICE'] },
    householdId: { type: Schema.Types.ObjectId, index: true },
    memberId: { type: Schema.Types.ObjectId },
    recipientPhoneE164: { type: String, required: true, trim: true, index: true },
    recipientName: { type: String },
    idempotencyKey: { type: String, required: true, unique: true },
    triggerType: { type: String, enum: ['auto', 'manual_custom'], default: 'auto' },
    autoStage: {
      type: String,
      enum: [
        'invite',
        'rsvp_nudge',
        'travel_nudge',
        'daily_brief',
        'prep_t2h',
        'pickup_t3h',
        'delay_alert',
        'venue_swap',
        'room_published',
        'memories_ready',
        'retention_warning',
        'custom_group',
        'live_chained_update',
        'host_daily_digest',
        'crew_driver_waiting',
        'crew_pass_briefing',
        'vendor_snapshot',
        'automation_rule',
        'pipo_concierge',
      ],
      required: true,
    },
    ceremonyId: { type: Schema.Types.ObjectId, index: true },
    templateCategory: {
      type: String,
      enum: ['service_24h', 'utility_template', 'wa_me_fallback'],
      default: 'utility_template',
    },
    templateName: { type: String },
    templateLanguage: { type: String, trim: true, default: 'en' },
    clientMessageId: { type: String, trim: true, index: true, sparse: true },
    resolvedBody: { type: String, required: true },
    templateVariables: { type: [String], default: [] },
    portalLink: { type: String },
    scheduledFor: { type: Date, required: true, index: true },
    priority: { type: Number, default: 3, min: 1, max: 5 },
    status: {
      type: String,
      enum: ['queued', 'processing', 'paused_sender_offboarded', 'sent', 'cancelled', 'failed', 'simulated'],
      default: 'queued',
      index: true,
    },
    lockedAt: { type: Date },
    pausedReason: { type: String, trim: true },
    pausedAt: { type: Date },
    attempts: { type: Number, default: 0 },
    lastError: { type: String },
    wamid: { type: String, index: true, sparse: true },
    replyToWamid: { type: String, trim: true },
    quotedText: { type: String, trim: true },
    quotedSender: { type: String, trim: true },
    plannerReaction: { type: String, trim: true, default: '' },
    guestReaction: { type: String, trim: true, default: '' },
    deliveryStatus: { type: String, enum: ['sent', 'delivered', 'read', 'failed', 'simulated'] },
    sentAt: { type: Date },
    deliveredAt: { type: Date },
    readAt: { type: Date },
    hiddenInCrm: { type: Boolean, default: false },
    isDemoSimulated: { type: Boolean, default: false },
  },
  { timestamps: true }
);

MessageJobSchema.index({ status: 1, priority: 1, scheduledFor: 1 });
MessageJobSchema.index({ weddingId: 1, status: 1, priority: 1, scheduledFor: 1 });
MessageJobSchema.index({ weddingId: 1, householdId: 1, autoStage: 1, status: 1 });
MessageJobSchema.index({ sentAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });
MessageJobSchema.index(
  { updatedAt: 1 },
  {
    expireAfterSeconds: 90 * 24 * 60 * 60,
    partialFilterExpression: {
      status: { $in: ['sent', 'failed', 'cancelled', 'simulated'] },
    },
  }
);
MessageJobSchema.index({ weddingId: 1, ceremonyId: 1, autoStage: 1, status: 1 });

export default function getMessageJobModel() {
  return getWeddingModel<IMessageJob>('WeddingMessageJob', MessageJobSchema, 'messageJobs');
}
