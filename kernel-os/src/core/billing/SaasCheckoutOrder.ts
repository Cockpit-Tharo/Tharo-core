import mongoose, { Schema, Document } from 'mongoose';
import { TenantVertical } from '../tenant/Tenant';

export type SaasPlanTier = 'basic' | 'pro' | 'ultra' | 'custom' | 'standard_pro' | 'enterprise';
export type SaasCheckoutStatus = 'pending' | 'paid' | 'failed';
export type SaasCheckoutProvider = 'cashfree' | 'coupon_comp';
export type SaasOrderType =
  | 'new_workspace'
  | 'plan_upgrade'
  | 'pipo_credit_pack'
  | 'calling_credit_pack'
  | 'india_did_activation'
  | 'meta_wallet_recharge';

export interface ISaasCheckoutOrder extends Document {
  orderId: string;
  orderType: SaasOrderType;
  userId: mongoose.Types.ObjectId;
  targetTenantId?: mongoose.Types.ObjectId;
  workspaceName?: string;
  vertical: TenantVertical;
  planTier: SaasPlanTier;
  packId?: string;
  credits?: number;
  didCount?: number;
  phoneNumber?: string;
  amountInr: number;
  originalAmountInr?: number;
  discountInr?: number;
  couponId?: mongoose.Types.ObjectId;
  couponCode?: string;
  couponCountedAt?: Date;
  termsAcceptedAt?: Date;
  termsVersion?: string;
  currency: string;
  provider: SaasCheckoutProvider;
  status: SaasCheckoutStatus;
  paymentSessionId?: string;
  checkoutUrl?: string;
  cfOrderId?: string;
  cfPaymentId?: string;
  paymentStatus?: string;
  tenantId?: mongoose.Types.ObjectId;
  paidAt?: Date;
  fulfilledAt?: Date;
  fulfillmentError?: string;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const SaasCheckoutOrderSchema = new Schema<ISaasCheckoutOrder>(
  {
    orderId: { type: String, required: true, unique: true, trim: true },
    orderType: {
      type: String,
      enum: [
        'new_workspace',
        'plan_upgrade',
        'pipo_credit_pack',
        'calling_credit_pack',
        'india_did_activation',
        'meta_wallet_recharge',
      ],
      default: 'new_workspace',
      index: true,
    },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    targetTenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', index: true },
    workspaceName: { type: String, trim: true, default: '' },
    vertical: {
      type: String,
      enum: ['dental', 'salon', 'clinic', 'real_estate', 'developer_os', 'broker_os', 'wedding', 'retail', 'general'],
      required: true,
    },
    planTier: {
      type: String,
      enum: ['basic', 'pro', 'ultra', 'custom', 'standard_pro', 'enterprise'],
      required: true,
      default: 'pro',
    },
    packId: { type: String, trim: true },
    credits: { type: Number },
    didCount: { type: Number },
    phoneNumber: { type: String, trim: true },
    amountInr: { type: Number, required: true, min: 0 },
    originalAmountInr: { type: Number, min: 0 },
    discountInr: { type: Number, min: 0, default: 0 },
    couponId: { type: Schema.Types.ObjectId, ref: 'SaasCoupon', index: true },
    couponCode: { type: String, uppercase: true, trim: true, index: true },
    couponCountedAt: { type: Date },
    termsAcceptedAt: { type: Date },
    termsVersion: { type: String, trim: true },
    currency: { type: String, default: 'INR' },
    provider: { type: String, enum: ['cashfree', 'coupon_comp'], default: 'cashfree' },
    status: { type: String, enum: ['pending', 'paid', 'failed'], default: 'pending', index: true },
    paymentSessionId: { type: String },
    checkoutUrl: { type: String },
    cfOrderId: { type: String },
    cfPaymentId: { type: String },
    paymentStatus: { type: String },
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant' },
    paidAt: { type: Date },
    fulfilledAt: { type: Date },
    fulfillmentError: { type: String },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  },
  { timestamps: true }
);

// Guarantee one cfPaymentId cannot fulfill two separate orders
SaasCheckoutOrderSchema.index(
  { cfPaymentId: 1 },
  {
    unique: true,
    partialFilterExpression: { cfPaymentId: { $type: 'string', $gt: '' } },
  }
);

// Fast per-user coupon redemption counting
SaasCheckoutOrderSchema.index({ userId: 1, couponCode: 1, status: 1 });

// Auto-cleanup unpaid checkout intents after 30 days
SaasCheckoutOrderSchema.index(
  { expiresAt: 1 },
  {
    expireAfterSeconds: 0,
    partialFilterExpression: { status: { $in: ['pending', 'failed'] } },
  }
);

export const SaasCheckoutOrder = mongoose.model<ISaasCheckoutOrder>('SaasCheckoutOrder', SaasCheckoutOrderSchema);
export default SaasCheckoutOrder;
