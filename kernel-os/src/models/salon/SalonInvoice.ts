import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../../core/auth/tenantQueryPlugin';

export interface ISalonInvoiceLineItem {
  itemId: string;
  itemType: 'service' | 'product' | 'package';
  name: string;
  category: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  staffId?: string;
  staffName?: string;
  commissionRate?: number;
  gstRate?: number;
  taxInclusive?: boolean;
  mrp?: number;
  discountAmount?: number;
  netTaxableAmount?: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  unitCostSnapshot?: number;
  cogsAmount?: number;
  sessionsCount?: number;
  validityDays?: number;
  packageDescription?: string;
  hsnSac?: string;
}

export interface ISalonInvoiceSalonSnapshot {
  branchName?: string;
  address?: string;
  phone?: string;
  email?: string;
  gstin?: string;
  upiVpa?: string;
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
  clientGstin?: string;
  salonSnapshot?: ISalonInvoiceSalonSnapshot;
  lineItems: ISalonInvoiceLineItem[];
  subtotal: number;
  discountType?: 'percentage' | 'fixed';
  discountValue?: number;
  discountAmount: number;
  couponCode?: string;
  giftCardCode?: string;
  giftCardAmount?: number;
  taxPercentage: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalAmount: number;
  paymentMethod: 'cash' | 'card' | 'upi' | 'wallet' | 'split' | 'online_link';
  splitDetails?: {
    cash?: number;
    card?: number;
    upi?: number;
    wallet?: number;
  };
  status: 'paid' | 'pending' | 'draft' | 'refunded';
  paidAt?: Date;
  paymentLinkUrl?: string;
  paymentReference?: string;
  packagesProvisioned?: boolean;
  crmSettled?: boolean;
  inventoryDeducted?: boolean;
  inventoryRestockedOnRefund?: boolean;
  notes?: string;
  whatsappReceiptSent?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const SalonInvoiceLineItemSchema = new Schema<ISalonInvoiceLineItem>(
  {
    itemId: { type: String, required: true },
    itemType: { type: String, enum: ['service', 'product', 'package'], required: true },
    name: { type: String, required: true },
    category: { type: String, default: 'General' },
    quantity: { type: Number, required: true, default: 1 },
    unitPrice: { type: Number, required: true, default: 0 },
    totalPrice: { type: Number, required: true, default: 0 },
    staffId: { type: String },
    staffName: { type: String },
    commissionRate: { type: Number },
    gstRate: { type: Number },
    taxInclusive: { type: Boolean },
    mrp: { type: Number },
    discountAmount: { type: Number },
    netTaxableAmount: { type: Number },
    cgstAmount: { type: Number },
    sgstAmount: { type: Number },
    igstAmount: { type: Number },
    unitCostSnapshot: { type: Number },
    cogsAmount: { type: Number },
    sessionsCount: { type: Number },
    validityDays: { type: Number },
    packageDescription: { type: String },
    hsnSac: { type: String }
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
    clientGstin: { type: String, trim: true, uppercase: true },
    salonSnapshot: {
      branchName: { type: String, trim: true },
      address: { type: String, trim: true },
      phone: { type: String, trim: true },
      email: { type: String, trim: true },
      gstin: { type: String, trim: true, uppercase: true },
      upiVpa: { type: String, trim: true }
    },
    lineItems: [SalonInvoiceLineItemSchema],
    subtotal: { type: Number, required: true, default: 0 },
    discountType: { type: String, enum: ['percentage', 'fixed'], default: 'fixed' },
    discountValue: { type: Number, default: 0 },
    discountAmount: { type: Number, default: 0 },
    couponCode: { type: String, trim: true },
    giftCardCode: { type: String, trim: true, uppercase: true },
    giftCardAmount: { type: Number, default: 0 },
    taxPercentage: { type: Number, default: 18 },
    cgstAmount: { type: Number, default: 0 },
    sgstAmount: { type: Number, default: 0 },
    igstAmount: { type: Number, default: 0 },
    totalAmount: { type: Number, required: true, default: 0 },
    paymentMethod: {
      type: String,
      enum: ['cash', 'card', 'upi', 'wallet', 'split', 'online_link'],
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
    paidAt: { type: Date },
    paymentLinkUrl: { type: String, trim: true },
    paymentReference: { type: String, trim: true },
    packagesProvisioned: { type: Boolean, default: false },
    crmSettled: { type: Boolean, default: false },
    inventoryDeducted: { type: Boolean, default: false },
    inventoryRestockedOnRefund: { type: Boolean, default: false },
    notes: { type: String, trim: true },
    whatsappReceiptSent: { type: Boolean, default: false }
  },
  {
    timestamps: true
  }
);

SalonInvoiceSchema.index({ tenantId: 1, invoiceId: 1 }, { unique: true });
SalonInvoiceSchema.index({ tenantId: 1, createdAt: -1 });
SalonInvoiceSchema.plugin(tenantQueryPlugin);

const SalonInvoice =
  mongoose.models.SalonInvoice ||
  mongoose.model<ISalonInvoice>('SalonInvoice', SalonInvoiceSchema);

export default SalonInvoice;
