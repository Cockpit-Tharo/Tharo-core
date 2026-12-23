import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';
import type { WeddingPaidSkuCode } from './WeddingPaymentOrder';

export type WeddingBillingLedgerEntryType =
  | 'PAYMENT_CREDIT'
  | 'ADDON_PURCHASE'
  | 'REFUND_REVERSAL';

export interface IWeddingBillingLedgerEntry extends Document {
  agencyId: Types.ObjectId;
  weddingId?: Types.ObjectId;
  orderId: string;
  invoiceNumber?: string;
  entryType: WeddingBillingLedgerEntryType;
  skuCode: WeddingPaidSkuCode;
  description: string;
  creditsDelta: number;
  amountPaise: number;
  taxPaise: number;
  totalPaise: number;
  cfPaymentId?: string;
  cfRefundId?: string;
  createdAt: Date;
}

const WeddingBillingLedgerSchema = new Schema<IWeddingBillingLedgerEntry>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    weddingId: { type: Schema.Types.ObjectId },
    orderId: { type: String, required: true, trim: true, index: true },
    invoiceNumber: { type: String, trim: true },
    entryType: {
      type: String,
      enum: ['PAYMENT_CREDIT', 'ADDON_PURCHASE', 'REFUND_REVERSAL'],
      required: true,
    },
    skuCode: {
      type: String,
      enum: [
        'single_wedding',
        'season_5_pack',
        'agency_pro_15',
        'custom_credits',
        'addon_dedicated_waba',
        'addon_guest_boost_500',
      ],
      required: true,
    },
    description: { type: String, required: true, trim: true },
    creditsDelta: { type: Number, required: true, default: 0 },
    amountPaise: { type: Number, required: true },
    taxPaise: { type: Number, required: true },
    totalPaise: { type: Number, required: true },
    cfPaymentId: { type: String, trim: true },
    cfRefundId: { type: String, trim: true },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

WeddingBillingLedgerSchema.index({ agencyId: 1, createdAt: -1 });
WeddingBillingLedgerSchema.index({ orderId: 1, entryType: 1 }, { unique: true });

export default function getWeddingBillingLedgerModel() {
  return getWeddingModel<IWeddingBillingLedgerEntry>(
    'WeddingBillingLedger',
    WeddingBillingLedgerSchema,
    'weddingBillingLedger'
  );
}
