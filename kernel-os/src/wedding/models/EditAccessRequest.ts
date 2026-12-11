import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export type EditAccessRequestStatus = 'pending' | 'approved' | 'declined';

export interface IEditAccessRequest extends Document {
  agencyId: Types.ObjectId;
  weddingId: Types.ObjectId;
  weddingTitle: string;
  requesterUserId: Types.ObjectId;
  requesterName: string;
  requesterContact: string;
  note?: string;
  status: EditAccessRequestStatus;
  reviewedByUserId?: Types.ObjectId;
  reviewedByName?: string;
  reviewedAt?: Date;
  reviewNote?: string;
  createdAt: Date;
  updatedAt: Date;
}

const EditAccessRequestSchema = new Schema<IEditAccessRequest>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    weddingId: { type: Schema.Types.ObjectId, required: true, index: true },
    weddingTitle: { type: String, required: true, trim: true },
    requesterUserId: { type: Schema.Types.ObjectId, required: true, index: true },
    requesterName: { type: String, required: true, trim: true },
    requesterContact: { type: String, required: true, trim: true },
    note: { type: String, trim: true, maxlength: 400 },
    status: {
      type: String,
      enum: ['pending', 'approved', 'declined'],
      default: 'pending',
      index: true,
    },
    reviewedByUserId: { type: Schema.Types.ObjectId },
    reviewedByName: { type: String, trim: true },
    reviewedAt: { type: Date },
    reviewNote: { type: String, trim: true, maxlength: 400 },
  },
  { timestamps: true }
);

EditAccessRequestSchema.index({ agencyId: 1, status: 1, createdAt: -1 });
EditAccessRequestSchema.index(
  { requesterUserId: 1, weddingId: 1, status: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'pending' },
  }
);

export default function getEditAccessRequestModel() {
  return getWeddingModel<IEditAccessRequest>(
    'WeddingEditAccessRequest',
    EditAccessRequestSchema,
    'editAccessRequests'
  );
}
