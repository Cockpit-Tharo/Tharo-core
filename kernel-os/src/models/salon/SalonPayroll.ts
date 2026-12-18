import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../../core/auth/tenantQueryPlugin';

export type SalonPayrollStatus = 'draft' | 'approved' | 'paid';
export type SalonPayrollPaymentMode = 'NEFT/IMPS' | 'UPI' | 'Cash' | 'Cheque';

export interface ISalonPayrollAttributedItem {
  invoiceId: string;
  date: string;
  itemType: 'service' | 'product';
  itemName: string;
  amount: number;
  rate: number;
  commission: number;
}

export interface ISalonPayroll extends Document {
  tenantId: string;
  branchId: string;
  staffId: string;
  staffName: string;
  employeeCode?: string;
  role: string;
  chairNumber: string;
  employmentType: 'Full-Time' | 'Part-Time' | 'Consultant';
  month: string; // YYYY-MM
  panNumber?: string;
  bankDetails?: {
    bankName?: string;
    accountNumber?: string;
    ifscCode?: string;
    upiId?: string;
  };
  workingDaysInMonth: number;
  presentDays: number;
  lateDays: number;
  halfDays: number;
  paidLeaveDays: number;
  weeklyOffDays: number;
  absentDays: number;
  lopDays: number;
  totalWorkedHours: number;
  overtimeHours: number;
  salaryBase: number;
  basicWage: number;
  hraAllowance: number;
  otherAllowance: number;
  overtimePay: number;
  bonus: number;
  serviceCount: number;
  serviceRevenue: number;
  serviceCommissionRate: number;
  serviceCommissionEarned: number;
  productCount: number;
  productRevenue: number;
  productCommissionRate: number;
  productCommissionEarned: number;
  attributedItems: ISalonPayrollAttributedItem[];
  attributedItemsTotalCount?: number;
  professionalTax: number;
  epfEmployee: number;
  epfEmployer: number;
  esicEmployee: number;
  esicEmployer: number;
  tdsRate: number;
  tdsAmount: number;
  lopDeduction: number;
  advanceDeduction: number;
  totalDeductions: number;
  grossEarnings: number;
  netPayable: number;
  status: SalonPayrollStatus;
  paymentMode: SalonPayrollPaymentMode;
  transactionRef?: string;
  paidAt?: Date;
  linkedExpenseId?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const SalonPayrollAttributedItemSchema = new Schema<ISalonPayrollAttributedItem>(
  {
    invoiceId: { type: String },
    date: { type: String },
    itemType: { type: String, enum: ['service', 'product'] },
    itemName: { type: String },
    amount: { type: Number },
    rate: { type: Number },
    commission: { type: Number }
  },
  { _id: false }
);

const SalonPayrollSchema = new Schema<ISalonPayroll>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, default: 'main', index: true },
    staffId: { type: String, required: true, index: true },
    staffName: { type: String, required: true, trim: true },
    employeeCode: { type: String, trim: true },
    role: { type: String, required: true, trim: true },
    chairNumber: { type: String, trim: true, default: 'Station 1' },
    employmentType: {
      type: String,
      enum: ['Full-Time', 'Part-Time', 'Consultant'],
      default: 'Full-Time'
    },
    month: { type: String, required: true, index: true },
    panNumber: { type: String, trim: true },
    bankDetails: {
      bankName: { type: String, trim: true },
      accountNumber: { type: String, trim: true },
      ifscCode: { type: String, trim: true },
      upiId: { type: String, trim: true }
    },
    workingDaysInMonth: { type: Number, default: 26 },
    presentDays: { type: Number, default: 0 },
    lateDays: { type: Number, default: 0 },
    halfDays: { type: Number, default: 0 },
    paidLeaveDays: { type: Number, default: 0 },
    weeklyOffDays: { type: Number, default: 0 },
    absentDays: { type: Number, default: 0 },
    lopDays: { type: Number, default: 0 },
    totalWorkedHours: { type: Number, default: 0 },
    overtimeHours: { type: Number, default: 0 },
    salaryBase: { type: Number, default: 0 },
    basicWage: { type: Number, default: 0 },
    hraAllowance: { type: Number, default: 0 },
    otherAllowance: { type: Number, default: 0 },
    overtimePay: { type: Number, default: 0 },
    bonus: { type: Number, default: 0 },
    serviceCount: { type: Number, default: 0 },
    serviceRevenue: { type: Number, default: 0 },
    serviceCommissionRate: { type: Number, default: 0 },
    serviceCommissionEarned: { type: Number, default: 0 },
    productCount: { type: Number, default: 0 },
    productRevenue: { type: Number, default: 0 },
    productCommissionRate: { type: Number, default: 0 },
    productCommissionEarned: { type: Number, default: 0 },
    attributedItems: { type: [SalonPayrollAttributedItemSchema], default: [] },
    attributedItemsTotalCount: { type: Number },
    professionalTax: { type: Number, default: 0 },
    epfEmployee: { type: Number, default: 0 },
    epfEmployer: { type: Number, default: 0 },
    esicEmployee: { type: Number, default: 0 },
    esicEmployer: { type: Number, default: 0 },
    tdsRate: { type: Number, default: 0 },
    tdsAmount: { type: Number, default: 0 },
    lopDeduction: { type: Number, default: 0 },
    advanceDeduction: { type: Number, default: 0 },
    totalDeductions: { type: Number, default: 0 },
    grossEarnings: { type: Number, default: 0 },
    netPayable: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['draft', 'approved', 'paid'],
      default: 'draft',
      index: true
    },
    paymentMode: {
      type: String,
      enum: ['NEFT/IMPS', 'UPI', 'Cash', 'Cheque'],
      default: 'NEFT/IMPS'
    },
    transactionRef: { type: String, trim: true },
    paidAt: { type: Date },
    linkedExpenseId: { type: String, trim: true },
    notes: { type: String, trim: true }
  },
  {
    timestamps: true
  }
);

SalonPayrollSchema.index({ tenantId: 1, branchId: 1, staffId: 1, month: 1 }, { unique: true });
SalonPayrollSchema.plugin(tenantQueryPlugin);

const SalonPayroll =
  mongoose.models.SalonPayroll ||
  mongoose.model<ISalonPayroll>('SalonPayroll', SalonPayrollSchema);

export default SalonPayroll;
