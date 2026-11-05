import mongoose, { Schema, Document } from 'mongoose';

export type DentalExpenseCategory = 
  | 'lab_bills'
  | 'materials_stock'
  | 'equipment_maintenance'
  | 'rent_utilities'
  | 'staff_refreshments'
  | 'marketing'
  | 'other';

export interface IDentalExpense extends Document {
  tenantId: string;
  branchId: string;
  title: string;
  category: DentalExpenseCategory;
  amount: number;
  vendorName?: string;
  date: Date;
  paymentMode: 'upi' | 'bank_transfer' | 'cash' | 'card';
  invoiceRef?: string;
  receiptUrl?: string;
  isRecurring: boolean;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const DentalExpenseSchema = new Schema<IDentalExpense>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, required: true, default: 'branch_calicut', index: true },
    title: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['lab_bills', 'materials_stock', 'equipment_maintenance', 'rent_utilities', 'staff_refreshments', 'marketing', 'other'],
      default: 'materials_stock',
      index: true
    },
    amount: { type: Number, required: true, min: 0 },
    vendorName: { type: String },
    date: { type: Date, required: true, default: Date.now },
    paymentMode: {
      type: String,
      enum: ['upi', 'bank_transfer', 'cash', 'card'],
      default: 'upi'
    },
    invoiceRef: { type: String },
    receiptUrl: { type: String },
    isRecurring: { type: Boolean, default: false },
    notes: { type: String }
  },
  {
    timestamps: true
  }
);

DentalExpenseSchema.index({ tenantId: 1, branchId: 1, date: -1 });

export default mongoose.models.DentalExpense ||
  mongoose.model<IDentalExpense>('DentalExpense', DentalExpenseSchema);

