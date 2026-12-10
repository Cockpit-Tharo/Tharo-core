import mongoose, { Schema, Document } from 'mongoose';

export type VendorCategory =
  | 'hosting'
  | 'database'
  | 'redis'
  | 'storage'
  | 'ai_llm'
  | 'telephony'
  | 'messaging'
  | 'observability'
  | 'domain'
  | 'saas'
  | 'other';

export type VendorBillingCycle = 'monthly' | 'yearly' | 'one_time';
export type VendorCurrency = 'INR' | 'USD';
export type VendorStatus = 'active' | 'paused' | 'cancelled';

export interface IVendorSubscription extends Document {
  vendorName: string;
  category: VendorCategory;
  planLabel: string;
  billingCycle: VendorBillingCycle;
  amountOriginal: number;
  currency: VendorCurrency;
  fxRateSnapshot: number;
  monthlyEquivalentInr: number;
  renewalDate?: Date | null;
  status: VendorStatus;
  notes?: string;
  createdByEmail?: string;
  createdAt: Date;
  updatedAt: Date;
}

export function computeMonthlyEquivalentInr(params: {
  amountOriginal: number;
  currency: VendorCurrency;
  billingCycle: VendorBillingCycle;
  fxRateSnapshot?: number;
}): number {
  const amt = Math.max(0, Number(params.amountOriginal || 0));
  const fx =
    params.currency === 'USD'
      ? Math.max(1, Number(params.fxRateSnapshot || process.env.USD_TO_INR_FX_RATE || 85))
      : 1;
  const inrTotal = amt * fx;
  if (params.billingCycle === 'yearly') {
    return Number((inrTotal / 12).toFixed(2));
  }
  if (params.billingCycle === 'one_time') {
    return 0;
  }
  return Number(inrTotal.toFixed(2));
}

const VendorSubscriptionSchema = new Schema<IVendorSubscription>(
  {
    vendorName: { type: String, required: true, trim: true, maxlength: 140 },
    category: {
      type: String,
      enum: [
        'hosting',
        'database',
        'redis',
        'storage',
        'ai_llm',
        'telephony',
        'messaging',
        'observability',
        'domain',
        'saas',
        'other',
      ],
      default: 'other',
      index: true,
    },
    planLabel: { type: String, trim: true, default: '', maxlength: 140 },
    billingCycle: {
      type: String,
      enum: ['monthly', 'yearly', 'one_time'],
      default: 'monthly',
    },
    amountOriginal: { type: Number, required: true, min: 0 },
    currency: { type: String, enum: ['INR', 'USD'], default: 'USD' },
    fxRateSnapshot: {
      type: Number,
      default: () => Number(process.env.USD_TO_INR_FX_RATE || 85),
    },
    monthlyEquivalentInr: { type: Number, default: 0 },
    renewalDate: { type: Date, default: null },
    status: {
      type: String,
      enum: ['active', 'paused', 'cancelled'],
      default: 'active',
      index: true,
    },
    notes: { type: String, trim: true, maxlength: 1000, default: '' },
    createdByEmail: { type: String, trim: true, lowercase: true },
  },
  { timestamps: true }
);

VendorSubscriptionSchema.pre('validate', function (next) {
  this.monthlyEquivalentInr = computeMonthlyEquivalentInr({
    amountOriginal: this.amountOriginal,
    currency: this.currency,
    billingCycle: this.billingCycle,
    fxRateSnapshot: this.fxRateSnapshot,
  });
  next();
});

VendorSubscriptionSchema.index({ status: 1, renewalDate: 1 });

export default mongoose.model<IVendorSubscription>('VendorSubscription', VendorSubscriptionSchema);
