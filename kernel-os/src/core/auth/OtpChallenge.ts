import mongoose, { Document, Schema } from 'mongoose';

export type OtpPurpose = 'signup' | 'login';

export interface IOtpChallenge extends Document {
  phone: string;
  purpose: OtpPurpose;
  codeHash: string;
  pendingName?: string;
  pendingEmail?: string;
  pendingPasswordHash?: string;
  userId?: mongoose.Types.ObjectId | null;
  attempts: number;
  maxAttempts: number;
  resendCount: number;
  lastSentAt: Date;
  expiresAt: Date;
  consumedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const OtpChallengeSchema = new Schema<IOtpChallenge>(
  {
    phone: { type: String, required: true, trim: true, index: true },
    purpose: {
      type: String,
      enum: ['signup', 'login'],
      required: true,
    },
    codeHash: { type: String, required: true },
    pendingName: { type: String, trim: true, maxlength: 100 },
    pendingEmail: { type: String, trim: true, lowercase: true, maxlength: 180 },
    pendingPasswordHash: { type: String },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 5 },
    resendCount: { type: Number, default: 0 },
    lastSentAt: { type: Date, default: () => new Date() },
    expiresAt: { type: Date, required: true },
    consumedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

OtpChallengeSchema.index({ phone: 1, purpose: 1, createdAt: -1 });
OtpChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const OtpChallenge =
  mongoose.models.OtpChallenge ||
  mongoose.model<IOtpChallenge>('OtpChallenge', OtpChallengeSchema);

export default OtpChallenge;
