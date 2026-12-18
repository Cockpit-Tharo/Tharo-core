import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../../core/auth/tenantQueryPlugin';

export type SalonStockMovementType =
  | 'opening'
  | 'grn_receipt'
  | 'pos_sale'
  | 'pos_return'
  | 'service_consumption'
  | 'backbar_usage'
  | 'wastage'
  | 'audit_adjustment'
  | 'manual_add'
  | 'manual_deduct'
  | 'transfer_out'
  | 'transfer_in';

export interface ISalonStockMovementRecord extends Document {
  tenantId: string;
  branchId: string;
  productId: string;
  productName: string;
  sku: string;
  category: 'Retail' | 'Professional_Supply';
  type: SalonStockMovementType;
  delta: number;
  previousStock: number;
  newStock: number;
  unitCost: number;
  totalCostImpact: number;
  reason?: string;
  notes?: string;
  performedBy?: string;
  staffId?: string;
  staffName?: string;
  invoiceId?: string;
  appointmentId?: string;
  purchaseOrderId?: string;
  auditSessionId?: string;
  batchNumber?: string;
  expiryDate?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const SalonStockMovementRecordSchema = new Schema<ISalonStockMovementRecord>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, default: 'main', index: true },
    productId: { type: String, required: true, index: true },
    productName: { type: String, required: true, trim: true },
    sku: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['Retail', 'Professional_Supply'],
      default: 'Retail',
      index: true,
    },
    type: {
      type: String,
      enum: [
        'opening',
        'grn_receipt',
        'pos_sale',
        'pos_return',
        'service_consumption',
        'backbar_usage',
        'wastage',
        'audit_adjustment',
        'manual_add',
        'manual_deduct',
        'transfer_out',
        'transfer_in',
      ],
      required: true,
      index: true,
    },
    delta: { type: Number, required: true },
    previousStock: { type: Number, required: true, min: 0 },
    newStock: { type: Number, required: true, min: 0 },
    unitCost: { type: Number, default: 0, min: 0 },
    totalCostImpact: { type: Number, default: 0 },
    reason: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, default: '' },
    performedBy: { type: String, trim: true, default: '' },
    staffId: { type: String, trim: true },
    staffName: { type: String, trim: true },
    invoiceId: { type: String, trim: true, index: true },
    appointmentId: { type: String, trim: true, index: true },
    purchaseOrderId: { type: String, trim: true, index: true },
    auditSessionId: { type: String, trim: true, index: true },
    batchNumber: { type: String, trim: true },
    expiryDate: { type: Date, default: null },
  },
  {
    timestamps: true,
  }
);

SalonStockMovementRecordSchema.index({ tenantId: 1, branchId: 1, createdAt: -1 });
SalonStockMovementRecordSchema.index({ tenantId: 1, productId: 1, createdAt: -1 });
SalonStockMovementRecordSchema.index({ tenantId: 1, branchId: 1, type: 1, createdAt: -1 });
SalonStockMovementRecordSchema.plugin(tenantQueryPlugin);

const SalonStockMovement =
  mongoose.models.SalonStockMovement ||
  mongoose.model<ISalonStockMovementRecord>('SalonStockMovement', SalonStockMovementRecordSchema);

export default SalonStockMovement;
