import mongoose, { Schema, Document } from 'mongoose';

/**
 * WebhookDeadLetter: Captures failed webhook payloads for manual replay.
 * Prevents silent data loss when MongoDB is temporarily unavailable during webhook processing.
 */
export interface IWebhookDeadLetter extends Document {
  rawPayload: object;              // Original Meta webhook body
  headers: Record<string, string>; // Original request headers (signature etc.)
  incomingPhoneNumberId?: string;
  
  status: 'pending_replay' | 'replayed' | 'unresolvable';
  errorMessage: string;
  
  retryCount: number;
  maxRetries: number;
  lastRetryAt?: Date;
  resolvedAt?: Date;
  
  createdAt: Date;
}

const WebhookDeadLetterSchema = new Schema<IWebhookDeadLetter>({
  rawPayload: { type: Schema.Types.Mixed, required: true },
  headers: { type: Schema.Types.Mixed, default: {} },
  incomingPhoneNumberId: { type: String, index: true },
  
  status: {
    type: String,
    enum: ['pending_replay', 'replayed', 'unresolvable'],
    default: 'pending_replay',
    index: true
  },
  errorMessage: { type: String, required: true },
  
  retryCount: { type: Number, default: 0 },
  maxRetries: { type: Number, default: 3 },
  lastRetryAt: { type: Date },
  resolvedAt: { type: Date }
}, { 
  timestamps: { createdAt: true, updatedAt: false }
});

// Auto-cleanup dead letters after 7 days
WebhookDeadLetterSchema.index({ createdAt: 1 }, { expireAfterSeconds: 7 * 24 * 60 * 60 });

export default mongoose.model<IWebhookDeadLetter>('WebhookDeadLetter', WebhookDeadLetterSchema);
