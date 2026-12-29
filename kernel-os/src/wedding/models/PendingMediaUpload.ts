import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export type PendingUploadCategory =
  | 'id_doc'
  | 'travel_ticket'
  | 'bts_media'
  | 'guest_cam'
  | 'custom_invite'
  | 'agency_logo'
  | 'story'
  | 'invite_hero_video'
  | 'invite_hero_poster'
  | 'invite_hero_slide';

export interface IPendingMediaUpload extends Document {
  agencyId: Types.ObjectId;
  weddingId?: Types.ObjectId | null;
  householdId?: Types.ObjectId | null;
  storageKey: string;
  category: PendingUploadCategory;
  mimeType: string;
  declaredSizeBytes?: number;
  status: 'pending' | 'attached';
  attachedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const PendingMediaUploadSchema = new Schema<IPendingMediaUpload>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    weddingId: { type: Schema.Types.ObjectId, required: false, default: null, index: true },
    householdId: { type: Schema.Types.ObjectId, default: null },
    storageKey: { type: String, required: true, unique: true },
    category: {
      type: String,
      enum: [
        'id_doc',
        'travel_ticket',
        'bts_media',
        'guest_cam',
        'custom_invite',
        'agency_logo',
        'story',
        'invite_hero_video',
        'invite_hero_poster',
        'invite_hero_slide',
      ],
      required: true,
    },
    mimeType: { type: String, required: true },
    declaredSizeBytes: { type: Number },
    status: {
      type: String,
      enum: ['pending', 'attached'],
      default: 'pending',
    },
    attachedAt: { type: Date },
  },
  { timestamps: true }
);

PendingMediaUploadSchema.index({ status: 1, createdAt: 1 });
PendingMediaUploadSchema.index({ updatedAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export default function getPendingMediaUploadModel() {
  return getWeddingModel<IPendingMediaUpload>(
    'WeddingPendingMediaUpload',
    PendingMediaUploadSchema,
    'pendingMediaUploads'
  );
}
