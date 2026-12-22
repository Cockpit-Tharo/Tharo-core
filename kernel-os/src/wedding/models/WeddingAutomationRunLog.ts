import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export type WeddingAutomationRunStatus = 'completed' | 'skipped' | 'partial' | 'failed';
export type WeddingAutomationTriggeredBy = 'scheduler' | 'manual_sync' | 'test_send';

export interface IWeddingAutomationRunLog extends Document {
  agencyId: Types.ObjectId;
  weddingId: Types.ObjectId;
  ruleId: Types.ObjectId;
  ruleKey: string;
  ruleName: string;
  runWindowKey: string;
  triggeredBy: WeddingAutomationTriggeredBy;
  triggeredAt: Date;
  status: WeddingAutomationRunStatus;
  targetedCount: number;
  sentCount: number;
  skippedCount: number;
  failedCount: number;
  skipReasons: Record<string, number>;
  sampleRecipients: string[];
  errorSummary: string;
  createdAt: Date;
  updatedAt: Date;
}

const WeddingAutomationRunLogSchema = new Schema<IWeddingAutomationRunLog>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    weddingId: { type: Schema.Types.ObjectId, required: true, index: true },
    ruleId: { type: Schema.Types.ObjectId, required: true, index: true },
    ruleKey: { type: String, required: true, trim: true, maxlength: 80 },
    ruleName: { type: String, default: '', trim: true, maxlength: 140 },
    runWindowKey: { type: String, required: true, trim: true, maxlength: 120 },
    triggeredBy: {
      type: String,
      enum: ['scheduler', 'manual_sync', 'test_send'],
      default: 'scheduler',
    },
    triggeredAt: { type: Date, default: Date.now, index: true },
    status: {
      type: String,
      enum: ['completed', 'skipped', 'partial', 'failed'],
      default: 'completed',
    },
    targetedCount: { type: Number, default: 0, min: 0 },
    sentCount: { type: Number, default: 0, min: 0 },
    skippedCount: { type: Number, default: 0, min: 0 },
    failedCount: { type: Number, default: 0, min: 0 },
    skipReasons: { type: Schema.Types.Mixed, default: {} },
    sampleRecipients: { type: [String], default: [] },
    errorSummary: { type: String, default: '', trim: true, maxlength: 500 },
  },
  { timestamps: true }
);

WeddingAutomationRunLogSchema.index({ agencyId: 1, weddingId: 1, ruleId: 1, triggeredAt: -1 });
WeddingAutomationRunLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

export default function getWeddingAutomationRunLogModel() {
  return getWeddingModel<IWeddingAutomationRunLog>(
    'WeddingAutomationRunLog',
    WeddingAutomationRunLogSchema,
    'automationRunLogs'
  );
}
