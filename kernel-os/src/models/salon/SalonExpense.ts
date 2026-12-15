import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../../core/auth/tenantQueryPlugin';

export interface ISalonExpense extends Document {
  tenantId: string;
  branchId?: string;
  expenseId: string; // e.g. "EXP-SLN-1001"
  title: string;
  category:
    | 'Rent & Lease'
    | 'Utilities & Electricity'
    | 'Salon Supplies & Products'
    | 'Staff Advance & Petty Cash'
    | 'Staff Payroll & Commissions'
    | 'Marketing & Ads'
    | 'Maintenance & Repairs'
    | 'Laundry & Towel Service'
    | 'Miscellaneous';
  amount: number;
  paymentMethod: 'cash' | 'upi' | 'bank_transfer' | 'card' | 'petty_cash';
  paidTo?: string; // Vendor, Landlord, or Staff
  invoiceRefNumber?: string;
  expenseDate: Date;
  receiptUrl?: string;
  status: 'paid' | 'pending' | 'cancelled';
  purchaseOrderId?: string;
  supplierId?: string;
  stockMovementId?: string;
  isRecurring?: boolean;
  recurrenceRule?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const SalonExpenseSchema = new Schema<ISalonExpense>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, default: 'main', index: true },
    expenseId: { type: String, required: true, index: true },
    title: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: [
        'Rent & Lease',
        'Utilities & Electricity',
        'Salon Supplies & Products',
        'Staff Advance & Petty Cash',
        'Staff Payroll & Commissions',
        'Marketing & Ads',
        'Maintenance & Repairs',
        'Laundry & Towel Service',
        'Miscellaneous'
      ],
      default: 'Miscellaneous',
      index: true
    },
    amount: { type: Number, required: true, min: 0 },
    paymentMethod: {
      type: String,
      enum: ['cash', 'upi', 'bank_transfer', 'card', 'petty_cash'],
      default: 'upi'
    },
    paidTo: { type: String, trim: true },
    invoiceRefNumber: { type: String, trim: true },
    expenseDate: { type: Date, default: Date.now, index: true },
    receiptUrl: { type: String },
    status: {
      type: String,
      enum: ['paid', 'pending', 'cancelled'],
      default: 'paid',
      index: true
    },
    purchaseOrderId: { type: String, trim: true, index: true },
    supplierId: { type: String, trim: true, index: true },
    stockMovementId: { type: String, trim: true },
    isRecurring: { type: Boolean, default: false },
    recurrenceRule: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true }
  },
  {
    timestamps: true
  }
);

SalonExpenseSchema.index({ tenantId: 1, expenseId: 1 });
SalonExpenseSchema.index({ tenantId: 1, category: 1, status: 1 });
SalonExpenseSchema.index({ tenantId: 1, expenseDate: -1 });
SalonExpenseSchema.plugin(tenantQueryPlugin);

const SalonExpense =
  mongoose.models.SalonExpense ||
  mongoose.model<ISalonExpense>('SalonExpense', SalonExpenseSchema);

export default SalonExpense;
