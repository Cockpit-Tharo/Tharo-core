import mongoose, { Schema, Document } from 'mongoose';

export type WebhookInboxSource =
  | 'meta_whatsapp'
  | 'meta_instagram'
  | 'cashfree'
  | 'razorpay'
  | 'stripe';

export type WebhookInboxStatus = 'pending' | 'processing' | 'processed' | 'failed';

export interface IWebhookInbox extends Document {
  source: WebhookInboxSource;
  tenantId?: mongoose.Types.ObjectId;
  incomingPhoneNumberId?: string;
  idempotencyKey?: string;
  rawPayload: any;
  headers: Record<string, string>;
  status: WebhookInboxStatus;
  attempts: number;
  maxAttempts: number;
  nextRetryAt: Date;
  lockedAt?: Date;
  processedAt?: Date;
  lastError?: string;
  createdAt: Date;
  updatedAt: Date;
}

const WebhookInboxSchema = new Schema<IWebhookInbox>(
  {
    source: {
      type: String,
      enum: ['meta_whatsapp', 'meta_instagram', 'cashfree', 'razorpay', 'stripe'],
      required: true,
    },
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: false },
    incomingPhoneNumberId: { type: String },
    idempotencyKey: { type: String },
    rawPayload: { type: Schema.Types.Mixed, required: true },
    headers: { type: Schema.Types.Mixed, default: {} },
    status: {
      type: String,
      enum: ['pending', 'processing', 'processed', 'failed'],
      default: 'pending',
    },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 5 },
    nextRetryAt: { type: Date, default: () => new Date() },
    lockedAt: { type: Date },
    processedAt: { type: Date },
    lastError: { type: String },
  },
  { timestamps: true }
);

WebhookInboxSchema.index({ status: 1, nextRetryAt: 1 });
WebhookInboxSchema.index({ tenantId: 1, createdAt: -1 });
// 14-day TTL for M0 storage protection
WebhookInboxSchema.index({ createdAt: 1 }, { expireAfterSeconds: 14 * 24 * 60 * 60 });

export default mongoose.model<IWebhookInbox>('WebhookInbox', WebhookInboxSchema);
