import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export type WeddingUserRole = 'planner' | 'host';

export interface IWeddingUser extends Document {
  agencyId: Types.ObjectId;
  role: WeddingUserRole;
  name: string;
  phoneE164?: string;
  email?: string;
  allowedWeddingIds: Types.ObjectId[];
  invitedByUserId?: Types.ObjectId;
  preferredLocale: string;
  lastLoginAt?: Date;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const WeddingUserSchema = new Schema<IWeddingUser>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    role: { type: String, enum: ['planner', 'host'], required: true, index: true },
    name: { type: String, required: true, trim: true },
    phoneE164: { type: String, trim: true, sparse: true },
    email: { type: String, trim: true, lowercase: true, sparse: true },
    allowedWeddingIds: { type: [Schema.Types.ObjectId], default: [] },
    invitedByUserId: { type: Schema.Types.ObjectId },
    preferredLocale: { type: String, default: 'en' },
    lastLoginAt: { type: Date },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

WeddingUserSchema.index({ role: 1, phoneE164: 1 }, { sparse: true });
WeddingUserSchema.index({ role: 1, email: 1 }, { sparse: true });
WeddingUserSchema.index({ agencyId: 1, role: 1 });

export default function getWeddingUserModel() {
  return getWeddingModel<IWeddingUser>('WeddingUser', WeddingUserSchema, 'weddingUsers');
}
