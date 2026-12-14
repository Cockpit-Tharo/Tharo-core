import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../../core/auth/tenantQueryPlugin';

export type SalonBatchStatus = 'active' | 'depleted' | 'expired' | 'quarantined';
export type SalonContentUnit = 'ml' | 'g' | 'pcs';

export interface ISalonInventoryBatch extends Document {
  tenantId: string;
  branchId: string;
  productId: string;
  sku: string;
  batchNumber: string;
  purchaseOrderId?: string;
  grnReceiptId?: string;
  supplierId?: string;
  supplierName?: string;
  receivedAt: Date;
  expiryDate?: Date | null;
  batchCount: number;
  piecesPerBatch: number;
  totalPieces: number;
  remainingPieces: number;
  unitOfMeasure: string;
  netContentPerPiece: number;
  contentUnit: SalonContentUnit;
  totalContent: number;
  remainingContent: number;
  purchaseUnitCost: number;
  discountPerPiece: number;
  freightPerPiece: number;
  gstRate: number;
  taxInclusivePurchase: boolean;
  itcApplied: boolean;
  landedCostPerPiece: number;
  costPerContentUnit: number;
  batchTotalCost: number;
  remainingValue: number;
  status: SalonBatchStatus;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const SalonInventoryBatchSchema = new Schema<ISalonInventoryBatch>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, default: 'main', index: true },
    productId: { type: String, required: true, index: true },
    sku: { type: String, required: true, trim: true },
    batchNumber: { type: String, required: true, trim: true },
    purchaseOrderId: { type: String, trim: true },
    grnReceiptId: { type: String, trim: true },
    supplierId: { type: String, trim: true },
    supplierName: { type: String, trim: true, default: '' },
    receivedAt: { type: Date, default: Date.now, index: true },
    expiryDate: { type: Date, default: null, index: true },
    batchCount: { type: Number, default: 1, min: 0 },
    piecesPerBatch: { type: Number, default: 1, min: 1 },
    totalPieces: { type: Number, required: true, min: 0 },
    remainingPieces: { type: Number, required: true, min: 0 },
    unitOfMeasure: { type: String, trim: true, default: 'pcs' },
    netContentPerPiece: { type: Number, default: 1, min: 0 },
    contentUnit: { type: String, enum: ['ml', 'g', 'pcs'], default: 'pcs' },
    totalContent: { type: Number, default: 0, min: 0 },
    remainingContent: { type: Number, default: 0, min: 0 },
    purchaseUnitCost: { type: Number, default: 0, min: 0 },
    discountPerPiece: { type: Number, default: 0, min: 0 },
    freightPerPiece: { type: Number, default: 0, min: 0 },
    gstRate: { type: Number, default: 18, min: 0, max: 100 },
    taxInclusivePurchase: { type: Boolean, default: false },
    itcApplied: { type: Boolean, default: true },
    landedCostPerPiece: { type: Number, default: 0, min: 0 },
    costPerContentUnit: { type: Number, default: 0, min: 0 },
    batchTotalCost: { type: Number, default: 0, min: 0 },
    remainingValue: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ['active', 'depleted', 'expired', 'quarantined'],
      default: 'active',
      index: true,
    },
    notes: { type: String, trim: true, default: '' },
  },
  {
    timestamps: true,
  }
);

SalonInventoryBatchSchema.index({
  tenantId: 1,
  branchId: 1,
  productId: 1,
  status: 1,
  expiryDate: 1,
  receivedAt: 1,
});
SalonInventoryBatchSchema.plugin(tenantQueryPlugin);

export const SalonInventoryBatch =
  mongoose.models.SalonInventoryBatch ||
  mongoose.model<ISalonInventoryBatch>('SalonInventoryBatch', SalonInventoryBatchSchema);

export default SalonInventoryBatch;
