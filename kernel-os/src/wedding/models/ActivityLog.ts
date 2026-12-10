import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export interface IActivityLog extends Document {
  agencyId: Types.ObjectId;
  weddingId: Types.ObjectId;
  actorRole: 'planner' | 'host' | 'guest' | 'crew' | 'system';
  actorId?: string;
  actorName: string;
  action: string;
  summary: string;
  entityType: string;
  entityId?: string;
  metadata?: Record<string, any>;
  hostVisible: boolean;
  createdAt: Date;
}

const ActivityLogSchema = new Schema<IActivityLog>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    weddingId: { type: Schema.Types.ObjectId, required: true, index: true },
    actorRole: {
      type: String,
      enum: ['planner', 'host', 'guest', 'crew', 'system'],
      required: true,
    },
    actorId: { type: String },
    actorName: { type: String, required: true },
    action: { type: String, required: true, index: true },
    summary: { type: String, required: true },
    entityType: { type: String, required: true },
    entityId: { type: String },
    metadata: { type: Schema.Types.Mixed },
    hostVisible: { type: Boolean, default: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

ActivityLogSchema.index({ agencyId: 1, weddingId: 1, createdAt: -1 });
ActivityLogSchema.index({ weddingId: 1, hostVisible: 1, createdAt: -1 });
ActivityLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

export default function getActivityLogModel() {
  return getWeddingModel<IActivityLog>('WeddingActivityLog', ActivityLogSchema, 'activityLogs');
}
