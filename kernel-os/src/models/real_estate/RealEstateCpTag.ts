import mongoose, { Schema, Document } from 'mongoose';

export type CpTagStatus = 'Active' | 'Expiring Soon' | 'Expired' | 'Disputed' | 'Converted';
export type CpTagProofChannel = 'Developer Portal' | 'WhatsApp' | 'Email' | 'Walk-in Slip';

export interface ICpTagResolutionLogEntry {
  action: string;
  actor: string;
  note: string;
  createdAt: Date;
}

export interface IRealEstateCpTag extends Document {
  tenantId: string;
  vertical: 'broker_os';
  tagCode: string;
  leadId: string;
  leadName: string;
  leadPhone: string;
  normalizedPhone: string;
  developerName: string;
  projectId?: string;
  projectName: string;
  subBrokerId?: string;
  subBrokerName?: string;
  assignedAgentName?: string;
  taggedAt: Date;
  validityDays: number;
  expiresAt: Date;
  status: CpTagStatus;
  proofChannel: CpTagProofChannel;
  acknowledgementRef?: string;
  proofNote?: string;
  hasConflict: boolean;
  conflictReason?: string;
  conflictWithTagId?: string;
  conflictResolvedAt?: Date;
  conflictResolutionNote?: string;
  resolutionLog: ICpTagResolutionLogEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const CpTagResolutionLogSchema = new Schema<ICpTagResolutionLogEntry>(
  {
    action: { type: String, required: true, trim: true },
    actor: { type: String, default: 'Principal Desk', trim: true },
    note: { type: String, required: true, trim: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const RealEstateCpTagSchema = new Schema<IRealEstateCpTag>(
  {
    tenantId: { type: String, required: true, index: true },
    vertical: { type: String, enum: ['broker_os'], default: 'broker_os', index: true },
    tagCode: { type: String, required: true, trim: true, index: true },
    leadId: { type: String, required: true, trim: true, index: true },
    leadName: { type: String, required: true, trim: true },
    leadPhone: { type: String, required: true, trim: true },
    normalizedPhone: { type: String, required: true, trim: true, index: true },
    developerName: { type: String, required: true, trim: true },
    projectId: { type: String, trim: true },
    projectName: { type: String, required: true, trim: true },
    subBrokerId: { type: String, trim: true },
    subBrokerName: { type: String, trim: true },
    assignedAgentName: { type: String, trim: true },
    taggedAt: { type: Date, default: Date.now },
    validityDays: { type: Number, default: 45, min: 1, max: 365 },
    expiresAt: { type: Date, required: true, index: true },
    status: {
      type: String,
      enum: ['Active', 'Expiring Soon', 'Expired', 'Disputed', 'Converted'],
      default: 'Active',
      index: true,
    },
    proofChannel: {
      type: String,
      enum: ['Developer Portal', 'WhatsApp', 'Email', 'Walk-in Slip'],
      default: 'Developer Portal',
    },
    acknowledgementRef: { type: String, trim: true },
    proofNote: { type: String, trim: true },
    hasConflict: { type: Boolean, default: false, index: true },
    conflictReason: { type: String, trim: true },
    conflictWithTagId: { type: String, trim: true },
    conflictResolvedAt: { type: Date },
    conflictResolutionNote: { type: String, trim: true },
    resolutionLog: [CpTagResolutionLogSchema],
  },
  { timestamps: true }
);

RealEstateCpTagSchema.index({ tenantId: 1, vertical: 1, status: 1, expiresAt: 1 });
RealEstateCpTagSchema.index({ tenantId: 1, normalizedPhone: 1, developerName: 1 });

export default mongoose.models.RealEstateCpTag ||
  mongoose.model<IRealEstateCpTag>('RealEstateCpTag', RealEstateCpTagSchema);
