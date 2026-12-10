import mongoose, { Schema, Document } from 'mongoose';

export type SupportAccessMode = 'READ_ONLY' | 'WRITE_APPROVED';
export type SupportAccessStatus = 'pending' | 'approved' | 'denied' | 'revoked' | 'expired';

export interface ISupportAccessRequest extends Document {
  targetTenantId: mongoose.Types.ObjectId;
  targetTenantSlug?: string;
  targetTenantName?: string;
  requestedByUserId: mongoose.Types.ObjectId;
  requestedByEmail: string;
  mode: SupportAccessMode;
  reason: string;
  durationHours: number;
  status: SupportAccessStatus;
  approvedByUserId?: mongoose.Types.ObjectId | null;
  approvedByEmail?: string | null;
  approvedAt?: Date | null;
  expiresAt?: Date | null;
  revokedByEmail?: string | null;
  revokedAt?: Date | null;
  supportSessionId?: string | null;
  sessionStartedAt?: Date | null;
  sessionExpiresAt?: Date | null;
  routesAccessedCount: number;
  recentRoutes: string[];
  exportedToWormAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const SupportAccessRequestSchema = new Schema<ISupportAccessRequest>(
  {
    targetTenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    targetTenantSlug: { type: String, trim: true },
    targetTenantName: { type: String, trim: true },
    requestedByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    requestedByEmail: { type: String, required: true, trim: true, lowercase: true },
    mode: {
      type: String,
      enum: ['READ_ONLY', 'WRITE_APPROVED'],
      default: 'READ_ONLY',
      required: true,
    },
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    durationHours: { type: Number, min: 1, max: 4, default: 2 },
    status: {
      type: String,
      enum: ['pending', 'approved', 'denied', 'revoked', 'expired'],
      default: 'pending',
      index: true,
    },
    approvedByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    approvedByEmail: { type: String, trim: true, lowercase: true, default: null },
    approvedAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
    revokedByEmail: { type: String, trim: true, lowercase: true, default: null },
    revokedAt: { type: Date, default: null },
    supportSessionId: { type: String, trim: true, default: null },
    sessionStartedAt: { type: Date, default: null },
    sessionExpiresAt: { type: Date, default: null },
    routesAccessedCount: { type: Number, default: 0 },
    recentRoutes: { type: [String], default: [] },
    exportedToWormAt: { type: Date, default: null },
  },
  { timestamps: true }
);

SupportAccessRequestSchema.index({ targetTenantId: 1, status: 1, createdAt: -1 });
SupportAccessRequestSchema.index({ supportSessionId: 1 }, { sparse: true });
SupportAccessRequestSchema.index({ status: 1, expiresAt: 1 });

const SupportAccessRequest =
  mongoose.models.SupportAccessRequest ||
  mongoose.model<ISupportAccessRequest>('SupportAccessRequest', SupportAccessRequestSchema);

export default SupportAccessRequest;
