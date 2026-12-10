import mongoose, { Schema, Document } from 'mongoose';

/**
 * WebhookDeadLetter: Captures failed webhook payloads for manual replay.
 * Prevents silent data loss when MongoDB is temporarily unavailable during webhook processing.
 */
export interface IWebhookDeadLetter extends Document {
  tenantId?: mongoose.Types.ObjectId;
  source?: string;
  rawPayload: object;              // Original webhook body
  headers: Record<string, string>; // Original request headers (signature etc.)
  incomingPhoneNumberId?: string;
  
  status: 'pending_replay' | 'processing' | 'replayed' | 'unresolvable';
  errorMessage: string;
  
  retryCount: number;
  maxRetries: number;
  nextRetryAt?: Date;
  lockedAt?: Date;
  lastRetryAt?: Date;
  resolvedAt?: Date;
  
  createdAt: Date;
}

const WebhookDeadLetterSchema = new Schema<IWebhookDeadLetter>({
  tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: false },
  source: { type: String, default: 'meta_whatsapp' },
  rawPayload: { type: Schema.Types.Mixed, required: true },
  headers: { type: Schema.Types.Mixed, default: {} },
  incomingPhoneNumberId: { type: String, index: true },
  
  status: {
    type: String,
    enum: ['pending_replay', 'processing', 'replayed', 'unresolvable'],
    default: 'pending_replay',
    index: true
  },
  errorMessage: { type: String, required: true },
  
  retryCount: { type: Number, default: 0 },
  maxRetries: { type: Number, default: 3 },
  nextRetryAt: { type: Date, default: () => new Date() },
  lockedAt: { type: Date },
  lastRetryAt: { type: Date },
  resolvedAt: { type: Date }
}, { 
  timestamps: { createdAt: true, updatedAt: false }
});

WebhookDeadLetterSchema.index({ tenantId: 1, createdAt: -1 });
WebhookDeadLetterSchema.index({ status: 1, nextRetryAt: 1 });
// Auto-cleanup dead letters after 7 days
WebhookDeadLetterSchema.index({ createdAt: 1 }, { expireAfterSeconds: 7 * 24 * 60 * 60 });

export default mongoose.model<IWebhookDeadLetter>('WebhookDeadLetter', WebhookDeadLetterSchema);
