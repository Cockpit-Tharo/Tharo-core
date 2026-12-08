import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export interface IWebhookSubscription extends Document {
  agencyId: Types.ObjectId;
  name: string;
  targetUrl: string;
  hmacSecret: string;
  apiKeyHash?: string;
  apiKeyPrefix?: string;
  events: string[]; // ['rsvp.updated', 'reply.audio_received', 'ceremony.delayed', 'room.published', 'pickup.updated', '*']
  isActive: boolean;
  lastDeliveredAt?: Date;
  failureCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const WebhookSubscriptionSchema = new Schema<IWebhookSubscription>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    name: { type: String, required: true, trim: true },
    targetUrl: { type: String, required: true, trim: true },
    hmacSecret: { type: String, required: true },
    apiKeyHash: { type: String, index: true, sparse: true },
    apiKeyPrefix: { type: String },
    events: { type: [String], default: ['*'] },
    isActive: { type: Boolean, default: true },
    lastDeliveredAt: { type: Date },
    failureCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export default function getWebhookSubscriptionModel() {
  return getWeddingModel<IWebhookSubscription>(
    'WeddingWebhookSubscription',
    WebhookSubscriptionSchema,
    'webhookSubscriptions'
  );
}
