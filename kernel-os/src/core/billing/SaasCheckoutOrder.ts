import mongoose, { Schema, Document } from 'mongoose';
import { TenantVertical } from '../tenant/Tenant';

export type SaasPlanTier = 'basic' | 'pro' | 'ultra' | 'custom' | 'standard_pro' | 'enterprise';
export type SaasCheckoutStatus = 'pending' | 'paid' | 'failed';

export interface ISaasCheckoutOrder extends Document {
  orderId: string;
  userId: mongoose.Types.ObjectId;
  workspaceName: string;
  vertical: TenantVertical;
  planTier: SaasPlanTier;
  amountInr: number;
  currency: string;
  provider: 'cashfree';
  status: SaasCheckoutStatus;
  paymentSessionId?: string;
  checkoutUrl?: string;
  cfPaymentId?: string;
  tenantId?: mongoose.Types.ObjectId;
  paidAt?: Date;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const SaasCheckoutOrderSchema = new Schema<ISaasCheckoutOrder>(
  {
    orderId: { type: String, required: true, unique: true, trim: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    workspaceName: { type: String, required: true, trim: true },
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
    amountInr: { type: Number, required: true, min: 1 },
    currency: { type: String, default: 'INR' },
    provider: { type: String, enum: ['cashfree'], default: 'cashfree' },
    status: { type: String, enum: ['pending', 'paid', 'failed'], default: 'pending', index: true },
    paymentSessionId: { type: String },
    checkoutUrl: { type: String },
    cfPaymentId: { type: String },
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant' },
    paidAt: { type: Date },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  },
  { timestamps: true }
);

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
