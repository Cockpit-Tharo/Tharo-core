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
  revokedAt?: Date | null;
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
    revokedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true }
);

UserSessionSchema.index({ tenantId: 1, revokedAt: 1, lastActiveAt: -1 });

export default mongoose.model<IUserSession>('UserSession', UserSessionSchema);
