import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../../core/auth/tenantQueryPlugin';

export interface ISalonPackageTemplate extends Document {
  tenantId: string;
  branchId?: string;
  name: string;
  category: string;
  description: string;
  sessionsCount: number;
  validityDays: number;
  price: number;
  originalValue: number;
  savingsAmount: number;
  servicesIncluded: Array<{ serviceName: string; quantity: number }>;
  includedServices?: string[];
  badgeText?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const SalonPackageTemplateSchema = new Schema<ISalonPackageTemplate>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, default: 'main', index: true },
    name: { type: String, required: true },
    category: { type: String, default: 'Bridal & Wellness' },
    description: { type: String, default: '' },
    sessionsCount: { type: Number, default: 3 },
    validityDays: { type: Number, default: 90 },
    price: { type: Number, required: true },
    originalValue: { type: Number, required: true },
    savingsAmount: { type: Number, default: 0 },
    servicesIncluded: [
      {
        serviceName: { type: String, required: true },
        quantity: { type: Number, default: 1 }
      }
    ],
    includedServices: { type: [String], default: [] },
    badgeText: { type: String, default: 'Popular Pass' },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);
SalonPackageTemplateSchema.plugin(tenantQueryPlugin);

export default mongoose.models.SalonPackageTemplate ||
  mongoose.model<ISalonPackageTemplate>('SalonPackageTemplate', SalonPackageTemplateSchema);

