import mongoose, { Schema, Document } from 'mongoose';
import { IClientResolution, ITechnicalDiagnostics } from './errorTaxonomy';

export type LogLevel = 'INFO' | 'WARN' | 'ERROR' | 'SECURITY';
export type LogCategory = 
  | 'AUTH' 
  | 'TENANT' 
  | 'BILLING' 
  | 'CHANNELS' 
  | 'RESILIENCE' 
  | 'WEBHOOK' 
  | 'BROADCAST' 
  | 'CLINICAL' 
  | 'SALON'
  | 'REAL_ESTATE'
  | 'SYSTEM';

export interface ISystemEventLog extends Document {
  timestamp: Date;
  level: LogLevel;
  category: LogCategory;
  vertical?: 'dental' | 'salon' | 'developer_os' | 'broker_os' | 'real_estate' | 'wedding' | 'core';
  action: string;
  summary: string;
  tenantId?: mongoose.Types.ObjectId | null;
  tenantSlug?: string;
  shardTag: string; // Shard routing key (tenantId string or 'GLOBAL_CLUSTER')
  
  // Actor Attribution
  actor?: {
    userId?: mongoose.Types.ObjectId;
    name?: string;
    email?: string;
    role?: string;
    ipAddress?: string;
    userAgent?: string;
  };

  // Target Entity
  target?: {
    type: string;
    id: string;
    name?: string;
  };

  // Structured Payload
  details?: Record<string, any>;

  // Technical Diagnostics (Super Admin / Developer)
  errorDetails?: ITechnicalDiagnostics;

  // Client-Facing Explanatory & Resolution Playbook (Staff / Receptionist)
  clientResolution?: IClientResolution;

  // Audit Resolution Workflow (Editable by Super Admins / Developers / Delegated Editors)
  resolutionStatus?: 'open' | 'investigating' | 'resolved' | 'archived';
  resolutionNote?: string;
  resolvedBy?: {
    userId?: string;
    name?: string;
    email?: string;
    role?: string;
  };
  resolvedAt?: Date;
  editHistory?: Array<{
    editedAt: Date;
    editedBy: string;
    action: string;
    note?: string;
  }>;

  source: string;
  durationMs?: number;
  createdAt: Date;
}

const SystemEventLogSchema = new Schema<ISystemEventLog>({
  timestamp: { type: Date, default: Date.now, index: true },
  level: { 
    type: String, 
    enum: ['INFO', 'WARN', 'ERROR', 'SECURITY'], 
    required: true, 
    index: true 
  },
  category: { 
    type: String, 
    enum: ['AUTH', 'TENANT', 'BILLING', 'CHANNELS', 'RESILIENCE', 'WEBHOOK', 'BROADCAST', 'CLINICAL', 'SALON', 'REAL_ESTATE', 'SYSTEM'], 
    required: true, 
    index: true 
  },
  vertical: { 
    type: String, 
    enum: ['dental', 'salon', 'developer_os', 'broker_os', 'real_estate', 'wedding', 'core'],
    default: 'core', 
    index: true 
  },
  action: { type: String, required: true, index: true },
  summary: { type: String, required: true },
  tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', default: null, index: true },
  tenantSlug: { type: String, default: null, index: true },
  shardTag: { type: String, required: true, index: true },
  
  actor: {
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    name: { type: String },
    email: { type: String },
    role: { type: String },
    ipAddress: { type: String },
    userAgent: { type: String }
  },
  target: {
    type: { type: String },
    id: { type: String },
    name: { type: String }
  },
  details: { type: Schema.Types.Mixed, default: {} },
  
  errorDetails: {
    type: new Schema({
      message: { type: String },
      code: { type: Schema.Types.Mixed },
      stack: { type: String },
      upstreamProvider: { type: String },
      rawResponse: { type: Schema.Types.Mixed },
      httpStatus: { type: Number }
    }, { _id: false }),
    default: null
  },

  clientResolution: {
    type: new Schema({
      friendlyTitle: { type: String },
      plainExplanation: { type: String },
      operationalImpact: { type: String },
      incidentReferenceCode: { type: String },
      actionSteps: [{ type: String }],
      actionCta: {
        label: { type: String },
        url: { type: String },
        actionType: { type: String },
        route: { type: String }
      }
    }, { _id: false }),
    default: null
  },

  resolutionStatus: {
    type: String,
    enum: ['open', 'investigating', 'resolved', 'archived'],
    default: 'open'
  },
  resolutionNote: { type: String, trim: true },
  resolvedBy: {
    userId: { type: String },
    name: { type: String },
    email: { type: String },
    role: { type: String }
  },
  resolvedAt: { type: Date },
  editHistory: [
    {
      editedAt: { type: Date, default: Date.now },
      editedBy: { type: String },
      action: { type: String },
      note: { type: String }
    }
  ],

  source: { type: String, default: 'kernel-os' },
  durationMs: { type: Number }
}, {
  timestamps: { createdAt: true, updatedAt: false }
});

// Shard compound index (Single-cluster multi-shard distribution)
SystemEventLogSchema.index({ shardTag: 1, _id: 1 });

// Fast Query Indexes
SystemEventLogSchema.index({ createdAt: -1 });
SystemEventLogSchema.index({ tenantId: 1, createdAt: -1 });
SystemEventLogSchema.index({ tenantId: 1, level: 1, createdAt: -1 });
SystemEventLogSchema.index({ tenantId: 1, category: 1, createdAt: -1 });
SystemEventLogSchema.index({ level: 1, createdAt: -1 });
SystemEventLogSchema.index({ category: 1, createdAt: -1 });

// 30-Day Default Auto Retention TTL Index on M0 Free Tier (override via LOG_RETENTION_DAYS)
const RETENTION_DAYS = parseInt(process.env.LOG_RETENTION_DAYS || '30', 10);
SystemEventLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: RETENTION_DAYS * 24 * 60 * 60 });

export default mongoose.model<ISystemEventLog>('SystemEventLog', SystemEventLogSchema);

