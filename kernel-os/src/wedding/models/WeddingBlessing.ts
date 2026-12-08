import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export type WeddingBlessingSource = 'guest' | 'moments_viewer' | 'host' | 'decline_note';
export type WeddingBlessingStatus = 'published' | 'hidden';

export interface IWeddingBlessing extends Document {
  agencyId: Types.ObjectId;
  weddingId: Types.ObjectId;
  householdId?: Types.ObjectId;
  momentsViewerCode?: string;
  authorName: string;
  relationshipTag?: string;
  message: string;
  source: WeddingBlessingSource;
  status: WeddingBlessingStatus;
  moderatedByName?: string;
  moderatedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const WeddingBlessingSchema = new Schema<IWeddingBlessing>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    weddingId: { type: Schema.Types.ObjectId, required: true, index: true },
    householdId: { type: Schema.Types.ObjectId, index: true },
    momentsViewerCode: { type: String, trim: true, uppercase: true },
    authorName: { type: String, required: true, trim: true, maxlength: 100 },
    relationshipTag: { type: String, trim: true, maxlength: 60 },
    message: { type: String, required: true, trim: true, maxlength: 500 },
    source: {
      type: String,
      enum: ['guest', 'moments_viewer', 'host', 'decline_note'],
      default: 'guest',
    },
    status: {
      type: String,
      enum: ['published', 'hidden'],
      default: 'published',
      index: true,
    },
    moderatedByName: { type: String, trim: true },
    moderatedAt: { type: Date },
  },
  { timestamps: true }
);

WeddingBlessingSchema.index({ weddingId: 1, status: 1, createdAt: -1 });
WeddingBlessingSchema.index({ weddingId: 1, householdId: 1, createdAt: -1 });

export default function getWeddingBlessingModel() {
  return getWeddingModel<IWeddingBlessing>(
    'WeddingBlessing',
    WeddingBlessingSchema,
    'wedding_blessings'
  );
}
