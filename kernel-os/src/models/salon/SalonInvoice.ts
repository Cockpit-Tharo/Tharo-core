import mongoose, { Schema, Document } from 'mongoose';

export interface ISalonInvoiceLineItem {
  itemId: string;
  itemType: 'service' | 'product';
  name: string;
  category: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  staffId?: string;
  staffName?: string;
  commissionRate?: number;
}

export interface ISalonInvoice extends Document {
  tenantId: string;
  branchId?: string;
  invoiceId: string; // e.g. "INV-SLN-1001"
  clientId?: string;
  appointmentId?: string;
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  lineItems: ISalonInvoiceLineItem[];
  subtotal: number;
  discountType?: 'percentage' | 'fixed';
  discountValue?: number;
  discountAmount: number;
  couponCode?: string;
  taxPercentage: number;
  cgstAmount: number;
  sgstAmount: number;
  totalAmount: number;
  paymentMethod: 'cash' | 'card' | 'upi' | 'wallet' | 'split';
  splitDetails?: {
    cash?: number;
    card?: number;
    upi?: number;
    wallet?: number;
  };
  status: 'paid' | 'pending' | 'draft' | 'refunded';
  paidAt?: Date;
  notes?: string;
  whatsappReceiptSent?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const SalonInvoiceLineItemSchema = new Schema<ISalonInvoiceLineItem>(
  {
    itemId: { type: String, required: true },
    itemType: { type: String, enum: ['service', 'product'], required: true },
    name: { type: String, required: true },
    category: { type: String, default: 'General' },
    quantity: { type: Number, required: true, default: 1 },
    unitPrice: { type: Number, required: true, default: 0 },
    totalPrice: { type: Number, required: true, default: 0 },
    staffId: { type: String },
    staffName: { type: String },
    commissionRate: { type: Number }
  },
  { _id: false }
);

const SalonInvoiceSchema = new Schema<ISalonInvoice>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, default: 'main', index: true },
    invoiceId: { type: String, required: true, index: true },
    clientId: { type: String },
    appointmentId: { type: String, trim: true, index: true },
    clientName: { type: String, required: true, trim: true },
    clientPhone: { type: String, required: true, trim: true, index: true },
    clientEmail: { type: String, trim: true },
    lineItems: [SalonInvoiceLineItemSchema],
    subtotal: { type: Number, required: true, default: 0 },
    discountType: { type: String, enum: ['percentage', 'fixed'], default: 'fixed' },
    discountValue: { type: Number, default: 0 },
    discountAmount: { type: Number, default: 0 },
    couponCode: { type: String, trim: true },
    taxPercentage: { type: Number, default: 18 },
    cgstAmount: { type: Number, default: 0 },
    sgstAmount: { type: Number, default: 0 },
    totalAmount: { type: Number, required: true, default: 0 },
    paymentMethod: {
      type: String,
      enum: ['cash', 'card', 'upi', 'wallet', 'split'],
      default: 'upi'
    },
    splitDetails: {
      cash: { type: Number, default: 0 },
      card: { type: Number, default: 0 },
      upi: { type: Number, default: 0 },
      wallet: { type: Number, default: 0 }
    },
    status: {
      type: String,
      enum: ['paid', 'pending', 'draft', 'refunded'],
      default: 'paid',
      index: true
    },
    paidAt: { type: Date, default: Date.now },
    notes: { type: String, trim: true },
    whatsappReceiptSent: { type: Boolean, default: false }
  },
  {
    timestamps: true
  }
);

SalonInvoiceSchema.index({ tenantId: 1, invoiceId: 1 }, { unique: true });
SalonInvoiceSchema.index({ tenantId: 1, createdAt: -1 });

const SalonInvoice =
  mongoose.models.SalonInvoice ||
  mongoose.model<ISalonInvoice>('SalonInvoice', SalonInvoiceSchema);

export default SalonInvoice;
