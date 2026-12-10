import mongoose, { Schema, Document } from 'mongoose';

export type DentalAuditAction =
  | 'INVOICE_EDIT'
  | 'DISCOUNT_OVERRIDE'
  | 'REFUND_ISSUED'
  | 'PATIENT_DELETED'
  | 'STOCK_ADJUSTMENT'
  | 'PRICE_MODIFIED'
  | 'CHAIR_MAINTENANCE'
  | 'HOLIDAY_ADDED'
  | 'BULK_IMPORT';

export type DentalAuditEntityType =
  | 'invoice'
  | 'patient'
  | 'service'
  | 'inventory'
  | 'chair'
  | 'holiday'
  | 'expense'
  | 'staff'
  | 'vendor';

export interface IDentalAuditLog extends Document {
  tenantId: string;
  branchId: string;
  action: DentalAuditAction;
  entityType: DentalAuditEntityType;
  entityId: string;
  entityLabel?: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  diff?: {
    before?: unknown;
    after?: unknown;
  };
  ipAddress?: string;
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
  timestamp: Date;
  createdAt: Date;
  updatedAt: Date;
}

const DentalAuditLogSchema = new Schema<IDentalAuditLog>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, required: true, default: 'all', index: true },
    action: {
      type: String,
      enum: [
        'INVOICE_EDIT',
        'DISCOUNT_OVERRIDE',
        'REFUND_ISSUED',
        'PATIENT_DELETED',
        'STOCK_ADJUSTMENT',
        'PRICE_MODIFIED',
        'CHAIR_MAINTENANCE',
        'HOLIDAY_ADDED',
        'BULK_IMPORT'
      ],
      required: true,
      index: true
    },
    entityType: {
      type: String,
      enum: ['invoice', 'patient', 'service', 'inventory', 'chair', 'holiday', 'expense', 'staff', 'vendor'],
      required: true
    },
    entityId: { type: String, required: true },
    entityLabel: { type: String, trim: true },
    actorId: { type: String, required: true },
    actorName: { type: String, required: true },
    actorRole: { type: String, required: true },
    diff: {
      before: { type: Schema.Types.Mixed },
      after: { type: Schema.Types.Mixed }
    },
    ipAddress: { type: String, trim: true },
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
    timestamp: { type: Date, default: Date.now, index: true }
  },
  { timestamps: true }
);

DentalAuditLogSchema.index({ tenantId: 1, timestamp: -1 });
DentalAuditLogSchema.index({ tenantId: 1, createdAt: -1 });
DentalAuditLogSchema.index({ tenantId: 1, branchId: 1, action: 1, timestamp: -1 });
DentalAuditLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 24 * 60 * 60 });

DentalAuditLogSchema.pre('save', function (next) {
  if (Array.isArray(this.editHistory) && this.editHistory.length > 50) {
    this.editHistory = this.editHistory.slice(-50);
  }
  next();
});

export default mongoose.models.DentalAuditLog ||
  mongoose.model<IDentalAuditLog>('DentalAuditLog', DentalAuditLogSchema);
