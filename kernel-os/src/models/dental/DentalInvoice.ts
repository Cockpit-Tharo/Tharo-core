import mongoose, { Schema, Document } from 'mongoose';

export interface IDentalInvoiceLineItem {
  procedureCode: string; // e.g. 'CONSULT', 'RCT-MOLAR', 'ZIRCONIA-CRN', 'SCALING', 'IMPLANT'
  description: string;
  toothNumbers?: number[]; // FDI notation e.g. [16, 21]
  unitPrice: number;
  discount: number;
  labCost: number; // For procedure profitability calculations
  netAmount: number;
}

export interface IDentalPaymentRecord {
  amount: number;
  mode: 'upi' | 'cash' | 'card' | 'insurance' | 'emi';
  transactionRef?: string;
  paidAt: Date;
}

export interface IDentalInsuranceClaim {
  tpaName: string; // 'Star Health', 'Bajaj Allianz', 'MediBuddy', 'Corporate Tie-up'
  policyNumber: string;
  claimAmount: number;
  patientCoPay: number;
  status: 'submitted' | 'approved' | 'settled' | 'rejected';
  claimReferenceNumber?: string;
  settledAt?: Date;
  notes?: string;
}

export interface IDentalInvoice extends Document {
  tenantId: string;
  branchId: string;
  invoiceNumber: string; // 'INV-2026-1042'
  customerId: string;
  patientName: string;
  patientPhone: string;
  doctorId: string;
  doctorName: string;
  date: Date;
  lineItems: IDentalInvoiceLineItem[];
  totalAmount: number;
  discountTotal: number;
  grandTotal: number;
  payments: IDentalPaymentRecord[];
  paidAmount: number;
  pendingDue: number;
  status: 'paid' | 'partial' | 'pending';
  insuranceClaim?: IDentalInsuranceClaim;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const DentalInvoiceLineItemSchema = new Schema<IDentalInvoiceLineItem>(
  {
    procedureCode: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    toothNumbers: [{ type: Number }],
    unitPrice: { type: Number, required: true, default: 0 },
    discount: { type: Number, default: 0 },
    labCost: { type: Number, default: 0 },
    netAmount: { type: Number, required: true, default: 0 }
  },
  { _id: false }
);

const DentalPaymentRecordSchema = new Schema<IDentalPaymentRecord>(
  {
    amount: { type: Number, required: true },
    mode: { 
      type: String, 
      enum: ['upi', 'cash', 'card', 'insurance', 'emi'], 
      required: true,
      default: 'upi'
    },
    transactionRef: { type: String, trim: true },
    paidAt: { type: Date, default: Date.now }
  },
  { _id: false }
);

const DentalInsuranceClaimSchema = new Schema<IDentalInsuranceClaim>(
  {
    tpaName: { type: String, required: true, trim: true },
    policyNumber: { type: String, required: true, trim: true },
    claimAmount: { type: Number, required: true },
    patientCoPay: { type: Number, required: true, default: 0 },
    status: {
      type: String,
      enum: ['submitted', 'approved', 'settled', 'rejected'],
      default: 'submitted'
    },
    claimReferenceNumber: { type: String, trim: true },
    settledAt: { type: Date },
    notes: { type: String, trim: true }
  },
  { _id: false }
);

const DentalInvoiceSchema = new Schema<IDentalInvoice>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, required: true, default: 'branch_default', index: true },
    invoiceNumber: { type: String, required: true, trim: true },
    customerId: { type: String, required: true, index: true },
    patientName: { type: String, required: true, trim: true },
    patientPhone: { type: String, required: true, trim: true },
    doctorId: { type: String, required: true, index: true },
    doctorName: { type: String, required: true, trim: true },
    date: { type: Date, default: Date.now, index: true },
    lineItems: [DentalInvoiceLineItemSchema],
    totalAmount: { type: Number, required: true, default: 0 },
    discountTotal: { type: Number, default: 0 },
    grandTotal: { type: Number, required: true, default: 0 },
    payments: [DentalPaymentRecordSchema],
    paidAmount: { type: Number, default: 0 },
    pendingDue: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['paid', 'partial', 'pending'],
      default: 'pending',
      index: true
    },
    insuranceClaim: DentalInsuranceClaimSchema,
    notes: { type: String, trim: true }
  },
  { timestamps: true }
);

// Compound indexes
DentalInvoiceSchema.index({ tenantId: 1, invoiceNumber: 1 }, { unique: true });
DentalInvoiceSchema.index({ tenantId: 1, branchId: 1, date: -1 });
DentalInvoiceSchema.index({ tenantId: 1, customerId: 1 });
DentalInvoiceSchema.index({ tenantId: 1, status: 1 });

export const DentalInvoice = 
  (mongoose.models.DentalInvoice as mongoose.Model<IDentalInvoice>) || 
  mongoose.model<IDentalInvoice>('DentalInvoice', DentalInvoiceSchema);

export default DentalInvoice;
