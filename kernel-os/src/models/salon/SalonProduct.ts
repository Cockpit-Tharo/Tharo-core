import mongoose, { Schema, Document } from 'mongoose';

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
  supplierName?: string;
  stockLevel: number;
  lowStockThreshold: number;
  price: number;
  costPrice: number;
  commissionRate?: number | null;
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
    brand: { type: String, trim: true, default: 'Tharo Professional' },
    volume: { type: String, trim: true, default: '250ml' },
    supplierName: { type: String, trim: true, default: '' },
    stockLevel: { type: Number, required: true, default: 20, min: 0 },
    lowStockThreshold: { type: Number, default: 5 },
    price: { type: Number, required: true, min: 0 },
    costPrice: { type: Number, default: 0, min: 0 },
    commissionRate: { type: Number, default: null, min: 0, max: 100 },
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

SalonProductSchema.index({ tenantId: 1, sku: 1 });
SalonProductSchema.index({ tenantId: 1, category: 1, isActive: 1 });
SalonProductSchema.index({ tenantId: 1, subCategory: 1, isActive: 1 });

const SalonProduct =
  mongoose.models.SalonProduct ||
  mongoose.model<ISalonProduct>('SalonProduct', SalonProductSchema);

export default SalonProduct;
