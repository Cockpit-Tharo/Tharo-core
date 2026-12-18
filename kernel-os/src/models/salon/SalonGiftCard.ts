import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../../core/auth/tenantQueryPlugin';

export interface ISalonGiftCardRedemption {
  invoiceId: string;
  amount: number;
  redeemedAt: Date;
  clientId?: string;
  clientPhone?: string;
  notes?: string;
}

export interface ISalonGiftCard extends Document {
  tenantId: string;
  branchId: string;
  code: string;
  initialBalance: number;
  remainingBalance: number;
  expiresAt?: Date;
  status: 'active' | 'redeemed' | 'expired' | 'void';
  purchaserName?: string;
  purchaserPhone?: string;
  recipientName?: string;
  recipientPhone?: string;
  issuedBy?: string;
  paymentMethod?: 'cash' | 'upi' | 'card' | 'complimentary';
  redemptions: ISalonGiftCardRedemption[];
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const SalonGiftCardRedemptionSchema = new Schema<ISalonGiftCardRedemption>(
  {
    invoiceId: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0 },
    redeemedAt: { type: Date, default: Date.now },
    clientId: { type: String, trim: true },
    clientPhone: { type: String, trim: true },
    notes: { type: String, trim: true },
  },
  { _id: false }
);

const SalonGiftCardSchema = new Schema<ISalonGiftCard>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, default: 'main', index: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    initialBalance: { type: Number, required: true, min: 1 },
    remainingBalance: { type: Number, required: true, min: 0 },
    expiresAt: { type: Date, index: true },
    status: {
      type: String,
      enum: ['active', 'redeemed', 'expired', 'void'],
      default: 'active',
      index: true,
    },
    purchaserName: { type: String, trim: true, default: '' },
    purchaserPhone: { type: String, trim: true, default: '' },
    recipientName: { type: String, trim: true, default: '' },
    recipientPhone: { type: String, trim: true, default: '' },
    issuedBy: { type: String, trim: true, default: '' },
    paymentMethod: {
      type: String,
      enum: ['cash', 'upi', 'card', 'complimentary'],
      default: 'upi',
    },
    redemptions: { type: [SalonGiftCardRedemptionSchema], default: [] },
    notes: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

SalonGiftCardSchema.index({ tenantId: 1, code: 1 }, { unique: true });
SalonGiftCardSchema.plugin(tenantQueryPlugin);

const SalonGiftCard =
  mongoose.models.SalonGiftCard ||
  mongoose.model<ISalonGiftCard>('SalonGiftCard', SalonGiftCardSchema);

export default SalonGiftCard;
