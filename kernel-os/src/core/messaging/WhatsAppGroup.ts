import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../auth/tenantQueryPlugin';

export interface IWhatsAppGroupParticipant {
  customerId?: mongoose.Types.ObjectId;
  phone: string;
  name: string;
  status: 'invited' | 'joined' | 'left';
  invitedAt?: Date;
  joinedAt?: Date;
}

export interface IWhatsAppGroup extends Document {
  tenantId: mongoose.Types.ObjectId;
  channelId?: string;
  phoneNumberId: string;
  channelLabel?: string;
  metaGroupId: string;
  subject: string;
  description?: string;
  inviteLink?: string;
  segmentTag?: string;
  joinApprovalMode?: 'auto_approve' | 'approval_required';
  clientCustomGroupId?: string;
  creationStatus?: 'PENDING' | 'SUCCESS' | 'FAILED';
  status: 'active' | 'archived' | 'closed';
  maxParticipants: number;
  participants: IWhatsAppGroupParticipant[];
  lastMessagePreview?: {
    content: string;
    senderName?: string;
    senderPhone?: string;
    direction: 'inbound' | 'outbound';
    createdAt: Date;
  };
  lastInteraction?: Date;
  lastMessageReceivedAt?: Date;
  unreadCount: number;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const WhatsAppGroupSchema = new Schema<IWhatsAppGroup>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    channelId: { type: String },
    phoneNumberId: { type: String, required: true, index: true },
    channelLabel: { type: String },
    metaGroupId: { type: String, required: true, index: true },
    subject: { type: String, required: true, trim: true, maxlength: 128 },
    description: { type: String, trim: true, maxlength: 512 },
    inviteLink: { type: String, trim: true },
    segmentTag: { type: String, trim: true },
    joinApprovalMode: {
      type: String,
      enum: ['auto_approve', 'approval_required'],
      default: 'auto_approve',
    },
    clientCustomGroupId: { type: String, trim: true, index: true },
    creationStatus: {
      type: String,
      enum: ['PENDING', 'SUCCESS', 'FAILED'],
      default: 'SUCCESS',
    },
    status: {
      type: String,
      enum: ['active', 'archived', 'closed'],
      default: 'active',
      index: true,
    },
    maxParticipants: { type: Number, default: 8 },
    participants: [
      {
        customerId: { type: Schema.Types.ObjectId, ref: 'Customer' },
        phone: { type: String, required: true },
        name: { type: String, required: true },
        status: {
          type: String,
          enum: ['invited', 'joined', 'left'],
          default: 'invited',
        },
        invitedAt: { type: Date, default: Date.now },
        joinedAt: { type: Date },
      },
    ],
    lastMessagePreview: {
      content: { type: String },
      senderName: { type: String },
      senderPhone: { type: String },
      direction: { type: String, enum: ['inbound', 'outbound'] },
      createdAt: { type: Date },
    },
    lastInteraction: { type: Date, default: Date.now, index: true },
    lastMessageReceivedAt: { type: Date },
    unreadCount: { type: Number, default: 0 },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

WhatsAppGroupSchema.index({ tenantId: 1, lastInteraction: -1 });
WhatsAppGroupSchema.index({ tenantId: 1, metaGroupId: 1 });
WhatsAppGroupSchema.plugin(tenantQueryPlugin);

export default mongoose.models.WhatsAppGroup ||
  mongoose.model<IWhatsAppGroup>('WhatsAppGroup', WhatsAppGroupSchema);
