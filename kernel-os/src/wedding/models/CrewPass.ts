import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export type CrewRole =
  | 'airport_desk'
  | 'hotel_desk'
  | 'ceremony_runner'
  | 'bts_uploader'
  | 'family_helper';

export interface ICrewPass extends Document {
  agencyId: Types.ObjectId;
  weddingId: Types.ObjectId;
  role: CrewRole;
  label: string;
  phoneE164?: string;
  email?: string;
  passToken: string;
  pinRequired: boolean;
  pinHash?: string;
  assignedBatchIds: Types.ObjectId[];
  assignedHotelNames: string[];
  assignedRoomIds: Types.ObjectId[];
  assignedCeremonyIds: Types.ObjectId[];
  createdByRole: 'planner' | 'host';
  createdByUserId: Types.ObjectId;
  expiresAt: Date;
  revokedAt?: Date | null;
  availabilityStatus?: 'free' | 'busy' | 'break';
  availabilityUpdatedAt?: Date;
  lastSyncedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const CrewPassSchema = new Schema<ICrewPass>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    weddingId: { type: Schema.Types.ObjectId, required: true, index: true },
    role: {
      type: String,
      enum: ['airport_desk', 'hotel_desk', 'ceremony_runner', 'bts_uploader', 'family_helper'],
      required: true,
    },
    label: { type: String, required: true, trim: true },
    phoneE164: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true },
    passToken: { type: String, required: true, unique: true },
    pinRequired: { type: Boolean, default: true },
    pinHash: { type: String },
    assignedBatchIds: { type: [Schema.Types.ObjectId], default: [] },
    assignedHotelNames: { type: [String], default: [] },
    assignedRoomIds: { type: [Schema.Types.ObjectId], default: [] },
    assignedCeremonyIds: { type: [Schema.Types.ObjectId], default: [] },
    createdByRole: { type: String, enum: ['planner', 'host'], default: 'planner' },
    createdByUserId: { type: Schema.Types.ObjectId, required: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    availabilityStatus: { type: String, enum: ['free', 'busy', 'break'], default: 'free' },
    availabilityUpdatedAt: { type: Date },
    lastSyncedAt: { type: Date },
  },
  { timestamps: true }
);

CrewPassSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 604800 }); // Keep 7-day recovery/audit window after 72h expiry (runtime auth still checks expiresAt)
CrewPassSchema.index({ agencyId: 1, weddingId: 1, role: 1 });
CrewPassSchema.index({ weddingId: 1, phoneE164: 1 }, { sparse: true });
CrewPassSchema.index({ weddingId: 1, email: 1 }, { sparse: true });

export default function getCrewPassModel() {
  return getWeddingModel<ICrewPass>('WeddingCrewPass', CrewPassSchema, 'crewPasses');
}
