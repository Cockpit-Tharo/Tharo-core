import mongoose, { Schema, Document } from 'mongoose';

export interface IHqPasskey extends Document {
  ownerUserId: mongoose.Types.ObjectId;
  ownerEmail: string;
  credentialId: string;
  publicKeySpkiBase64: string;
  algorithm: number;
  counter: number;
  transports: string[];
  deviceLabel: string;
  aaguid?: string;
  lastUsedAt?: Date | null;
  revokedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const HqPasskeySchema = new Schema<IHqPasskey>(
  {
    ownerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    ownerEmail: { type: String, required: true, lowercase: true, trim: true, index: true },
    credentialId: { type: String, required: true, unique: true, index: true },
    publicKeySpkiBase64: { type: String, required: true },
    algorithm: { type: Number, required: true },
    counter: { type: Number, required: true, default: 0 },
    transports: { type: [String], default: [] },
    deviceLabel: { type: String, required: true, trim: true, maxlength: 80 },
    aaguid: { type: String, default: '' },
    lastUsedAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

HqPasskeySchema.index({ ownerUserId: 1, revokedAt: 1 });
HqPasskeySchema.index({ ownerEmail: 1, revokedAt: 1 });

export interface IHqWebAuthnChallenge extends Document {
  tokenHash: string;
  challenge: string;
  type: 'register' | 'authenticate';
  ownerUserId: mongoose.Types.ObjectId;
  ownerEmail: string;
  rpId: string;
  expiresAt: Date;
  createdAt: Date;
}

const HqWebAuthnChallengeSchema = new Schema<IHqWebAuthnChallenge>(
  {
    tokenHash: { type: String, required: true, unique: true, index: true },
    challenge: { type: String, required: true },
    type: { type: String, enum: ['register', 'authenticate'], required: true },
    ownerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    ownerEmail: { type: String, required: true, lowercase: true, trim: true },
    rpId: { type: String, required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

HqWebAuthnChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const HqWebAuthnChallenge = mongoose.model<IHqWebAuthnChallenge>(
  'HqWebAuthnChallenge',
  HqWebAuthnChallengeSchema
);

export default mongoose.model<IHqPasskey>('HqPasskey', HqPasskeySchema);
