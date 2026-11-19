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
    timestamp: { type: Date, default: Date.now, index: true }
  },
  { timestamps: true }
);

DentalAuditLogSchema.index({ tenantId: 1, timestamp: -1 });
DentalAuditLogSchema.index({ tenantId: 1, branchId: 1, action: 1, timestamp: -1 });

export default mongoose.models.DentalAuditLog ||
  mongoose.model<IDentalAuditLog>('DentalAuditLog', DentalAuditLogSchema);
