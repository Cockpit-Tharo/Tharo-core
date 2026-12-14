import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../../core/auth/tenantQueryPlugin';

export interface ISalonStockMovement {
  date: Date;
  type: 'restock' | 'deduct' | 'audit' | 'pos_sale';
  delta: number;
  previousStock: number;
  newStock: number;
  reason: string;
  notes?: string;
}

export interface ISalonProduct extends Document {
  tenantId: string;
  branchId?: string;
  name: string;
  sku: string;
  barcode?: string;
  category: 'Retail' | 'Professional_Supply';
  subCategory?: string;
  brand?: string;
  volume?: string;
  unitOfMeasure?: 'pcs' | 'ml' | 'g' | 'bottle' | 'tube' | 'box' | 'pack';
  netContentValue?: number;
  contentUnit?: 'ml' | 'g' | 'pcs';
  defaultPiecesPerBatch?: number;
  supplierId?: string;
  supplierName?: string;
  stockLevel: number;
  lowStockThreshold: number;
  parLevel?: number;
  mrp?: number;
  sellingPrice?: number;
  price: number;
  costPrice: number;
  costPerContentUnit?: number;
  activeBatchCount?: number;
  totalBatchValue?: number;
  hsnCode?: string;
  gstRate?: number;
  taxInclusive?: boolean;
  commissionRate?: number | null;
  batchNumber?: string;
  expiryDate?: Date | null;
  lastRestockedAt?: Date | null;
  lastAuditedAt?: Date | null;
  description?: string;
  autoRestockEnabled?: boolean;
  autoRestockQuantity?: number;
  autoRestockDate?: Date | null;
  autoRestockInterval?: 'none' | 'weekly' | 'biweekly' | 'monthly';
  stockHistory?: ISalonStockMovement[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const SalonStockMovementSchema = new Schema<ISalonStockMovement>(
  {
    date: { type: Date, default: Date.now },
    type: { type: String, enum: ['restock', 'deduct', 'audit', 'pos_sale'], required: true },
    delta: { type: Number, required: true },
    previousStock: { type: Number, required: true },
    newStock: { type: Number, required: true },
    reason: { type: String, required: true, trim: true },
    notes: { type: String, trim: true }
  },
  { _id: false }
);

const SalonProductSchema = new Schema<ISalonProduct>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, default: 'main', index: true },
    name: { type: String, required: true, trim: true },
    sku: { type: String, required: true, trim: true },
    barcode: { type: String, trim: true },
    category: {
      type: String,
      enum: ['Retail', 'Professional_Supply'],
      default: 'Retail',
      index: true
    },
    subCategory: { type: String, trim: true, default: 'Hair Care', index: true },
    brand: { type: String, trim: true, default: '' },
    volume: { type: String, trim: true, default: '' },
    unitOfMeasure: {
      type: String,
      enum: ['pcs', 'ml', 'g', 'bottle', 'tube', 'box', 'pack'],
      default: 'pcs',
    },
    netContentValue: { type: Number, default: 0, min: 0 },
    contentUnit: { type: String, enum: ['ml', 'g', 'pcs'], default: 'pcs' },
    defaultPiecesPerBatch: { type: Number, default: 1, min: 1 },
    supplierId: { type: String, trim: true, default: '' },
    supplierName: { type: String, trim: true, default: '' },
    stockLevel: { type: Number, required: true, default: 0, min: 0 },
    lowStockThreshold: { type: Number, default: 5, min: 0 },
    parLevel: { type: Number, default: 20, min: 0 },
    mrp: { type: Number, default: 0, min: 0 },
    sellingPrice: { type: Number, default: 0, min: 0 },
    price: { type: Number, required: true, min: 0 },
    costPrice: { type: Number, default: 0, min: 0 },
    costPerContentUnit: { type: Number, default: 0, min: 0 },
    activeBatchCount: { type: Number, default: 0, min: 0 },
    totalBatchValue: { type: Number, default: 0, min: 0 },
    hsnCode: { type: String, trim: true, default: '3305' },
    gstRate: { type: Number, default: 18, min: 0, max: 100 },
    taxInclusive: { type: Boolean, default: true },
    commissionRate: { type: Number, default: null, min: 0, max: 100 },
    batchNumber: { type: String, trim: true, default: '' },
    expiryDate: { type: Date, default: null, index: true },
    lastRestockedAt: { type: Date, default: null },
    lastAuditedAt: { type: Date, default: null },
    description: { type: String, trim: true },
    autoRestockEnabled: { type: Boolean, default: false },
    autoRestockQuantity: { type: Number, default: 10, min: 1 },
    autoRestockDate: { type: Date, default: null },
    autoRestockInterval: {
      type: String,
      enum: ['none', 'weekly', 'biweekly', 'monthly'],
      default: 'none'
    },
    stockHistory: { type: [SalonStockMovementSchema], default: [] },
    isActive: { type: Boolean, default: true, index: true }
  },
  {
    timestamps: true
  }
);

SalonProductSchema.index({ tenantId: 1, branchId: 1, sku: 1 });
SalonProductSchema.index({ tenantId: 1, branchId: 1, barcode: 1 });
SalonProductSchema.index({ tenantId: 1, category: 1, isActive: 1 });
SalonProductSchema.index({ tenantId: 1, subCategory: 1, isActive: 1 });
SalonProductSchema.plugin(tenantQueryPlugin);

const SalonProduct =
  mongoose.models.SalonProduct ||
  mongoose.model<ISalonProduct>('SalonProduct', SalonProductSchema);

export default SalonProduct;
