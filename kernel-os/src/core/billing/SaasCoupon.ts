import mongoose, { Schema, Document } from 'mongoose';
import type { SaasOrderType } from './SaasCheckoutOrder';

export type SaasCouponDiscountType = 'percent' | 'flat_inr';

export interface ISaasCoupon extends Document {
  code: string;
  title?: string;
  internalNote?: string;
  discountType: SaasCouponDiscountType;
  discountValue: number;
  maxDiscountInr?: number | null;
  minOrderInr?: number | null;
  applicableVerticals: string[];
  applicablePlans: string[];
  applicableOrderTypes: SaasOrderType[];
  restrictedEmail?: string | null;
  validFrom?: Date | null;
  validUntil?: Date | null;
  maxTotalUses?: number | null;
  maxUsesPerUser: number;
  usedCount: number;
  allowFreeActivation: boolean;
  isActive: boolean;
  lastUsedAt?: Date | null;
  createdByEmail?: string;
  updatedByEmail?: string;
  createdAt: Date;
  updatedAt: Date;
}

const SaasCouponSchema = new Schema<ISaasCoupon>(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      match: /^[A-Z0-9_-]{3,32}$/,
    },
    title: { type: String, trim: true, maxlength: 120, default: '' },
    internalNote: { type: String, trim: true, maxlength: 500, default: '' },
    discountType: {
      type: String,
      enum: ['percent', 'flat_inr'],
      required: true,
    },
    discountValue: {
      type: Number,
      required: true,
      min: 1,
    },
    maxDiscountInr: { type: Number, min: 1, default: null },
    minOrderInr: { type: Number, min: 0, default: null },
    applicableVerticals: {
      type: [String],
      default: ['all'],
    },
    applicablePlans: {
      type: [String],
      default: ['all'],
    },
    applicableOrderTypes: {
      type: [String],
      default: ['new_workspace', 'plan_upgrade'],
    },
    restrictedEmail: {
      type: String,
      lowercase: true,
      trim: true,
      default: null,
    },
    validFrom: { type: Date, default: null },
    validUntil: { type: Date, default: null },
    maxTotalUses: { type: Number, min: 1, default: null },
    maxUsesPerUser: { type: Number, min: 1, default: 1 },
    usedCount: { type: Number, min: 0, default: 0 },
    allowFreeActivation: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true, index: true },
    lastUsedAt: { type: Date, default: null },
    createdByEmail: { type: String, trim: true },
    updatedByEmail: { type: String, trim: true },
  },
  { timestamps: true }
);

SaasCouponSchema.index({ isActive: 1, createdAt: -1 });
SaasCouponSchema.index({ restrictedEmail: 1, isActive: 1 });

export const SaasCoupon = mongoose.model<ISaasCoupon>('SaasCoupon', SaasCouponSchema);
export default SaasCoupon;
