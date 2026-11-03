import mongoose, { Schema, Document } from 'mongoose';

export interface ISalonProduct extends Document {
  tenantId: string;
  name: string;
  sku: string;
  category: 'Retail' | 'Professional_Supply';
  brand?: string;
  volume?: string;
  stockLevel: number;
  lowStockThreshold: number;
  price: number;
  costPrice: number;
  commissionRate?: number;
  description?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const SalonProductSchema = new Schema<ISalonProduct>(
  {
    tenantId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    sku: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['Retail', 'Professional_Supply'],
      default: 'Retail',
      index: true
    },
    brand: { type: String, trim: true, default: 'Tharo Professional' },
    volume: { type: String, trim: true, default: '250ml' },
    stockLevel: { type: Number, required: true, default: 20, min: 0 },
    lowStockThreshold: { type: Number, default: 5 },
    price: { type: Number, required: true, min: 0 },
    costPrice: { type: Number, default: 0, min: 0 },
    commissionRate: { type: Number, default: 10, min: 0, max: 100 },
    description: { type: String, trim: true },
    isActive: { type: Boolean, default: true, index: true }
  },
  {
    timestamps: true
  }
);

SalonProductSchema.index({ tenantId: 1, sku: 1 });
SalonProductSchema.index({ tenantId: 1, category: 1, isActive: 1 });

const SalonProduct =
  mongoose.models.SalonProduct ||
  mongoose.model<ISalonProduct>('SalonProduct', SalonProductSchema);

export default SalonProduct;
