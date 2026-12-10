import mongoose, { Schema, Document } from 'mongoose';

export type DeveloperApiScope =
  | 'messages:send'
  | 'messages:read'
  | 'customers:read'
  | 'customers:write'
  | 'campaigns:read'
  | 'campaigns:write'
  | 'groups:read'
  | 'groups:write'
  | 'flows:read'
  | 'flows:send'
  | 'webhooks:read'
  | 'webhooks:write'
  | 'profile:read'
  | 'profile:write'
  | 'events:read'
  | 'events:write';

export interface IDeveloperApiKey extends Document {
  tenantId: mongoose.Types.ObjectId;
  name: string;
  keyPrefix: string;
  keyHash: string;
  scopes: DeveloperApiScope[];
  createdBy?: mongoose.Types.ObjectId;
  lastUsedAt?: Date;
  isRevoked: boolean;
  revokedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const DeveloperApiKeySchema = new Schema<IDeveloperApiKey>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    keyPrefix: { type: String, required: true, trim: true },
    keyHash: { type: String, required: true, unique: true, index: true },
    scopes: {
      type: [String],
      default: [
        'messages:send',
        'customers:read',
        'customers:write',
        'campaigns:read',
        'groups:read',
        'flows:read',
        'flows:send',
      ],
    },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    lastUsedAt: { type: Date },
    isRevoked: { type: Boolean, default: false, index: true },
    revokedAt: { type: Date },
  },
  { timestamps: true }
);

DeveloperApiKeySchema.index({ tenantId: 1, isRevoked: 1, createdAt: -1 });

export const DeveloperApiKey =
  mongoose.models.DeveloperApiKey ||
  mongoose.model<IDeveloperApiKey>('DeveloperApiKey', DeveloperApiKeySchema);

export interface IWebhookDeliveryEntry {
  eventName: string;
  statusCode?: number;
  ok: boolean;
  durationMs: number;
  error?: string;
  deliveredAt: Date;
}

export interface IOutboundWebhook extends Document {
  tenantId: mongoose.Types.ObjectId;
  name: string;
  url: string;
  secret: string;
  events: string[];
  enabled: boolean;
  lastStatusCode?: number;
  lastTriggeredAt?: Date;
  lastError?: string;
  failureCount: number;
  deliveries: IWebhookDeliveryEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const WebhookDeliverySchema = new Schema<IWebhookDeliveryEntry>(
  {
    eventName: { type: String, required: true },
    statusCode: { type: Number },
    ok: { type: Boolean, required: true },
    durationMs: { type: Number, required: true },
    error: { type: String },
    deliveredAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const OutboundWebhookSchema = new Schema<IOutboundWebhook>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    url: { type: String, required: true, trim: true, maxlength: 500 },
    secret: { type: String, required: true, trim: true },
    events: {
      type: [String],
      default: [
        'message:new',
        'message:status_updated',
        'customer:sla_breached',
        'flow:submitted',
        'group:created',
        'group:message',
        'campaign:completed',
      ],
    },
    enabled: { type: Boolean, default: true, index: true },
    lastStatusCode: { type: Number },
    lastTriggeredAt: { type: Date },
    lastError: { type: String },
    failureCount: { type: Number, default: 0 },
    deliveries: { type: [WebhookDeliverySchema], default: [] },
  },
  { timestamps: true }
);

OutboundWebhookSchema.index({ tenantId: 1, enabled: 1 });

export const OutboundWebhook =
  mongoose.models.OutboundWebhook ||
  mongoose.model<IOutboundWebhook>('OutboundWebhook', OutboundWebhookSchema);
