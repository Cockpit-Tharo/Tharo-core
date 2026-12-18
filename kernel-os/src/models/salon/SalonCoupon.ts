import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../../core/auth/tenantQueryPlugin';

export type CouponApplicableScope = 'all' | 'packages' | 'services' | 'retail';

export interface ISalonCouponRedemption {
  clientId?: string;
  clientPhone: string;
  clientName?: string;
  invoiceId?: string;
  discountAmount: number;
  redeemedAt: Date;
}

export interface ISalonCoupon extends Document {
  tenantId: string;
  branchId?: string;
  code: string;
  title?: string;
  description?: string;
  type: 'fixed' | 'percentage';
  value: number;
  maxDiscountAmount: number;
  minSubtotal: number;
  applicableTo: CouponApplicableScope;
  validFrom?: string;
  validUntil?: string;
  firstVisitOnly?: boolean;
  validDaysOfWeek?: number[];
  perUserLimit: number;
  totalMaxUses: number;
  usedCount: number;
  active: boolean;
  redemptions: ISalonCouponRedemption[];
  createdAt: Date;
  updatedAt: Date;
}

const SalonCouponRedemptionSchema = new Schema<ISalonCouponRedemption>(
  {
    clientId: { type: String },
    clientPhone: { type: String, required: true, trim: true },
    clientName: { type: String, trim: true },
    invoiceId: { type: String, trim: true },
    discountAmount: { type: Number, default: 0 },
    redeemedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const SalonCouponSchema = new Schema<ISalonCoupon>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, default: 'main', index: true },
    code: { type: String, required: true, uppercase: true, trim: true, index: true },
    title: { type: String, trim: true, default: '' },
    description: { type: String, trim: true, default: '' },
    type: { type: String, enum: ['fixed', 'percentage'], default: 'percentage' },
    value: { type: Number, required: true, min: 0 },
    maxDiscountAmount: { type: Number, default: 0, min: 0 },
    minSubtotal: { type: Number, default: 0, min: 0 },
    applicableTo: {
      type: String,
      enum: ['all', 'packages', 'services', 'retail'],
      default: 'all',
    },
    validFrom: { type: String, trim: true, default: '' },
    validUntil: { type: String, trim: true, default: '' },
    firstVisitOnly: { type: Boolean, default: false },
    validDaysOfWeek: { type: [Number], default: [] },
    perUserLimit: { type: Number, default: 1, min: 0 },
    totalMaxUses: { type: Number, default: 0, min: 0 },
    usedCount: { type: Number, default: 0, min: 0 },
    active: { type: Boolean, default: true, index: true },
    redemptions: { type: [SalonCouponRedemptionSchema], default: [] },
  },
  { timestamps: true }
);

SalonCouponSchema.index({ tenantId: 1, code: 1 });
SalonCouponSchema.plugin(tenantQueryPlugin);

export default mongoose.models.SalonCoupon ||
  mongoose.model<ISalonCoupon>('SalonCoupon', SalonCouponSchema);
