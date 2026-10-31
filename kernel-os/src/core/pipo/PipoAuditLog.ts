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
  undoToken: { type: String },
  latencyMs: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now, index: true },
});

export default mongoose.models.PipoAuditLog || mongoose.model<IPipoAuditLog>('PipoAuditLog', PipoAuditLogSchema);
