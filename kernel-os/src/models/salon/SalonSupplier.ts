import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../../core/auth/tenantQueryPlugin';

export interface ISalonSupplier extends Document {
  tenantId: string;
  branchId: string;
  name: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  gstin?: string;
  address?: string;
  categories: string[];
  paymentTerms: 'immediate' | 'net_7' | 'net_15' | 'net_30';
  leadTimeDays: number;
  notes?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const SalonSupplierSchema = new Schema<ISalonSupplier>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, default: 'main', index: true },
    name: { type: String, required: true, trim: true },
    contactPerson: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, default: '' },
    gstin: { type: String, trim: true, uppercase: true, default: '' },
    address: { type: String, trim: true, default: '' },
    categories: { type: [String], default: [] },
    paymentTerms: {
      type: String,
      enum: ['immediate', 'net_7', 'net_15', 'net_30'],
      default: 'net_15',
    },
    leadTimeDays: { type: Number, default: 3, min: 0 },
    notes: { type: String, trim: true, default: '' },
    isActive: { type: Boolean, default: true, index: true },
  },
  {
    timestamps: true,
  }
);

SalonSupplierSchema.index({ tenantId: 1, branchId: 1, isActive: 1, name: 1 });
SalonSupplierSchema.plugin(tenantQueryPlugin);

const SalonSupplier =
  mongoose.models.SalonSupplier ||
  mongoose.model<ISalonSupplier>('SalonSupplier', SalonSupplierSchema);

export default SalonSupplier;
