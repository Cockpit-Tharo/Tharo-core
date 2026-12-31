import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';
import type { HouseholdSide, HouseholdInviteScope } from './Household';

export type HostGuestRequestStatus = 'pending_review' | 'approved' | 'declined';
export type HostGuestRequestType = 'new_household' | 'extra_seat';

export interface IHostGuestRequest extends Document {
  agencyId: Types.ObjectId;
  weddingId: Types.ObjectId;
  requestType?: HostGuestRequestType;
  targetHouseholdId?: Types.ObjectId;
  submittedByUserId?: Types.ObjectId;
  submittedByName: string;
  householdName: string;
  salutation: string;
  side: HouseholdSide;
  primaryPhoneE164: string;
  primaryEmail?: string;
  estimatedSeats: number;
  memberNames: string[];
  suggestedFunctionGroupId?: string;
  /** @deprecated Legacy field; read via readSuggestedFunctionGroupId(). */
  suggestedTierId?: string;
  suggestedInviteScope?: HouseholdInviteScope;
  notes?: string;
  status: HostGuestRequestStatus;
  reviewedByUserId?: Types.ObjectId;
  reviewedByName?: string;
  reviewedAt?: Date;
  plannerNote?: string;
  createdHouseholdId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const HostGuestRequestSchema = new Schema<IHostGuestRequest>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    weddingId: { type: Schema.Types.ObjectId, required: true, index: true },
    requestType: {
      type: String,
      enum: ['new_household', 'extra_seat'],
      default: 'new_household',
    },
    targetHouseholdId: { type: Schema.Types.ObjectId },
    submittedByUserId: { type: Schema.Types.ObjectId },
    submittedByName: { type: String, required: true, trim: true },
    householdName: { type: String, required: true, trim: true },
    salutation: { type: String, default: 'Dear', trim: true },
    side: { type: String, enum: ['bride', 'groom', 'both'], default: 'bride' },
    primaryPhoneE164: { type: String, required: true, trim: true },
    primaryEmail: { type: String, trim: true, lowercase: true },
    estimatedSeats: { type: Number, default: 2, min: 1, max: 30 },
    memberNames: { type: [String], default: [] },
    suggestedFunctionGroupId: { type: String, trim: true },
    suggestedTierId: { type: String, trim: true },
    suggestedInviteScope: {
      type: String,
      enum: ['individual', 'couple', 'sahparivar', 'named_only'],
    },
    notes: { type: String, trim: true },
    status: {
      type: String,
      enum: ['pending_review', 'approved', 'declined'],
      default: 'pending_review',
      index: true,
    },
    reviewedByUserId: { type: Schema.Types.ObjectId },
    reviewedByName: { type: String, trim: true },
    reviewedAt: { type: Date },
    plannerNote: { type: String, trim: true },
    createdHouseholdId: { type: Schema.Types.ObjectId },
  },
  { timestamps: true }
);

HostGuestRequestSchema.index({ agencyId: 1, weddingId: 1, status: 1, createdAt: -1 });
HostGuestRequestSchema.index({ weddingId: 1, primaryPhoneE164: 1, status: 1 });

export default function getHostGuestRequestModel() {
  return getWeddingModel<IHostGuestRequest>(
    'WeddingHostGuestRequest',
    HostGuestRequestSchema,
    'host_guest_requests'
  );
}
