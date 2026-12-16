import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../../core/auth/tenantQueryPlugin';

export interface ISalonCashShiftDenomination {
  500: number;
  200: number;
  100: number;
  50: number;
  20: number;
  10: number;
  coins: number;
}

export interface ISalonCashShift extends Document {
  tenantId: string;
  branchId: string;
  openedAt: Date;
  closedAt?: Date;
  status: 'open' | 'closed';
  openingCash: number;
  cashSales: number;
  giftCardCashSales?: number;
  pettyCashExpenses: number;
  cashRefunds: number;
  expectedCash: number;
  countedNotes: ISalonCashShiftDenomination;
  actualCash: number;
  variance: number;
  openedBy?: string;
  closedBy?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const SalonCashShiftSchema = new Schema<ISalonCashShift>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, default: 'main', index: true },
    openedAt: { type: Date, required: true, default: Date.now, index: true },
    closedAt: { type: Date },
    status: { type: String, enum: ['open', 'closed'], default: 'open', index: true },
    openingCash: { type: Number, required: true, default: 0, min: 0 },
    cashSales: { type: Number, default: 0 },
    giftCardCashSales: { type: Number, default: 0 },
    pettyCashExpenses: { type: Number, default: 0 },
    cashRefunds: { type: Number, default: 0 },
    expectedCash: { type: Number, default: 0 },
    countedNotes: {
      500: { type: Number, default: 0, min: 0 },
      200: { type: Number, default: 0, min: 0 },
      100: { type: Number, default: 0, min: 0 },
      50: { type: Number, default: 0, min: 0 },
      20: { type: Number, default: 0, min: 0 },
      10: { type: Number, default: 0, min: 0 },
      coins: { type: Number, default: 0, min: 0 },
    },
    actualCash: { type: Number, default: 0 },
    variance: { type: Number, default: 0 },
    openedBy: { type: String, trim: true, default: '' },
    closedBy: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

SalonCashShiftSchema.index({ tenantId: 1, branchId: 1, status: 1, openedAt: -1 });
SalonCashShiftSchema.plugin(tenantQueryPlugin);

const SalonCashShift =
  mongoose.models.SalonCashShift ||
  mongoose.model<ISalonCashShift>('SalonCashShift', SalonCashShiftSchema);

export default SalonCashShift;
