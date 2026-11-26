import mongoose, { Schema, Document } from 'mongoose';

export interface IRealEstateDemand extends Document {
  tenantId: string;
  vertical?: 'developer_os' | 'broker_os';
  mandateId?: string;
  lastReminderSentAt?: Date;
  demandNumber: string;
  dealId?: string;
  dealNumber?: string;
  milestoneId?: string;
  projectId: string;
  projectName: string;
  unitNumber: string;
  buyerName: string;
  buyerPhone: string;
  milestoneName: string;
  dueDate: Date;
  baseAmount: number;
  gstAmount: number;
  totalDue: number;
  paidAmount: number;
  escrowPercent: number;
  currency: 'INR' | 'AED';
  status: 'Issued' | 'Partially Paid' | 'Paid' | 'Overdue';
  paymentMode?: string;
  transactionRef?: string;
  paidAt?: Date;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const RealEstateDemandSchema = new Schema<IRealEstateDemand>(
  {
    tenantId: { type: String, required: true, index: true },
    vertical: { type: String, enum: ['developer_os', 'broker_os'], default: 'developer_os', index: true },
    mandateId: { type: String, trim: true, index: true },
    lastReminderSentAt: { type: Date },
    demandNumber: { type: String, required: true, trim: true, index: true },
    dealId: { type: String, trim: true },
    dealNumber: { type: String, trim: true },
    milestoneId: { type: String, trim: true },
    projectId: { type: String, required: true, trim: true },
    projectName: { type: String, required: true, trim: true },
    unitNumber: { type: String, required: true, trim: true },
    buyerName: { type: String, required: true, trim: true },
    buyerPhone: { type: String, required: true, trim: true },
    milestoneName: { type: String, required: true, trim: true },
    dueDate: { type: Date, required: true },
    baseAmount: { type: Number, required: true, min: 0 },
    gstAmount: { type: Number, default: 0, min: 0 },
    totalDue: { type: Number, required: true, min: 0 },
    paidAmount: { type: Number, default: 0, min: 0 },
    escrowPercent: { type: Number, default: 70, min: 0, max: 100 },
    currency: { type: String, enum: ['INR', 'AED'], default: 'INR' },
    status: {
      type: String,
      enum: ['Issued', 'Partially Paid', 'Paid', 'Overdue'],
      default: 'Issued'
    },
    paymentMode: { type: String, trim: true },
    transactionRef: { type: String, trim: true },
    paidAt: { type: Date },
    notes: { type: String, trim: true }
  },
  { timestamps: true }
);

RealEstateDemandSchema.index({ tenantId: 1, status: 1, dueDate: 1 });

export default mongoose.models.RealEstateDemand ||
  mongoose.model<IRealEstateDemand>('RealEstateDemand', RealEstateDemandSchema);
