import mongoose, { Schema, Document } from 'mongoose';

export type DentalPayrollStatus = 
  | 'draft' 
  | 'pending_approval' 
  | 'paid';

export interface IDentalPayroll extends Document {
  tenantId: string;
  staffId: string;
  staffName: string;
  role: string;
  month: string; // YYYY-MM
  baseSalary: number;
  procedureCommissions: number;
  bonus: number;
  deductions: number;
  netPayout: number;
  status: DentalPayrollStatus;
  payoutDate?: Date;
  paymentMode: 'upi' | 'bank_transfer' | 'cash' | 'cheque';
  transactionRef?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const DentalPayrollSchema = new Schema<IDentalPayroll>(
  {
    tenantId: { type: String, required: true, index: true },
    staffId: { type: String, required: true, index: true },
    staffName: { type: String, required: true, trim: true },
    role: { type: String, required: true, trim: true },
    month: { type: String, required: true, index: true },
    baseSalary: { type: Number, required: true, min: 0 },
    procedureCommissions: { type: Number, default: 0, min: 0 },
    bonus: { type: Number, default: 0, min: 0 },
    deductions: { type: Number, default: 0, min: 0 },
    netPayout: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['draft', 'pending_approval', 'paid'],
      default: 'draft',
      index: true
    },
    payoutDate: { type: Date },
    paymentMode: {
      type: String,
      enum: ['upi', 'bank_transfer', 'cash', 'cheque'],
      default: 'bank_transfer'
    },
    transactionRef: { type: String },
    notes: { type: String }
  },
  {
    timestamps: true
  }
);

DentalPayrollSchema.index({ tenantId: 1, staffId: 1, month: 1 }, { unique: true });

export default mongoose.models.DentalPayroll ||
  mongoose.model<IDentalPayroll>('DentalPayroll', DentalPayrollSchema);

