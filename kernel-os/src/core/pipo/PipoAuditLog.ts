import mongoose, { Schema, Document } from 'mongoose';

export interface IPipoAuditLog extends Document {
  tenantId: mongoose.Types.ObjectId;
  userId?: string;
  audioLengthSeconds?: number;
  rawTranscript: string;
  action: string;
  entities: Record<string, any>;
  confidence: number;
  requiresConfirmation: boolean;
  affectedModel?: string;
  affectedId?: string;
  undoToken?: string;
  stagedActionId?: string;
  stepId?: string;
  toolName?: string;
  domain?: string;
  undoOperation?: 'DELETE' | 'RESTORE' | 'NONE';
  undoModelName?: string;
  undoDocumentId?: string;
  beforeSnapshot?: Record<string, any> | null;
  undoSteps?: Array<{
    operation: 'DELETE' | 'RESTORE';
    modelName: string;
    documentId: string;
    beforeSnapshot?: Record<string, any> | null;
  }>;
  undoExpiresAt?: Date;
  revertedAt?: Date;
  latencyMs: number;
  createdAt: Date;
}

const PipoAuditLogSchema = new Schema<IPipoAuditLog>({
  tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  userId: { type: String },
  audioLengthSeconds: { type: Number },
  rawTranscript: { type: String, required: true },
  action: { type: String, required: true },
  entities: { type: Schema.Types.Mixed },
  confidence: { type: Number, default: 0.95 },
  requiresConfirmation: { type: Boolean, default: false },
  affectedModel: { type: String },
  affectedId: { type: String },
  undoToken: { type: String, index: true },
  stagedActionId: { type: String, index: true },
  stepId: { type: String },
  toolName: { type: String },
  domain: { type: String },
  undoOperation: { type: String, enum: ['DELETE', 'RESTORE', 'NONE'], default: 'NONE' },
  undoModelName: { type: String },
  undoDocumentId: { type: String },
  beforeSnapshot: { type: Schema.Types.Mixed },
  undoSteps: { type: [Schema.Types.Mixed], default: [] },
  undoExpiresAt: { type: Date },
  revertedAt: { type: Date },
  latencyMs: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
});

PipoAuditLogSchema.index({ tenantId: 1, createdAt: -1 });
PipoAuditLogSchema.index({ tenantId: 1, userId: 1, createdAt: -1 });
PipoAuditLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

export default mongoose.models.PipoAuditLog || mongoose.model<IPipoAuditLog>('PipoAuditLog', PipoAuditLogSchema);
