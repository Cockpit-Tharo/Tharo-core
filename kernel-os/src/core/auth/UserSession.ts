import mongoose, { Schema, Document } from 'mongoose';

export interface IUserSession extends Document {
  sid: string;
  userId: mongoose.Types.ObjectId;
  tenantId?: mongoose.Types.ObjectId | null;
  ipAddress: string;
  userAgent: string;
  deviceLabel: string;
  createdAt: Date;
  lastActiveAt: Date;
  expiresAt?: Date | null;
  revokedAt?: Date | null;
  refreshTokenHash?: string | null;
  previousRefreshTokenHash?: string | null;
  previousRefreshTokenValidUntil?: Date | null;
}

const UserSessionSchema = new Schema<IUserSession>(
  {
    sid: { type: String, required: true, unique: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', default: null, index: true },
    ipAddress: { type: String, default: 'unknown' },
    userAgent: { type: String, default: '' },
    deviceLabel: { type: String, default: 'Browser Session' },
    lastActiveAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) },
    revokedAt: { type: Date, default: null },
    refreshTokenHash: { type: String, default: null, select: false },
    previousRefreshTokenHash: { type: String, default: null, select: false },
    previousRefreshTokenValidUntil: { type: Date, default: null, select: false },
  },
  { timestamps: true }
);

UserSessionSchema.index({ tenantId: 1, revokedAt: 1, lastActiveAt: -1 });
UserSessionSchema.index({ sid: 1, revokedAt: 1 });
UserSessionSchema.index({ userId: 1, revokedAt: 1, lastActiveAt: -1 });
UserSessionSchema.index({ revokedAt: 1 }, { expireAfterSeconds: 7 * 24 * 60 * 60 });
UserSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model<IUserSession>('UserSession', UserSessionSchema);
