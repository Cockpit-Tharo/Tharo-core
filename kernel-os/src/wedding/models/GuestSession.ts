import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export type ScopedWeddingSessionRole = 'PLANNER' | 'HOST' | 'CREW' | 'GUEST' | 'MOMENTS_VIEWER';

export interface IGuestSession extends Document {
  agencyId: Types.ObjectId;
  weddingId: Types.ObjectId;
  role: ScopedWeddingSessionRole;
  userId?: Types.ObjectId;
  crewPassId?: Types.ObjectId;
  householdId?: Types.ObjectId;
  memberId?: Types.ObjectId;
  allowedRoutes: string[];
  deviceSessionId: string;
  tokenHash: string;
  verifiedVia: 'phone' | 'email';
  verifiedIdentifier: string;
  expiresAt: Date;
  lastSeenAt: Date;
  revokedAt?: Date;
  userAgent?: string;
  createdAt: Date;
}

const GuestSessionSchema = new Schema<IGuestSession>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    weddingId: { type: Schema.Types.ObjectId, required: true, index: true },
    role: { type: String, enum: ['PLANNER', 'HOST', 'CREW', 'GUEST', 'MOMENTS_VIEWER'], default: 'GUEST' },
    userId: { type: Schema.Types.ObjectId },
    crewPassId: { type: Schema.Types.ObjectId },
    householdId: { type: Schema.Types.ObjectId, index: true },
    memberId: { type: Schema.Types.ObjectId },
    allowedRoutes: { type: [String], default: [] },
    deviceSessionId: { type: String, required: true, unique: true },
    tokenHash: { type: String, required: true, unique: true },
    verifiedVia: { type: String, enum: ['phone', 'email'], required: true },
    verifiedIdentifier: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    lastSeenAt: { type: Date, default: Date.now },
    revokedAt: { type: Date },
    userAgent: { type: String },
  },
  { timestamps: true }
);

GuestSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
GuestSessionSchema.index({ weddingId: 1, householdId: 1 });
GuestSessionSchema.index({ weddingId: 1, householdId: 1, memberId: 1 });

export default function getGuestSessionModel() {
  return getWeddingModel<IGuestSession>('WeddingGuestSession', GuestSessionSchema, 'guestSessions');
}
