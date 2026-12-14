import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../../core/auth/tenantQueryPlugin';

export interface ISalonPurchaseOrderItem {
  productId: string;
  sku: string;
  productName: string;
  category: 'Retail' | 'Professional_Supply';
  batchCount?: number;
  piecesPerBatch?: number;
  orderedQty: number;
  receivedQty: number;
  damagedQty: number;
  unitCost: number;
  unitCostTaxInclusive?: boolean;
  gstRate: number;
  lineTotal: number;
  batchNumber?: string;
  expiryDate?: Date | null;
}

export interface ISalonGrnReceipt {
  grnCode: string;
  receivedAt: Date;
  vendorInvoiceNumber?: string;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  freightCharges: number;
  totalAmount: number;
  paymentMethod: 'upi' | 'bank_transfer' | 'cash' | 'card' | 'petty_cash';
  paymentStatus: 'paid' | 'pending';
  linkedExpenseId?: string;
  notes?: string;
}

export type SalonPurchaseOrderStatus =
  | 'draft'
  | 'ordered'
  | 'partially_received'
  | 'received'
  | 'cancelled';

export interface ISalonPurchaseOrder extends Document {
  tenantId: string;
  branchId: string;
  poNumber: string;
  supplierId?: string;
  supplierName: string;
  vendorInvoiceNumber?: string;
  status: SalonPurchaseOrderStatus;
  expectedDeliveryDate?: Date | null;
  items: ISalonPurchaseOrderItem[];
  subtotal: number;
  discountType?: 'fixed' | 'percent';
  discountValue?: number;
  discountAmount?: number;
  freightCharges?: number;
  taxAmount: number;
  totalAmount: number;
  paymentMethod: 'upi' | 'bank_transfer' | 'cash' | 'card' | 'petty_cash';
  paymentStatus: 'paid' | 'pending';
  linkedExpenseId?: string;
  grnReceipts?: ISalonGrnReceipt[];
  notes?: string;
  orderedAt?: Date | null;
  receivedAt?: Date | null;
  createdBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const SalonPurchaseOrderItemSchema = new Schema<ISalonPurchaseOrderItem>(
  {
    productId: { type: String, required: true },
    sku: { type: String, required: true, trim: true },
    productName: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['Retail', 'Professional_Supply'],
      default: 'Retail',
    },
    batchCount: { type: Number, default: 1, min: 1 },
    piecesPerBatch: { type: Number, default: 1, min: 1 },
    orderedQty: { type: Number, required: true, min: 1 },
    receivedQty: { type: Number, default: 0, min: 0 },
    damagedQty: { type: Number, default: 0, min: 0 },
    unitCost: { type: Number, required: true, min: 0 },
    unitCostTaxInclusive: { type: Boolean, default: false },
    gstRate: { type: Number, default: 18, min: 0, max: 100 },
    lineTotal: { type: Number, required: true, min: 0 },
    batchNumber: { type: String, trim: true, default: '' },
    expiryDate: { type: Date, default: null },
  },
  { _id: false }
);

const SalonGrnReceiptSchema = new Schema<ISalonGrnReceipt>(
  {
    grnCode: { type: String, required: true, trim: true },
    receivedAt: { type: Date, default: Date.now },
    vendorInvoiceNumber: { type: String, trim: true, default: '' },
    subtotal: { type: Number, default: 0, min: 0 },
    discountAmount: { type: Number, default: 0, min: 0 },
    taxAmount: { type: Number, default: 0, min: 0 },
    freightCharges: { type: Number, default: 0, min: 0 },
    totalAmount: { type: Number, default: 0, min: 0 },
    paymentMethod: {
      type: String,
      enum: ['upi', 'bank_transfer', 'cash', 'card', 'petty_cash'],
      default: 'bank_transfer',
    },
    paymentStatus: {
      type: String,
      enum: ['paid', 'pending'],
      default: 'paid',
    },
    linkedExpenseId: { type: String, trim: true },
    notes: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const SalonPurchaseOrderSchema = new Schema<ISalonPurchaseOrder>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, default: 'main', index: true },
    poNumber: { type: String, required: true, trim: true },
    supplierId: { type: String, trim: true },
    supplierName: { type: String, required: true, trim: true },
    vendorInvoiceNumber: { type: String, trim: true, default: '' },
    status: {
      type: String,
      enum: ['draft', 'ordered', 'partially_received', 'received', 'cancelled'],
      default: 'draft',
      index: true,
    },
    expectedDeliveryDate: { type: Date, default: null },
    items: { type: [SalonPurchaseOrderItemSchema], default: [] },
    subtotal: { type: Number, default: 0, min: 0 },
    discountType: { type: String, enum: ['fixed', 'percent'], default: 'fixed' },
    discountValue: { type: Number, default: 0, min: 0 },
    discountAmount: { type: Number, default: 0, min: 0 },
    freightCharges: { type: Number, default: 0, min: 0 },
    taxAmount: { type: Number, default: 0, min: 0 },
    totalAmount: { type: Number, default: 0, min: 0 },
    paymentMethod: {
      type: String,
      enum: ['upi', 'bank_transfer', 'cash', 'card', 'petty_cash'],
      default: 'bank_transfer',
    },
    paymentStatus: {
      type: String,
      enum: ['paid', 'pending'],
      default: 'paid',
    },
    linkedExpenseId: { type: String, trim: true },
    grnReceipts: { type: [SalonGrnReceiptSchema], default: [] },
    notes: { type: String, trim: true, default: '' },
    orderedAt: { type: Date, default: null },
    receivedAt: { type: Date, default: null },
    createdBy: { type: String, trim: true, default: '' },
  },
  {
    timestamps: true,
  }
);

SalonPurchaseOrderSchema.index({ tenantId: 1, poNumber: 1 }, { unique: true });
SalonPurchaseOrderSchema.index({ tenantId: 1, branchId: 1, status: 1, createdAt: -1 });
SalonPurchaseOrderSchema.plugin(tenantQueryPlugin);

const SalonPurchaseOrder =
  mongoose.models.SalonPurchaseOrder ||
  mongoose.model<ISalonPurchaseOrder>('SalonPurchaseOrder', SalonPurchaseOrderSchema);

export default SalonPurchaseOrder;
