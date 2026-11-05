import mongoose, { Schema, Document } from 'mongoose';

export interface IDentalService extends Document {
  tenantId: string;
  name: string;
  category: string;
  code?: string;
  description?: string;
  durationMinutes: number;
  price: number;
  costPrice?: number;
  commissionRate?: number;
  isActive: boolean;
  isPopular?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const DentalServiceSchema = new Schema<IDentalService>(
  {
    tenantId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true, default: 'General & Consultation', index: true },
    code: { type: String, trim: true },
    description: { type: String },
    durationMinutes: { type: Number, required: true, default: 30 },
    price: { type: Number, required: true, min: 0 },
    costPrice: { type: Number, default: 0, min: 0 },
    commissionRate: { type: Number, default: 15, min: 0, max: 100 },
    isActive: { type: Boolean, default: true, index: true },
    isPopular: { type: Boolean, default: false }
  },
  {
    timestamps: true
  }
);

DentalServiceSchema.index({ tenantId: 1, isActive: 1, category: 1 });

export default mongoose.models.DentalService ||
  mongoose.model<IDentalService>('DentalService', DentalServiceSchema);

