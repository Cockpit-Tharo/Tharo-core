import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../../core/auth/tenantQueryPlugin';

export type SalonValuationMethod = 'fefo' | 'fifo' | 'wac';
export type SalonCommissionBasis = 'net_ex_gst' | 'net_after_discount' | 'gross_selling';
export type SalonPackageCommissionRule = 'zero' | 'prorated' | 'full_menu';

export interface ISalonInventorySettings extends Document {
  tenantId: string;
  branchId?: string;
  retailLabel: string;
  backbarLabel: string;
  customCategories: string[];
  valuationMethod: SalonValuationMethod;
  gstInputCreditEligible: boolean;
  availableGstRates: number[];
  defaultGstRate: number;
  defaultHsnCode: string;
  commissionBasis: SalonCommissionBasis;
  packageRedemptionCommissionRule?: SalonPackageCommissionRule;
  deductBackbarFromServiceCommission: boolean;
  defaultLeadTimeDays: number;
  defaultSafetyStockDays: number;
  deadStockThresholdDays: number;
  lowStockDefaultThreshold: number;
  parDefaultQuantity: number;
  createdAt: Date;
  updatedAt: Date;
}

const SalonInventorySettingsSchema = new Schema<ISalonInventorySettings>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, default: 'main', index: true },
    retailLabel: { type: String, trim: true, default: 'Retail' },
    backbarLabel: { type: String, trim: true, default: 'Backbar' },
    customCategories: {
      type: [String],
      default: [
        'Hair Care',
        'Color & Developer',
        'Skin & Facial',
        'Wax & Depilatory',
        'Nails & Lashes',
        'Sanitization & Tools',
        "Men's Grooming",
      ],
    },
    valuationMethod: {
      type: String,
      enum: ['fefo', 'fifo', 'wac'],
      default: 'fefo',
    },
    gstInputCreditEligible: { type: Boolean, default: true },
    availableGstRates: { type: [Number], default: [0, 5, 12, 18, 28] },
    defaultGstRate: { type: Number, default: 18, min: 0, max: 100 },
    defaultHsnCode: { type: String, trim: true, default: '3305' },
    commissionBasis: {
      type: String,
      enum: ['net_ex_gst', 'net_after_discount', 'gross_selling'],
      default: 'net_ex_gst',
    },
    packageRedemptionCommissionRule: {
      type: String,
      enum: ['zero', 'prorated', 'full_menu'],
      default: 'prorated',
    },
    deductBackbarFromServiceCommission: { type: Boolean, default: false },
    defaultLeadTimeDays: { type: Number, default: 7, min: 0, max: 365 },
    defaultSafetyStockDays: { type: Number, default: 5, min: 0, max: 365 },
    deadStockThresholdDays: { type: Number, default: 60, min: 7, max: 730 },
    lowStockDefaultThreshold: { type: Number, default: 5, min: 0 },
    parDefaultQuantity: { type: Number, default: 20, min: 1 },
  },
  {
    timestamps: true,
  }
);

SalonInventorySettingsSchema.index({ tenantId: 1, branchId: 1 }, { unique: true });
SalonInventorySettingsSchema.plugin(tenantQueryPlugin);

export const SalonInventorySettings =
  mongoose.models.SalonInventorySettings ||
  mongoose.model<ISalonInventorySettings>('SalonInventorySettings', SalonInventorySettingsSchema);

export default SalonInventorySettings;
