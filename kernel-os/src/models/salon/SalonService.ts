import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../../core/auth/tenantQueryPlugin';

export interface ISalonServiceConsumable {
  productId: string;
  productName: string;
  sku: string;
  qtyPerService: number;
  unit: string;
}

export interface ISalonService extends Document {
  tenantId: string;
  branchId?: string;
  name: string;
  category: string;
  description?: string;
  durationMinutes: number;
  price: number;
  costPrice?: number;
  productLoadCost?: number;
  commissionRate: number; // e.g. 15 for 15%
  gstRate?: number;
  taxInclusive?: boolean;
  hsnSac?: string;
  consumables?: ISalonServiceConsumable[];
  onlineBookable?: boolean;
  isActive: boolean;
  bufferTimeMinutes?: number;
  createdAt: Date;
  updatedAt: Date;
}

const SalonServiceSchema = new Schema<ISalonService>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, default: 'main', index: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true, index: true },
    description: { type: String, trim: true },
    durationMinutes: { type: Number, required: true, default: 45 },
    price: { type: Number, required: true, min: 0 },
    costPrice: { type: Number, default: 0 },
    productLoadCost: { type: Number, default: 0, min: 0 },
    commissionRate: { type: Number, default: 0, min: 0, max: 100 },
    gstRate: { type: Number, default: 18, min: 0, max: 100 },
    taxInclusive: { type: Boolean, default: false },
    hsnSac: { type: String, trim: true, default: '' },
    consumables: {
      type: [
        {
          productId: { type: String, required: true, trim: true },
          productName: { type: String, required: true, trim: true },
          sku: { type: String, trim: true, default: '' },
          qtyPerService: { type: Number, required: true, min: 0.01 },
          unit: { type: String, trim: true, default: 'pcs' },
        },
      ],
      default: [],
    },
    onlineBookable: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true, index: true },
    bufferTimeMinutes: { type: Number, default: 5 }
  },
  {
    timestamps: true
  }
);

SalonServiceSchema.index({ tenantId: 1, category: 1, isActive: 1 });
SalonServiceSchema.index({ tenantId: 1, name: 'text', description: 'text' });
SalonServiceSchema.plugin(tenantQueryPlugin);

export default mongoose.models.SalonService || mongoose.model<ISalonService>('SalonService', SalonServiceSchema);
