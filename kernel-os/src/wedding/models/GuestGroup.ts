import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export interface IGuestGroupFilterCriteria {
  side?: 'bride' | 'groom' | 'both';
  rsvpStatus?: 'pending' | 'confirmed' | 'declined' | 'partial';
  ceremonyId?: string;
  functionGroupId?: string;
  /** @deprecated Legacy filter field; checked alongside functionGroupId. */
  inviteTierId?: string;
  replyChannel?: 'audio' | 'text';
  hasUnreviewedReply?: boolean;
  within24hWindow?: boolean;
  customTag?: string;
  customTags?: string[];
}

export interface IGuestGroup extends Document {
  agencyId: Types.ObjectId;
  weddingId: Types.ObjectId;
  name: string;
  description?: string;
  kind: 'static' | 'smart_filter';
  householdIds: Types.ObjectId[];
  memberIds: Types.ObjectId[];
  filterCriteria?: IGuestGroupFilterCriteria;
  createdByUserId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const GuestGroupSchema = new Schema<IGuestGroup>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    weddingId: { type: Schema.Types.ObjectId, required: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String },
    kind: { type: String, enum: ['static', 'smart_filter'], default: 'static' },
    householdIds: { type: [Schema.Types.ObjectId], default: [] },
    memberIds: { type: [Schema.Types.ObjectId], default: [] },
    filterCriteria: { type: Schema.Types.Mixed },
    createdByUserId: { type: Schema.Types.ObjectId },
  },
  { timestamps: true }
);

GuestGroupSchema.index({ agencyId: 1, weddingId: 1, name: 1 }, { unique: true });

export default function getGuestGroupModel() {
  return getWeddingModel<IGuestGroup>('WeddingGuestGroup', GuestGroupSchema, 'guestGroups');
}
