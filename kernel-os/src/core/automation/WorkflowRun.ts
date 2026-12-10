import mongoose, { Schema, Document } from 'mongoose';

export type WorkflowRunStatus =
  | 'running'
  | 'waiting_reply'
  | 'scheduled_delay'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface IWorkflowRunStep {
  nodeId: string;
  nodeLabel: string;
  nodeType: string;
  status: 'executed' | 'waiting' | 'scheduled' | 'skipped' | 'failed';
  detail: string;
  errorDetail?: string;
  durationMs?: number;
  variablesSnapshot?: Record<string, any>;
  timestamp: Date;
}

export interface IWorkflowRun extends Document {
  tenantId: mongoose.Types.ObjectId;
  workflowId: mongoose.Types.ObjectId;
  workflowName: string;
  customerId: mongoose.Types.ObjectId;
  customerName: string;
  customerPhone: string;
  triggerEvent: string;
  status: WorkflowRunStatus;
  currentNodeId?: string;
  resumeAt?: Date;
  totalStepsCount?: number;
  activeLockKey?: string;
  variables: Record<string, any>;
  steps: IWorkflowRunStep[];
  errorMessage?: string;
  startedAt: Date;
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const WorkflowRunStepSchema = new Schema<IWorkflowRunStep>(
  {
    nodeId: { type: String, required: true },
    nodeLabel: { type: String, required: true },
    nodeType: { type: String, required: true },
    status: {
      type: String,
      enum: ['executed', 'waiting', 'scheduled', 'skipped', 'failed'],
      required: true
    },
    detail: { type: String, default: '' },
    errorDetail: { type: String },
    durationMs: { type: Number },
    variablesSnapshot: { type: Schema.Types.Mixed },
    timestamp: { type: Date, default: Date.now }
  },
  { _id: false }
);

const WorkflowRunSchema = new Schema<IWorkflowRun>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    workflowId: { type: Schema.Types.ObjectId, ref: 'Workflow', required: true, index: true },
    workflowName: { type: String, required: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
    customerName: { type: String, default: '' },
    customerPhone: { type: String, default: '' },
    triggerEvent: { type: String, default: 'manual' },
    status: {
      type: String,
      enum: ['running', 'waiting_reply', 'scheduled_delay', 'completed', 'failed', 'cancelled'],
      default: 'running',
      index: true
    },
    currentNodeId: { type: String },
    resumeAt: { type: Date },
    totalStepsCount: { type: Number, default: 0 },
    activeLockKey: { type: String },
    variables: { type: Schema.Types.Mixed, default: {} },
    steps: { type: [WorkflowRunStepSchema], default: [] },
    errorMessage: { type: String },
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date }
  },
  { timestamps: true }
);

WorkflowRunSchema.index({ tenantId: 1, workflowId: 1, createdAt: -1 });
WorkflowRunSchema.index({ tenantId: 1, workflowId: 1, customerId: 1, startedAt: -1 });
WorkflowRunSchema.index({ tenantId: 1, customerId: 1, status: 1 });
WorkflowRunSchema.index({ status: 1, resumeAt: 1 });
// Atomic re-entry guard for workflows with preventReentryWhileActive
WorkflowRunSchema.index(
  { activeLockKey: 1 },
  {
    unique: true,
    partialFilterExpression: {
      activeLockKey: { $type: 'string' },
      status: { $in: ['running', 'waiting_reply', 'scheduled_delay'] },
    },
  }
);
// 30-day TTL on completed/failed/cancelled runs for M0 storage protection
WorkflowRunSchema.index({ completedAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

WorkflowRunSchema.pre('save', function (next) {
  if (Array.isArray(this.steps) && this.steps.length > 100) {
    this.steps = this.steps.slice(-100);
  }
  next();
});

export default mongoose.models.WorkflowRun ||
  mongoose.model<IWorkflowRun>('WorkflowRun', WorkflowRunSchema);
