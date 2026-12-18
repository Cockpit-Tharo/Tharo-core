import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../auth/tenantQueryPlugin';

export interface IMessage extends Document {
  tenantId: mongoose.Types.ObjectId;
  customerId?: mongoose.Types.ObjectId;
  groupId?: mongoose.Types.ObjectId;
  senderPhone?: string;
  phoneNumberId?: string; // Branch/Channel phone number ID
  channelLabel?: string;  // e.g., 'Andheri Branch'
  
  senderId?: mongoose.Types.ObjectId;
  senderName?: string;
  senderType: 'customer' | 'agent' | 'ai' | 'bot' | 'system' | 'coex_mobile_app';

  direction: 'inbound' | 'outbound';
  isInternalNote: boolean; // Yellow message bubbles visible only to staff

  messageType: 'text' | 'image' | 'document' | 'audio' | 'video' | 'location' | 'template' | 'interactive' | 'button' | 'reaction' | 'contacts' | 'sticker';
  status: 'queued' | 'sent' | 'delivered' | 'read' | 'failed' | 'received';

  content: string;
  transcription?: string; // Auto-populated by Groq Whisper for voice notes

  // Location Pin Payload
  location?: {
    latitude: number;
    longitude: number;
    name?: string;
    address?: string;
  };

  // Persistent Media (Cloudflare R2 Storage Vault)
  mediaUrl?: string;      // Persistent Cloudflare CDN / signed URL
  r2Key?: string;         // Private tenant-scoped Cloudflare R2 object key
  mediaId?: string;       // Ephemeral Meta ID (expires after 30 days)
  mimeType?: string;
  fileName?: string;

  whatsappMessageId?: string;
  contextMessageId?: string; // ID of message being replied to
  replyTo?: {
    messageId?: string;
    content?: string;
    senderName?: string;
    direction?: 'inbound' | 'outbound';
  };
  errorCode?: number;        // Meta Graph API error code (e.g. 131026, 131047, 132001)
  errorDetails?: string;     // Raw Meta error description
  isRefunded?: boolean;      // Legacy field kept for backward schema compatibility
  metaPricing?: {
    billable?: boolean;
    pricingModel?: string;
    category?: string;
    pricingType?: string;
    conversationId?: string;
    conversationOriginType?: string;
    estimatedCostInr?: number;
    recordedAt?: Date;
  };

  // Reactions & Interactive Metadata
  customerReaction?: string;
  agentReaction?: string;
  interactiveData?: {
    kind?: string;
    assigneeId?: string;
    assigneeName?: string;
    queueName?: string;
    collaboratorNames?: string[];
    actionId?: string;
    actionTitle?: string;
    description?: string;
    flowResponse?: any;
    rawPayload?: any;
  };
  intentData?: {
    intent?: string;
    label?: string;
    confidence?: number;
    priority?: string;
  };
  customData?: Record<string, any>;

  isDeleted: boolean;
  deletedAt?: Date;

  createdAt: Date;
  updatedAt: Date;
}

const MessageSchema = new Schema<IMessage>({
  tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: false, index: true },
  groupId: { type: Schema.Types.ObjectId, ref: 'WhatsAppGroup', required: false, index: true },
  senderPhone: { type: String },
  phoneNumberId: { type: String, index: true },
  channelLabel: { type: String },

  senderId: { type: Schema.Types.ObjectId, ref: 'User' },
  senderName: { type: String },
  senderType: {
    type: String,
    enum: ['customer', 'agent', 'ai', 'bot', 'system', 'coex_mobile_app'],
    default: 'customer'
  },

  direction: { type: String, enum: ['inbound', 'outbound'], required: true },
  isInternalNote: { type: Boolean, default: false, index: true },

  messageType: {
    type: String,
    enum: ['text', 'image', 'document', 'audio', 'video', 'location', 'template', 'interactive', 'button', 'reaction', 'contacts', 'sticker'],
    default: 'text'
  },
  status: {
    type: String,
    enum: ['queued', 'sent', 'delivered', 'read', 'failed', 'received'],
    default: 'queued',
    index: true
  },

  content: { type: String, required: true },
  transcription: { type: String },

  location: {
    latitude: { type: Number },
    longitude: { type: Number },
    name: { type: String },
    address: { type: String },
  },

  mediaUrl: { type: String },
  r2Key: { type: String },
  mediaId: { type: String },
  mimeType: { type: String },
  fileName: { type: String },

  whatsappMessageId: { type: String, index: true },
  contextMessageId: { type: String },
  replyTo: {
    messageId: { type: String },
    content: { type: String },
    senderName: { type: String },
    direction: { type: String }
  },
  errorCode: { type: Number },
  errorDetails: { type: String },
  isRefunded: { type: Boolean, default: false },
  metaPricing: {
    billable: { type: Boolean },
    pricingModel: { type: String },
    category: { type: String },
    pricingType: { type: String },
    conversationId: { type: String },
    conversationOriginType: { type: String },
    estimatedCostInr: { type: Number },
    recordedAt: { type: Date }
  },

  customerReaction: { type: String },
  agentReaction: { type: String },
  interactiveData: { type: Schema.Types.Mixed },
  intentData: { type: Schema.Types.Mixed },
  customData: { type: Schema.Types.Mixed },
  isDeleted: { type: Boolean, default: false, index: true },
  deletedAt: { type: Date }
}, { timestamps: true });

// Compound indexes for rapid conversation history queries & atomic E11000 webhook dedup
MessageSchema.index({ tenantId: 1, customerId: 1, createdAt: -1 });
MessageSchema.index({ tenantId: 1, groupId: 1, createdAt: -1 });
MessageSchema.index(
  { tenantId: 1, whatsappMessageId: 1 },
  { unique: true, partialFilterExpression: { whatsappMessageId: { $type: 'string' } } }
);
MessageSchema.index({ tenantId: 1, direction: 1, isDeleted: 1, isInternalNote: 1, createdAt: -1 });
// 30-day TTL on soft-deleted messages for M0 storage protection
MessageSchema.index({ deletedAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });
MessageSchema.plugin(tenantQueryPlugin);

export default mongoose.model<IMessage>('Message', MessageSchema);
