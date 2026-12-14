import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../../core/auth/tenantQueryPlugin';

export interface ISalonStockAuditEntry {
  productId: string;
  sku: string;
  productName: string;
  category: 'Retail' | 'Professional_Supply';
  unitCost: number;
  systemQty: number;
  countedQty: number;
  varianceQty: number;
  varianceValue: number;
  reason?: string;
}

export interface ISalonStockAudit extends Document {
  tenantId: string;
  branchId: string;
  auditCode: string;
  scope: 'all' | 'Retail' | 'Professional_Supply' | 'category';
  scopeCategory?: string;
  status: 'in_progress' | 'completed' | 'cancelled';
  entries: ISalonStockAuditEntry[];
  totalSkusCounted: number;
  totalVarianceUnits: number;
  totalVarianceValue: number;
  completedAt?: Date | null;
  performedBy?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const SalonStockAuditEntrySchema = new Schema<ISalonStockAuditEntry>(
  {
    productId: { type: String, required: true },
    sku: { type: String, required: true, trim: true },
    productName: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['Retail', 'Professional_Supply'],
      default: 'Retail',
    },
    unitCost: { type: Number, default: 0, min: 0 },
    systemQty: { type: Number, required: true, min: 0 },
    countedQty: { type: Number, required: true, min: 0 },
    varianceQty: { type: Number, default: 0 },
    varianceValue: { type: Number, default: 0 },
    reason: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const SalonStockAuditSchema = new Schema<ISalonStockAudit>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, default: 'main', index: true },
    auditCode: { type: String, required: true, trim: true },
    scope: {
      type: String,
      enum: ['all', 'Retail', 'Professional_Supply', 'category'],
      default: 'all',
    },
    scopeCategory: { type: String, trim: true, default: '' },
    status: {
      type: String,
      enum: ['in_progress', 'completed', 'cancelled'],
      default: 'in_progress',
      index: true,
    },
    entries: { type: [SalonStockAuditEntrySchema], default: [] },
    totalSkusCounted: { type: Number, default: 0 },
    totalVarianceUnits: { type: Number, default: 0 },
    totalVarianceValue: { type: Number, default: 0 },
    completedAt: { type: Date, default: null },
    performedBy: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, default: '' },
  },
  {
    timestamps: true,
  }
);

SalonStockAuditSchema.index({ tenantId: 1, auditCode: 1 }, { unique: true });
SalonStockAuditSchema.index({ tenantId: 1, branchId: 1, createdAt: -1 });
SalonStockAuditSchema.plugin(tenantQueryPlugin);

const SalonStockAudit =
  mongoose.models.SalonStockAudit ||
  mongoose.model<ISalonStockAudit>('SalonStockAudit', SalonStockAuditSchema);

export default SalonStockAudit;
