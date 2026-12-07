import mongoose, { Schema, Document } from 'mongoose';

export interface IPipoSessionTurn {
  role: 'user' | 'assistant';
  text: string;
  timestamp: Date;
  domains?: string[];
  stagedActionId?: string;
}

export interface IPipoSession extends Document {
  tenantId: mongoose.Types.ObjectId;
  userId: string;
  sessionId: string;
  vertical: string;
  branchId: string;
  turns: IPipoSessionTurn[];
  activeContext: {
    activeSubTab?: string;
    selectedEntityType?: string;
    selectedEntityId?: string;
    lastClientId?: string;
    lastClientName?: string;
    lastPropertyId?: string;
    lastPropertyTitle?: string;
    lastDealId?: string;
    lastVisitId?: string;
    lastAssetId?: string;
    // Salon OS isolated active context
    lastSalonClientId?: string;
    lastSalonClientName?: string;
    lastAppointmentId?: string;
    lastStylistId?: string;
    lastStylistName?: string;
    lastServiceId?: string;
    lastServiceName?: string;
    lastProductId?: string;
    lastInvoiceId?: string;
    lastWaitlistId?: string;
  };
  pendingDisambiguation?: {
    originalTranscript: string;
    stepId: string;
    fieldKey: string;
    entityType: string;
    candidates: Array<{ id: string; label: string; subtitle?: string }>;
    rawPlannedSteps: any[];
  } | null;
  pendingClarification?: {
    originalTranscript: string;
    question: string;
    kind: 'yes_no' | 'choice' | 'missing_fields';
    toolName?: string;
    stepId?: string;
    missingFields?: string[];
    domains?: string[];
    rawPlannedSteps?: any[];
    options?: Array<{ label: string; value: string; tone?: 'primary' | 'danger' | 'neutral' }>;
    createdAt?: Date;
  } | null;
  pendingStagedActionId?: string | null;
  expiresAt: Date;
  updatedAt: Date;
  createdAt: Date;
}

const PipoSessionSchema = new Schema<IPipoSession>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    userId: { type: String, required: true, index: true },
    sessionId: { type: String, required: true, index: true },
    vertical: { type: String, default: 'broker_os' },
    branchId: { type: String, default: 'main' },
    turns: [
      {
        role: { type: String, enum: ['user', 'assistant'], required: true },
        text: { type: String, required: true },
        timestamp: { type: Date, default: Date.now },
        domains: [{ type: String }],
        stagedActionId: { type: String }
      }
    ],
    activeContext: {
      activeSubTab: { type: String },
      selectedEntityType: { type: String },
      selectedEntityId: { type: String },
      lastClientId: { type: String },
      lastClientName: { type: String },
      lastPropertyId: { type: String },
      lastPropertyTitle: { type: String },
      lastDealId: { type: String },
      lastVisitId: { type: String },
      lastAssetId: { type: String },
      lastSalonClientId: { type: String },
      lastSalonClientName: { type: String },
      lastAppointmentId: { type: String },
      lastStylistId: { type: String },
      lastStylistName: { type: String },
      lastServiceId: { type: String },
      lastServiceName: { type: String },
      lastProductId: { type: String },
      lastInvoiceId: { type: String },
      lastWaitlistId: { type: String }
    },
    pendingDisambiguation: { type: Schema.Types.Mixed, default: null },
    pendingClarification: { type: Schema.Types.Mixed, default: null },
    pendingStagedActionId: { type: String, default: null },
    expiresAt: { type: Date, default: () => new Date(Date.now() + 24 * 60 * 60 * 1000) }
  },
  { timestamps: true }
);

PipoSessionSchema.index({ tenantId: 1, vertical: 1, sessionId: 1 }, { unique: true });
PipoSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.PipoSession || mongoose.model<IPipoSession>('PipoSession', PipoSessionSchema);
