import mongoose, { Schema, Document } from 'mongoose';

export interface IRealEstateLease extends Document {
  tenantId: string;
  leaseNumber: string;
  propertyTitle: string;
  tenantName: string;
  tenantPhone: string;
  tenantEmail?: string;
  ownerName: string;
  monthlyRent: number;
  securityDeposit: number;
  leaseStartDate: Date;
  leaseEndDate: Date;
  currency: 'AED' | 'INR';
  status: 'Active' | 'Expiring Soon' | 'Expired' | 'Terminated';
  ejariOrRegistrationNumber?: string;
  rentPaymentFrequency: 'Monthly' | 'Quarterly' | 'Yearly';
  arrearsAmount: number;
  nextRentDueDate: Date;
  workOrdersCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const RealEstateLeaseSchema = new Schema<IRealEstateLease>(
  {
    tenantId: { type: String, required: true, index: true },
    leaseNumber: { type: String, required: true, trim: true, index: true },
    propertyTitle: { type: String, required: true },
    tenantName: { type: String, required: true },
    tenantPhone: { type: String, required: true },
    tenantEmail: { type: String },
    ownerName: { type: String, required: true },
    monthlyRent: { type: Number, required: true },
    securityDeposit: { type: Number, required: true },
    leaseStartDate: { type: Date, required: true },
    leaseEndDate: { type: Date, required: true },
    currency: { type: String, enum: ['AED', 'INR'], default: 'INR' },
    status: {
      type: String,
      enum: ['Active', 'Expiring Soon', 'Expired', 'Terminated'],
      default: 'Active'
    },
    ejariOrRegistrationNumber: { type: String },
    rentPaymentFrequency: {
      type: String,
      enum: ['Monthly', 'Quarterly', 'Yearly'],
      default: 'Monthly'
    },
    arrearsAmount: { type: Number, default: 0 },
    nextRentDueDate: { type: Date, required: true },
    workOrdersCount: { type: Number, default: 0 }
  },
  { timestamps: true }
);

export default mongoose.models.RealEstateLease ||
  mongoose.model<IRealEstateLease>('RealEstateLease', RealEstateLeaseSchema);
