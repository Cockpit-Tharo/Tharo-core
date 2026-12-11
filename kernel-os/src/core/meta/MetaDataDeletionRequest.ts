import mongoose, { Document, Schema } from 'mongoose';

export type MetaDeletionStatus = 'pending' | 'completed' | 'failed';

export interface IMetaDataDeletionRequest extends Document {
  confirmationCode: string;
  metaUserIdHash: string;
  appId?: string;
  status: MetaDeletionStatus;
  summary: {
    customerRecordsRedacted: number;
  };
  issuedAt?: number;
  requestedAt: Date;
  completedAt?: Date;
}

const MetaDataDeletionRequestSchema = new Schema<IMetaDataDeletionRequest>(
  {
    confirmationCode: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    metaUserIdHash: {
      type: String,
      required: true,
      index: true,
    },
    appId: {
      type: String,
    },
    status: {
      type: String,
      enum: ['pending', 'completed', 'failed'],
      default: 'completed',
      required: true,
    },
    summary: {
      customerRecordsRedacted: { type: Number, default: 0 },
    },
    issuedAt: {
      type: Number,
    },
    requestedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
    completedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

// Keep minimal anonymized deletion audit proof for 365 days within M0 storage limits
MetaDataDeletionRequestSchema.index(
  { requestedAt: 1 },
  { expireAfterSeconds: 365 * 24 * 60 * 60 }
);

export default mongoose.model<IMetaDataDeletionRequest>(
  'MetaDataDeletionRequest',
  MetaDataDeletionRequestSchema
);
