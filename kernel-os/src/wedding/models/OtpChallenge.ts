import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export type OtpPurpose = 'planner_auth' | 'host_auth' | 'guest_rsvp' | 'guest_lookup' | 'slug_unified_auth';

export interface IOtpChallenge extends Document {
  purpose: OtpPurpose;
  identifier: string; // normalized E.164 phone or lowercase email
  identifierType: 'phone' | 'email';
  weddingId?: Types.ObjectId;
  householdId?: Types.ObjectId;
  userId?: Types.ObjectId;
  crewPassId?: Types.ObjectId;
  resolvedRbacRole?: 'PLANNER' | 'HOST' | 'CREW' | 'GUEST' | 'MOMENTS_VIEWER';
  pendingJoinFamilyInviteCode?: string;
  pendingJoinMomentsCode?: string;
  pendingJoinMemberName?: string;
  pendingAccessToken?: string;
  codeHash: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: Date;
  consumedAt?: Date;
  createdAt: Date;
}

const OtpChallengeSchema = new Schema<IOtpChallenge>(
  {
    purpose: {
      type: String,
      enum: ['planner_auth', 'host_auth', 'guest_rsvp', 'guest_lookup', 'slug_unified_auth'],
      required: true,
    },
    identifier: { type: String, required: true, trim: true },
    identifierType: { type: String, enum: ['phone', 'email'], required: true },
    weddingId: { type: Schema.Types.ObjectId },
    householdId: { type: Schema.Types.ObjectId },
    userId: { type: Schema.Types.ObjectId },
    crewPassId: { type: Schema.Types.ObjectId },
    resolvedRbacRole: { type: String, enum: ['PLANNER', 'HOST', 'CREW', 'GUEST', 'MOMENTS_VIEWER'] },
    pendingJoinFamilyInviteCode: { type: String, uppercase: true, trim: true },
    pendingJoinMomentsCode: { type: String, uppercase: true, trim: true },
    pendingJoinMemberName: { type: String, trim: true },
    pendingAccessToken: { type: String, trim: true },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 5 },
    expiresAt: { type: Date, required: true },
    consumedAt: { type: Date },
  },
  { timestamps: true }
);

OtpChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
OtpChallengeSchema.index({ purpose: 1, identifier: 1, createdAt: -1 });

export default function getOtpChallengeModel() {
  return getWeddingModel<IOtpChallenge>('WeddingOtpChallenge', OtpChallengeSchema, 'otpChallenges');
}
