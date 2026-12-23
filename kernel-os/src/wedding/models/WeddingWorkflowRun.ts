import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';
import type { WeddingWorkflowNodeType } from './WeddingWorkflow';

export type WeddingWorkflowRunMode = 'live' | 'dry_run';
export type WeddingWorkflowRunStatus =
  | 'running'
  | 'completed'
  | 'partial'
  | 'skipped'
  | 'failed';
export type WeddingWorkflowTraceStatus = 'passed' | 'skipped' | 'failed';

export interface IWeddingWorkflowNodeTrace {
  nodeId: string;
  nodeType: WeddingWorkflowNodeType | string;
  nodeLabel?: string;
  status: WeddingWorkflowTraceStatus;
  message: string;
  skipReason?: string;
  executedAt: Date;
}

export interface IWeddingWorkflowRun extends Document {
  agencyId: Types.ObjectId;
  weddingId: Types.ObjectId;
  workflowId: Types.ObjectId;
  workflowName: string;
  runKey: string;
  mode: WeddingWorkflowRunMode;
  triggerType: string;
  householdId?: Types.ObjectId;
  householdName?: string;
  status: WeddingWorkflowRunStatus;
  nodeTraces: IWeddingWorkflowNodeTrace[];
  sentCount: number;
  skippedCount: number;
  failedCount: number;
  startedAt: Date;
  finishedAt?: Date;
}

const WeddingWorkflowNodeTraceSchema = new Schema<IWeddingWorkflowNodeTrace>(
  {
    nodeId: { type: String, required: true, trim: true },
    nodeType: { type: String, required: true, trim: true },
    nodeLabel: { type: String, trim: true },
    status: {
      type: String,
      enum: ['passed', 'skipped', 'failed'],
      required: true,
    },
    message: { type: String, required: true, trim: true, maxlength: 400 },
    skipReason: { type: String, trim: true, maxlength: 80 },
    executedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const WeddingWorkflowRunSchema = new Schema<IWeddingWorkflowRun>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    weddingId: { type: Schema.Types.ObjectId, required: true, index: true },
    workflowId: { type: Schema.Types.ObjectId, required: true, index: true },
    workflowName: { type: String, required: true, trim: true, maxlength: 140 },
    runKey: { type: String, required: true, trim: true, maxlength: 180 },
    mode: { type: String, enum: ['live', 'dry_run'], default: 'live', required: true },
    triggerType: { type: String, required: true, trim: true },
    householdId: { type: Schema.Types.ObjectId },
    householdName: { type: String, trim: true },
    status: {
      type: String,
      enum: ['running', 'completed', 'partial', 'skipped', 'failed'],
      default: 'running',
      required: true,
    },
    nodeTraces: { type: [WeddingWorkflowNodeTraceSchema], default: [] },
    sentCount: { type: Number, default: 0, min: 0 },
    skippedCount: { type: Number, default: 0, min: 0 },
    failedCount: { type: Number, default: 0, min: 0 },
    startedAt: { type: Date, default: Date.now, required: true },
    finishedAt: { type: Date },
  },
  { versionKey: false }
);

WeddingWorkflowRunSchema.index(
  { startedAt: 1 },
  { expireAfterSeconds: 90 * 24 * 60 * 60 }
);
WeddingWorkflowRunSchema.index({ agencyId: 1, weddingId: 1, startedAt: -1 });
WeddingWorkflowRunSchema.index({ agencyId: 1, weddingId: 1, workflowId: 1, startedAt: -1 });
WeddingWorkflowRunSchema.index({ workflowId: 1, runKey: 1 }, { unique: true, sparse: true });

export default function getWeddingWorkflowRunModel() {
  return getWeddingModel<IWeddingWorkflowRun>(
    'WeddingWorkflowRun',
    WeddingWorkflowRunSchema,
    'weddingWorkflowRuns'
  );
}
