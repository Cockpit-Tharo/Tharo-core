import mongoose, { Schema, Document } from 'mongoose';

export interface IStagedStepPreviewField {
  key: string;
  label: string;
  value: string;
  previousValue?: string;
  editable?: boolean;
  inputType?: 'text' | 'number' | 'date' | 'time' | 'select';
  options?: string[];
}

export interface IStagedActionStep {
  stepId: string;
  order: number;
  toolName: string;
  domain: string;
  title: string;
  subtitle?: string;
  riskTier: 'T0' | 'T1' | 'T2' | 'T3';
  enabledByDefault: boolean;
  dependsOnStepIds: string[];
  validatedArgs: Record<string, any>;
  previewFields: IStagedStepPreviewField[];
  preFlightWarnings: string[];
  deepLinkTab?: string;
  undoSupported: boolean;
  reversibleNote?: string;
}

export interface IExecutedStepRecord {
  stepId: string;
  toolName: string;
  title: string;
  status: 'EXECUTED' | 'SKIPPED' | 'FAILED' | 'UNDONE';
  summary: string;
  affectedModel?: string;
  affectedId?: string;
  undoToken?: string;
  undoSupported: boolean;
  outputs?: Record<string, any>;
  deepLinkTab?: string;
  error?: string;
  undoneAt?: Date;
}

export interface IPipoStagedAction extends Document {
  stagedActionId: string;
  tenantId: mongoose.Types.ObjectId;
  userId: string;
  userRole: string;
  branchId: string;
  sessionId?: string;
  vertical: string;
  rawTranscript: string;
  isVoice: boolean;
  planTitle: string;
  planSummary: string;
  riskTier: 'T1' | 'T2' | 'T3';
  timerMode: 'AUTO_COUNTDOWN' | 'MANUAL_ONLY';
  countdownSeconds: number;
  steps: IStagedActionStep[];
  status: 'PENDING' | 'EXECUTING' | 'EXECUTED' | 'PARTIAL' | 'CANCELLED' | 'EXPIRED';
  executionResults: IExecutedStepRecord[];
  creditsCharged: number;
  expiresAt: Date;
  executedAt?: Date;
  cancelledAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const PipoStagedActionSchema = new Schema<IPipoStagedAction>(
  {
    stagedActionId: { type: String, required: true, unique: true, index: true },
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    userId: { type: String, required: true, index: true },
    userRole: { type: String, required: true, default: 'advisor' },
    branchId: { type: String, default: 'main' },
    sessionId: { type: String },
    vertical: { type: String, required: true, default: 'broker_os', index: true },
    rawTranscript: { type: String, required: true },
    isVoice: { type: Boolean, default: false },
    planTitle: { type: String, required: true },
    planSummary: { type: String, required: true },
    riskTier: { type: String, enum: ['T1', 'T2', 'T3'], required: true },
    timerMode: { type: String, enum: ['AUTO_COUNTDOWN', 'MANUAL_ONLY'], default: 'AUTO_COUNTDOWN' },
    countdownSeconds: { type: Number, default: 8 },
    steps: { type: Schema.Types.Mixed, required: true, default: [] },
    status: {
      type: String,
      enum: ['PENDING', 'EXECUTING', 'EXECUTED', 'PARTIAL', 'CANCELLED', 'EXPIRED'],
      default: 'PENDING',
      index: true
    },
    executionResults: { type: Schema.Types.Mixed, default: [] },
    creditsCharged: { type: Number, default: 0 },
    expiresAt: { type: Date, default: () => new Date(Date.now() + 15 * 60 * 1000) },
    executedAt: { type: Date },
    cancelledAt: { type: Date }
  },
  { timestamps: true }
);

PipoStagedActionSchema.index({ tenantId: 1, userId: 1, status: 1 });
PipoStagedActionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 3600 });

export default mongoose.models.PipoStagedAction ||
  mongoose.model<IPipoStagedAction>('PipoStagedAction', PipoStagedActionSchema);
