import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export type WeddingPaidSkuCode =
  | 'single_wedding'
  | 'season_5_pack'
  | 'agency_pro_15'
  | 'custom_credits'
  | 'addon_dedicated_waba'
  | 'addon_guest_boost_500';

export type WeddingPaymentOrderStatus = 'PENDING' | 'PAID' | 'FAILED' | 'EXPIRED' | 'REFUNDED';
export type WeddingGstTaxType = 'CGST_SGST' | 'IGST';
export type WeddingCashfreeEnvMode = 'sandbox' | 'production' | 'mock';

export interface IWeddingOrderGstMeta {
  sellerLegalName: string;
  sellerGstin: string;
  sellerStateCode: string;
  sellerStateName: string;
  sellerAddress: string;
  buyerLegalName: string;
  buyerGstin?: string;
  buyerStateCode?: string;
  buyerStateName?: string;
  buyerAddress?: string;
  sacCode: string;
  placeOfSupply: string;
  taxType: WeddingGstTaxType;
  cgstRatePct: number;
  sgstRatePct: number;
  igstRatePct: number;
}

export interface IWeddingPaymentOrder extends Document {
  orderId: string;
  cfOrderId?: string;
  agencyId: Types.ObjectId;
  weddingId?: Types.ObjectId;
  skuCode: WeddingPaidSkuCode;
  skuTitle: string;
  quantity: number;
  unitPricePaise: number;
  subtotalPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
  currency: string;
  gstMeta: IWeddingOrderGstMeta;
  status: WeddingPaymentOrderStatus;
  paymentSessionId?: string;
  cfPaymentId?: string;
  cfRefundId?: string;
  cashfreeEnv: WeddingCashfreeEnvMode;
  orderExpiryTime: Date;
  invoiceNumber?: string;
  invoiceStorageKey?: string;
  fulfilledAt?: Date;
  refundedAt?: Date;
  idempotencyKey?: string;
  creditsGranted: number;
  creditsReversed: number;
  createdByUserId?: Types.ObjectId;
  createdByName?: string;
  failureReason?: string;
  refundReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const WeddingOrderGstMetaSchema = new Schema<IWeddingOrderGstMeta>(
  {
    sellerLegalName: { type: String, required: true, trim: true },
    sellerGstin: { type: String, required: true, trim: true, uppercase: true },
    sellerStateCode: { type: String, required: true, trim: true },
    sellerStateName: { type: String, required: true, trim: true },
    sellerAddress: { type: String, required: true, trim: true },
    buyerLegalName: { type: String, required: true, trim: true },
    buyerGstin: { type: String, trim: true, uppercase: true },
    buyerStateCode: { type: String, trim: true },
    buyerStateName: { type: String, trim: true },
    buyerAddress: { type: String, trim: true },
    sacCode: { type: String, required: true, trim: true, default: '998314' },
    placeOfSupply: { type: String, required: true, trim: true },
    taxType: { type: String, enum: ['CGST_SGST', 'IGST'], required: true },
    cgstRatePct: { type: Number, required: true, default: 0 },
    sgstRatePct: { type: Number, required: true, default: 0 },
    igstRatePct: { type: Number, required: true, default: 0 },
  },
  { _id: false }
);

const WeddingPaymentOrderSchema = new Schema<IWeddingPaymentOrder>(
  {
    orderId: { type: String, required: true, trim: true, minlength: 3, maxlength: 45 },
    cfOrderId: { type: String, trim: true },
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    weddingId: { type: Schema.Types.ObjectId },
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
    skuTitle: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPricePaise: { type: Number, required: true, min: 0 },
    subtotalPaise: { type: Number, required: true, min: 0 },
    cgstPaise: { type: Number, required: true, min: 0, default: 0 },
    sgstPaise: { type: Number, required: true, min: 0, default: 0 },
    igstPaise: { type: Number, required: true, min: 0, default: 0 },
    totalPaise: { type: Number, required: true, min: 100 },
    currency: { type: String, required: true, default: 'INR', uppercase: true, trim: true },
    gstMeta: { type: WeddingOrderGstMetaSchema, required: true },
    status: {
      type: String,
      enum: ['PENDING', 'PAID', 'FAILED', 'EXPIRED', 'REFUNDED'],
      default: 'PENDING',
      required: true,
    },
    paymentSessionId: { type: String, trim: true },
    cfPaymentId: { type: String, trim: true },
    cfRefundId: { type: String, trim: true },
    cashfreeEnv: {
      type: String,
      enum: ['sandbox', 'production', 'mock'],
      default: 'sandbox',
      required: true,
    },
    orderExpiryTime: { type: Date, required: true },
    invoiceNumber: { type: String, trim: true },
    invoiceStorageKey: { type: String, trim: true },
    fulfilledAt: { type: Date },
    refundedAt: { type: Date },
    idempotencyKey: { type: String, trim: true },
    creditsGranted: { type: Number, required: true, default: 0, min: 0 },
    creditsReversed: { type: Number, required: true, default: 0, min: 0 },
    createdByUserId: { type: Schema.Types.ObjectId },
    createdByName: { type: String, trim: true },
    failureReason: { type: String, trim: true },
    refundReason: { type: String, trim: true },
  },
  { timestamps: true }
);

WeddingPaymentOrderSchema.index({ orderId: 1 }, { unique: true });
WeddingPaymentOrderSchema.index({ agencyId: 1, createdAt: -1 });
WeddingPaymentOrderSchema.index({ status: 1, orderExpiryTime: 1 });
WeddingPaymentOrderSchema.index({ invoiceNumber: 1 }, { unique: true, sparse: true });
WeddingPaymentOrderSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });

interface IWeddingInvoiceCounter {
  _id: string;
  seq: number;
}

const WeddingInvoiceCounterSchema = new Schema<IWeddingInvoiceCounter>(
  {
    _id: { type: String, required: true, trim: true },
    seq: { type: Number, required: true, default: 0 },
  },
  { versionKey: false }
);

function getWeddingInvoiceCounterModel() {
  return getWeddingModel<IWeddingInvoiceCounter>(
    'WeddingInvoiceCounter',
    WeddingInvoiceCounterSchema,
    'weddingInvoiceCounters'
  );
}

/**
 * Generates an atomic sequential GST tax invoice number (e.g. `THW-2026-00001`).
 */
export async function getNextWeddingInvoiceNumber(date = new Date()): Promise<string> {
  const year = date.getUTCFullYear();
  const counterId = `THW-${year}`;
  const doc = await getWeddingInvoiceCounterModel().findOneAndUpdate(
    { _id: counterId },
    { $inc: { seq: 1 } },
    { upsert: true, new: true }
  );
  const seqNum = Math.max(1, Number(doc?.seq || 1));
  return `${counterId}-${String(seqNum).padStart(5, '0')}`;
}

export default function getWeddingPaymentOrderModel() {
  return getWeddingModel<IWeddingPaymentOrder>(
    'WeddingPaymentOrder',
    WeddingPaymentOrderSchema,
    'weddingPaymentOrders'
  );
}
