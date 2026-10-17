import mongoose, { Schema, Document } from 'mongoose';

export type SessionStatus = 'active' | 'completed' | 'cancelled' | 'timed_out';

export interface IConversationSession extends Document {
  tenantId: mongoose.Types.ObjectId;
  customerId: mongoose.Types.ObjectId;
  channelPhoneNumberId?: string;
  flowId: string;
  currentStep: string;
  stepData: Map<string, any>;
  status: SessionStatus;
  lastInteractionAt: Date;
  expiresAt: Date;
  metadata?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

const ConversationSessionSchema = new Schema<IConversationSession>({
  tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
  channelPhoneNumberId: { type: String },
  flowId: { type: String, required: true, index: true },
  currentStep: { type: String, required: true },
  stepData: { type: Map, of: Schema.Types.Mixed, default: () => new Map() },
  status: {
    type: String,
    enum: ['active', 'completed', 'cancelled', 'timed_out'],
    default: 'active',
    index: true
  },
  lastInteractionAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true },
  metadata: { type: Schema.Types.Mixed }
}, { timestamps: true });

// Active session lookup compound index
ConversationSessionSchema.index({ tenantId: 1, customerId: 1, status: 1 });

// MongoDB automatic TTL index: Clean up expired sessions after 14 days
ConversationSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 14 * 24 * 60 * 60 });

export default mongoose.model<IConversationSession>('ConversationSession', ConversationSessionSchema);
