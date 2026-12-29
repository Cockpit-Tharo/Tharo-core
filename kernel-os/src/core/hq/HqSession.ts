import mongoose, { Schema, Document } from 'mongoose';

export interface IHqSession extends Document {
  sid: string;
  ownerUserId: mongoose.Types.ObjectId;
  ownerEmail: string;
  ipAddress: string;
  userAgent: string;
  totpVerifiedAt: Date;
  lastActiveAt: Date;
  expiresAt: Date;
  revokedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const HqSessionSchema = new Schema<IHqSession>(
  {
    sid: { type: String, required: true, unique: true, index: true },
    ownerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    ownerEmail: { type: String, required: true, lowercase: true, trim: true },
    ipAddress: { type: String, default: 'unknown' },
    userAgent: { type: String, default: '' },
    totpVerifiedAt: { type: Date, required: true, default: Date.now },
    lastActiveAt: { type: Date, default: Date.now },
    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + 12 * 60 * 60 * 1000),
    },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

HqSessionSchema.index({ sid: 1, revokedAt: 1 });
HqSessionSchema.index({ revokedAt: 1 }, { expireAfterSeconds: 7 * 24 * 60 * 60 });
HqSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model<IHqSession>('HqSession', HqSessionSchema);
